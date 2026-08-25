// Payment invariant tests (docs/basic-design_payment-management.md):
//
// Phase 1
//  1. E-06 / INV-01 — two concurrent allocations for the same payment cannot
//     over-allocate: the payment row lock serializes them, the loser is rejected.
//  2. DP-05 — registering the same external_ref twice returns the existing
//     payment instead of creating a duplicate.
//
// Phase 2 / review fixes (v1.3)
//  3. INV-08 — the order total cannot drop below the net allocated amount.
//  4. Voiding a payment with standing allocations is rejected.
//  5. Reversal restores the balance; self-reversal is flagged (admin) or
//     rejected (non-admin). A second reversal is rejected (E-03).
//  6. A fully-reversed payment can be voided; a voided payment rejects
//     allocations and releases its external_ref for re-registration.
//  7. INV-06 — future received dates are rejected (JST).
//  8. INV-09 — the allocation date cannot precede the received date.
//  9. INV-06/07 — registrations, allocations, and reversals into a closed
//     period are rejected.
//
// Requires .env.local with NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY,
// SUPABASE_SERVICE_ROLE_KEY (setup/cleanup) and DEMO_USER_EMAIL / DEMO_USER_PASSWORD
// (actor with producer role or above; the self-reversal branch adapts to the role).

import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createClient } from "@supabase/supabase-js"

function loadEnvFile(path) {
  try {
    const content = readFileSync(path, "utf8")
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue

      const separatorIndex = trimmed.indexOf("=")
      if (separatorIndex === -1) continue

      const key = trimmed.slice(0, separatorIndex).trim()
      const value = trimmed.slice(separatorIndex + 1).trim().replace(/^['"]|['"]$/g, "")

      if (!(key in process.env)) {
        process.env[key] = value
      }
    }
  } catch {
    // Ignore missing .env.local and fall back to already-exported vars.
  }
}

loadEnvFile(resolve(process.cwd(), ".env.local"))
loadEnvFile(resolve(process.cwd(), ".env.cli"))

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const demoEmail = process.env.DEMO_USER_EMAIL
const demoPassword = process.env.DEMO_USER_PASSWORD

if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey || !demoEmail || !demoPassword) {
  console.error(
    "Missing env. Need NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_ANON_KEY, SUPABASE_SERVICE_ROLE_KEY, DEMO_USER_EMAIL, DEMO_USER_PASSWORD.",
  )
  process.exit(1)
}

const admin = createClient(supabaseUrl, serviceRoleKey)

async function signInActor() {
  const client = createClient(supabaseUrl, supabaseAnonKey, { auth: { persistSession: false } })
  const { error } = await client.auth.signInWithPassword({ email: demoEmail, password: demoPassword })
  if (error) throw new Error(`Sign-in failed: ${error.message}`)
  return client
}

// Business dates are JST calendar dates (DP-09) — matching jst_today() in the DB.
function jstToday() {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(new Date())
}

function jstOffset(days) {
  const date = new Date(`${jstToday()}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const runId = Date.now().toString(36)
const TEST_AMOUNT = 100000
const cleanup = { paymentIds: [], orderId: null, tenantId: null, closedThrough: undefined }

let failures = 0

function report(name, ok, detail) {
  const mark = ok ? "PASS" : "FAIL"
  console.log(`[${mark}] ${name}${detail ? ` — ${detail}` : ""}`)
  if (!ok) failures += 1
}

function skip(name, why) {
  console.log(`[SKIP] ${name} — ${why}`)
}

async function main() {
  const actorA = await signInActor()
  const actorB = await signInActor()

  const { data: userData } = await actorA.auth.getUser()
  const { data: profile } = await admin
    .from("profiles")
    .select("tenant_id, role")
    .eq("id", userData.user.id)
    .single()

  if (!profile?.tenant_id) throw new Error("Actor profile has no tenant")
  const isAdminActor = profile.role === "admin"
  console.log(`Actor role: ${profile.role}, tenant: ${profile.tenant_id}`)

  // A second profile in the tenant lets a non-admin actor exercise the
  // reversal path: the fixture allocation is re-attributed to that user, so
  // reversing it is no longer a self-reversal.
  const { data: otherProfile } = await admin
    .from("profiles")
    .select("id")
    .eq("tenant_id", profile.tenant_id)
    .neq("id", userData.user.id)
    .limit(1)
    .maybeSingle()

  // Neutralize any pre-existing close date so period tests are deterministic;
  // the original value is restored in cleanup.
  const { data: tenantRow } = await admin
    .from("tenants")
    .select("payments_closed_through")
    .eq("id", profile.tenant_id)
    .single()
  cleanup.tenantId = profile.tenant_id
  cleanup.closedThrough = tenantRow?.payments_closed_through ?? null
  await admin.from("tenants").update({ payments_closed_through: null }).eq("id", profile.tenant_id)

  // --- Setup: one payment and one order, both worth TEST_AMOUNT ---
  const { data: registered, error: registerError } = await actorA.rpc("register_payment", {
    p_received_at: jstToday(),
    p_amount: TEST_AMOUNT,
    p_method: "bank_transfer",
    p_payer_name: `INV TEST ${runId}`,
    p_external_ref: `inv-test-${runId}`,
    p_memo: "invariant test fixture",
  })
  if (registerError) throw new Error(`register_payment failed: ${registerError.message}`)
  cleanup.paymentIds.push(registered.payment_id)

  const { data: orderRow, error: orderError } = await admin
    .from("orders")
    .insert({
      order_no: `PAYTEST-${runId}`,
      title: "Payment invariant test order",
      status: "active",
      tenant_id: profile.tenant_id,
      total_amount: TEST_AMOUNT,
    })
    .select("id, order_no")
    .single()
  if (orderError) throw new Error(`order insert failed: ${orderError.message}`)
  cleanup.orderId = orderRow.id

  // --- Test 1: concurrent full allocations, only one may win (INV-01 / E-06) ---
  const allocationPayload = {
    p_payment_id: registered.payment_id,
    p_allocations: [{ order_id: orderRow.id, amount: TEST_AMOUNT }],
    p_effective_on: jstToday(),
  }

  const [resultA, resultB] = await Promise.all([
    actorA.rpc("allocate_payment", allocationPayload),
    actorB.rpc("allocate_payment", allocationPayload),
  ])

  const successes = [resultA, resultB].filter((result) => !result.error)
  const rejections = [resultA, resultB].filter((result) => result.error)

  report(
    "exactly one concurrent allocation succeeds",
    successes.length === 1 && rejections.length === 1,
    `successes=${successes.length}, rejections=${rejections.length}`,
  )

  const rejectionMessage = rejections[0]?.error?.message ?? ""
  report(
    "loser is rejected by an invariant, not by chance",
    /PAYMENT_OVERALLOCATED|ORDER_OVERPAID/.test(rejectionMessage),
    rejectionMessage || "no rejection message",
  )

  const { data: allocationSum } = await admin
    .from("payment_allocations")
    .select("id, amount")
    .eq("payment_id", registered.payment_id)
  const total = (allocationSum ?? []).reduce((sum, row) => sum + Number(row.amount), 0)

  report(
    "allocated total equals payment amount (INV-01 holds)",
    total === TEST_AMOUNT,
    `allocated=${total}, payment=${TEST_AMOUNT}`,
  )

  const standingAllocationId = (allocationSum ?? []).find((row) => Number(row.amount) > 0)?.id

  // --- Test 2: idempotent registration on external_ref (DP-05) ---
  const { data: replay, error: replayError } = await actorA.rpc("register_payment", {
    p_received_at: jstToday(),
    p_amount: TEST_AMOUNT,
    p_method: "bank_transfer",
    p_payer_name: `INV TEST ${runId}`,
    p_external_ref: `inv-test-${runId}`,
    p_memo: "duplicate attempt",
  })

  if (replayError) {
    report("duplicate external_ref returns existing payment", false, replayError.message)
  } else {
    if (replay.payment_id !== registered.payment_id) cleanup.paymentIds.push(replay.payment_id)
    report(
      "duplicate external_ref returns existing payment",
      replay.payment_id === registered.payment_id && replay.idempotent === true,
      `original=${registered.payment_id}, replay=${replay.payment_id}, idempotent=${replay.idempotent}`,
    )
  }

  // --- Test 3: INV-08 — order total cannot drop below net paid ---
  const { error: belowPaidError } = await actorA.rpc("set_order_amount", {
    p_order_id: orderRow.id,
    p_amount: TEST_AMOUNT - 1,
  })
  report(
    "order total below net paid is rejected (INV-08)",
    Boolean(belowPaidError) && belowPaidError.message.includes("AMOUNT_BELOW_PAID"),
    belowPaidError?.message ?? "unexpectedly succeeded",
  )

  const { error: raiseError } = await actorA.rpc("set_order_amount", {
    p_order_id: orderRow.id,
    p_amount: TEST_AMOUNT + 50000,
  })
  report("raising the order total succeeds", !raiseError, raiseError?.message)

  // --- Test 4: voiding a payment with standing allocations is rejected ---
  const { error: voidBlockedError } = await actorA.rpc("void_payment", {
    p_payment_id: registered.payment_id,
    p_reason: "attempt while allocated",
  })
  report(
    "void with standing allocations is rejected",
    Boolean(voidBlockedError) && voidBlockedError.message.includes("VOID_HAS_ALLOCATIONS"),
    voidBlockedError?.message ?? "unexpectedly succeeded",
  )

  // --- Test 5: reversal (DP-06). The actor created the allocation, so this
  //     doubles as the self-reversal check for the current role. ---
  let reversalDone = false
  if (!standingAllocationId) {
    report("reversal restores the balance", false, "no standing allocation found")
  } else {
    const { data: reversal, error: reversalError } = await actorA.rpc("reverse_allocation", {
      p_allocation_id: standingAllocationId,
      p_reason: "invariant test reversal",
    })

    if (isAdminActor) {
      report(
        "admin self-reversal succeeds and is flagged",
        !reversalError && reversal?.self_reversal === true && Number(reversal?.reversed_amount) === TEST_AMOUNT,
        reversalError?.message ?? `self_reversal=${reversal?.self_reversal}, amount=${reversal?.reversed_amount}`,
      )
      reversalDone = !reversalError
    } else {
      report(
        "non-admin self-reversal is rejected (DP-06 / E-04)",
        Boolean(reversalError) && reversalError.message.includes("SELF_REVERSAL_FORBIDDEN"),
        reversalError?.message ?? "unexpectedly succeeded",
      )

      if (otherProfile?.id) {
        await admin
          .from("payment_allocations")
          .update({ created_by: otherProfile.id })
          .eq("id", standingAllocationId)

        const { data: secondTry, error: secondTryError } = await actorA.rpc("reverse_allocation", {
          p_allocation_id: standingAllocationId,
          p_reason: "invariant test reversal (re-attributed creator)",
        })
        report(
          "reversal by a different approver succeeds",
          !secondTryError && secondTry?.self_reversal === false && Number(secondTry?.reversed_amount) === TEST_AMOUNT,
          secondTryError?.message ?? `self_reversal=${secondTry?.self_reversal}, amount=${secondTry?.reversed_amount}`,
        )
        reversalDone = !secondTryError
      } else {
        skip("reversal by a different approver succeeds", "no second profile in tenant")
      }
    }
  }

  if (reversalDone) {
    const { data: afterReversal } = await admin
      .from("payment_allocations")
      .select("amount")
      .eq("payment_id", registered.payment_id)
    const netAfter = (afterReversal ?? []).reduce((sum, row) => sum + Number(row.amount), 0)
    report("net allocated returns to zero after reversal", netAfter === 0, `net=${netAfter}`)

    const { error: doubleReverseError } = await actorA.rpc("reverse_allocation", {
      p_allocation_id: standingAllocationId,
      p_reason: "second attempt",
    })
    report(
      "second reversal is rejected (E-03)",
      Boolean(doubleReverseError) && doubleReverseError.message.includes("ALREADY_REVERSED"),
      doubleReverseError?.message ?? "unexpectedly succeeded",
    )
  } else {
    skip("net allocated returns to zero after reversal", "reversal unavailable for this role")
    skip("second reversal is rejected (E-03)", "reversal unavailable for this role")
  }

  // --- Test 6: void after full reversal; voided payments reject allocations
  //     and release their external_ref ---
  if (reversalDone) {
    const { error: voidError } = await actorA.rpc("void_payment", {
      p_payment_id: registered.payment_id,
      p_reason: "invariant test void",
    })
    report("void succeeds once net allocated is zero", !voidError, voidError?.message)

    const { error: allocVoidedError } = await actorA.rpc("allocate_payment", {
      p_payment_id: registered.payment_id,
      p_allocations: [{ order_id: orderRow.id, amount: 1000 }],
      p_effective_on: jstToday(),
    })
    report(
      "allocation against a voided payment is rejected",
      Boolean(allocVoidedError) && allocVoidedError.message.includes("PAYMENT_VOIDED"),
      allocVoidedError?.message ?? "unexpectedly succeeded",
    )

    const { data: reRegistered, error: reRegisterError } = await actorA.rpc("register_payment", {
      p_received_at: jstToday(),
      p_amount: TEST_AMOUNT,
      p_method: "bank_transfer",
      p_payer_name: `INV TEST ${runId}`,
      p_external_ref: `inv-test-${runId}`,
      p_memo: "re-registration after void",
    })
    if (reRegistered?.payment_id && reRegistered.payment_id !== registered.payment_id) {
      cleanup.paymentIds.push(reRegistered.payment_id)
    }
    report(
      "voiding releases the external_ref for re-registration",
      !reRegisterError && reRegistered?.idempotent === false && reRegistered?.payment_id !== registered.payment_id,
      reRegisterError?.message ?? `idempotent=${reRegistered?.idempotent}`,
    )
  } else {
    skip("void succeeds once net allocated is zero", "requires the reversal above")
    skip("allocation against a voided payment is rejected", "requires the void above")
    skip("voiding releases the external_ref for re-registration", "requires the void above")
  }

  // --- Test 7: future received dates are rejected (JST) ---
  const { error: futureError } = await actorA.rpc("register_payment", {
    p_received_at: jstOffset(1),
    p_amount: 1000,
    p_method: "bank_transfer",
    p_payer_name: `INV TEST FUTURE ${runId}`,
  })
  report(
    "future received date is rejected",
    Boolean(futureError) && futureError.message.includes("INVALID_RECEIVED_DATE"),
    futureError?.message ?? "unexpectedly succeeded",
  )

  // --- Test 8: INV-09 — allocation date cannot precede the received date ---
  const { data: freshPayment, error: freshError } = await actorA.rpc("register_payment", {
    p_received_at: jstToday(),
    p_amount: 5000,
    p_method: "bank_transfer",
    p_payer_name: `INV TEST INV09 ${runId}`,
    p_external_ref: `inv-test-inv09-${runId}`,
  })
  if (freshError) {
    report("allocation before received date is rejected (INV-09)", false, freshError.message)
  } else {
    cleanup.paymentIds.push(freshPayment.payment_id)
    const { error: inv09Error } = await actorA.rpc("allocate_payment", {
      p_payment_id: freshPayment.payment_id,
      p_allocations: [{ order_id: orderRow.id, amount: 1000 }],
      p_effective_on: jstOffset(-1),
    })
    report(
      "allocation before received date is rejected (INV-09)",
      Boolean(inv09Error) && inv09Error.message.includes("EFFECTIVE_BEFORE_RECEIVED"),
      inv09Error?.message ?? "unexpectedly succeeded",
    )
  }

  // --- Test 9: closed-period rejections (INV-06 / INV-07). The close date is
  //     set directly via the service role and restored in cleanup. ---
  await admin.from("tenants").update({ payments_closed_through: jstToday() }).eq("id", profile.tenant_id)

  const { error: closedRegisterError } = await actorA.rpc("register_payment", {
    p_received_at: jstToday(),
    p_amount: 1000,
    p_method: "bank_transfer",
    p_payer_name: `INV TEST CLOSED ${runId}`,
  })
  report(
    "registration into a closed period is rejected (INV-06)",
    Boolean(closedRegisterError) && closedRegisterError.message.includes("PERIOD_CLOSED"),
    closedRegisterError?.message ?? "unexpectedly succeeded",
  )

  if (freshPayment?.payment_id) {
    const { error: closedAllocateError } = await actorA.rpc("allocate_payment", {
      p_payment_id: freshPayment.payment_id,
      p_allocations: [{ order_id: orderRow.id, amount: 1000 }],
      p_effective_on: jstToday(),
    })
    report(
      "allocation into a closed period is rejected (INV-07)",
      Boolean(closedAllocateError) && closedAllocateError.message.includes("PERIOD_CLOSED"),
      closedAllocateError?.message ?? "unexpectedly succeeded",
    )
  } else {
    skip("allocation into a closed period is rejected (INV-07)", "fixture payment unavailable")
  }

  // The period check fires before the already-reversed check, so a reversed
  // fixture still exercises it — as long as the actor passes the self-check
  // (admin, or the creator was re-attributed above).
  if (standingAllocationId && (isAdminActor || reversalDone)) {
    const { error: closedReverseError } = await actorA.rpc("reverse_allocation", {
      p_allocation_id: standingAllocationId,
      p_reason: "closed period attempt",
    })
    report(
      "reversal into a closed period is rejected (INV-07)",
      Boolean(closedReverseError) && closedReverseError.message.includes("PERIOD_CLOSED"),
      closedReverseError?.message ?? "unexpectedly succeeded",
    )
  } else {
    skip("reversal into a closed period is rejected (INV-07)", "requires an admin actor")
  }

  await admin.from("tenants").update({ payments_closed_through: null }).eq("id", profile.tenant_id)
}

async function cleanUp() {
  if (cleanup.tenantId && cleanup.closedThrough !== undefined) {
    await admin
      .from("tenants")
      .update({ payments_closed_through: cleanup.closedThrough })
      .eq("id", cleanup.tenantId)
  }
  if (cleanup.paymentIds.length > 0) {
    await admin.from("payment_allocations").delete().in("payment_id", cleanup.paymentIds)
    await admin.from("audit_logs").delete().in("entity_id", cleanup.paymentIds)
    await admin.from("payments").delete().in("id", cleanup.paymentIds)
  }
  if (cleanup.orderId) {
    await admin.from("audit_logs").delete().eq("order_id", cleanup.orderId)
    await admin.from("orders").delete().eq("id", cleanup.orderId)
  }
}

main()
  .catch((error) => {
    failures += 1
    console.error(`[FAIL] ${error.message}`)
  })
  .finally(async () => {
    await cleanUp()
    console.log(failures === 0 ? "All payment invariant tests passed." : `${failures} check(s) failed.`)
    process.exit(failures === 0 ? 0 : 1)
  })
