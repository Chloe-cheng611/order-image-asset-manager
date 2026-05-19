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
const supabaseServiceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.")
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseAnonKey)
const assetClient = supabaseServiceRoleKey ? createClient(supabaseUrl, supabaseServiceRoleKey) : null
const readClient = assetClient || supabase

const summary = {
  read: null,
  v2OrderSummary: null,
  relationGraph: null,
  v2RejectionReasons: null,
  demoTenantIsolation: null,
  demoQuotaGuard: null,
  anonymousWriteGuards: null,
  auditDeleteGuard: null,
  uploadStorage: null,
  addImageAsset: null,
  assetReviewInsert: null,
  cleanup: {},
}

let tempAssetId = null
let tempAssetReviewId = null
let tempAuditLogId = null
let tempStoragePath = null
let tempTenantId = null
let tempOtherOrderId = null

try {
  const { data: orders, error: ordersError } = await readClient
    .from("orders")
    .select("id, order_no")
    .limit(5)

  if (ordersError) {
    throw new Error(`Failed to read orders: ${ordersError.message}`)
  }

  if (!orders || orders.length < 3) {
    throw new Error("Need at least 3 orders in the database to run the smoke test.")
  }

  const sourceOrder = orders[0]
  const secondOrder = orders[1]
  const thirdOrder = orders[2]

  summary.read = {
    ok: true,
    sourceOrder: sourceOrder.order_no,
    totalSampled: orders.length,
  }

  const summaryRead = await readClient
    .from("v_orders_with_summary")
    .select("id, order_no, total_assets, pending_candidates, latest_activity_at, assignee_display_name, reviewer_display_name")
    .limit(3)

  summary.v2OrderSummary = {
    ok: !summaryRead.error,
    sampled: summaryRead.data?.length ?? 0,
    error: summaryRead.error?.message ?? null,
  }

  const privilegedClient = assetClient || supabase

  const relationGraph = await privilegedClient.rpc("get_relation_graph", {
    p_order_id: sourceOrder.id,
  })
  const graphPayload =
    relationGraph.data && typeof relationGraph.data === "object" && !Array.isArray(relationGraph.data)
      ? relationGraph.data
      : null

  summary.relationGraph = {
    ok:
      !relationGraph.error &&
      Boolean(graphPayload) &&
      Array.isArray(graphPayload.nodes) &&
      Array.isArray(graphPayload.links) &&
      Array.isArray(graphPayload.candidates),
    nodes: Array.isArray(graphPayload?.nodes) ? graphPayload.nodes.length : 0,
    links: Array.isArray(graphPayload?.links) ? graphPayload.links.length : 0,
    candidates: Array.isArray(graphPayload?.candidates) ? graphPayload.candidates.length : 0,
    error: relationGraph.error?.message ?? null,
  }

  const rejectionReasons = await privilegedClient
    .from("rejection_reasons")
    .select("id, code, label_ja, label_en")
    .eq("is_active", true)
    .limit(10)

  summary.v2RejectionReasons = {
    ok: !rejectionReasons.error && (rejectionReasons.data?.length ?? 0) > 0,
    sampled: rejectionReasons.data?.length ?? 0,
    error: rejectionReasons.error?.message ?? null,
  }

  const demoEmail = process.env.DEMO_USER_EMAIL
  const demoPassword = process.env.DEMO_USER_PASSWORD
  if (assetClient && demoEmail && demoPassword) {
    const demoClient = createClient(supabaseUrl, supabaseAnonKey)
    const demoSignIn = await demoClient.auth.signInWithPassword({
      email: demoEmail,
      password: demoPassword,
    })

    if (demoSignIn.error) {
      summary.demoTenantIsolation = {
        ok: false,
        error: demoSignIn.error.message,
      }
      summary.demoQuotaGuard = {
        ok: false,
        error: demoSignIn.error.message,
      }
    } else {
      const demoOrders = await demoClient.from("orders").select("id, tenant_id, order_no").limit(3)
      tempTenantId = crypto.randomUUID()
      tempOtherOrderId = crypto.randomUUID()

      const otherTenant = await assetClient
        .from("tenants")
        .insert({
          id: tempTenantId,
          slug: `smoke-${Date.now()}`,
          name: "Smoke Other Tenant",
        })
        .select("id")
        .single()

      const otherOrder = otherTenant.error
        ? { data: null, error: otherTenant.error }
        : await assetClient
            .from("orders")
            .insert({
              id: tempOtherOrderId,
              tenant_id: tempTenantId,
              order_no: `SMOKE-${Date.now()}`,
              title: "Smoke Other Tenant Order",
              status: "active",
              asset_status: "missing",
            })
            .select("id")
            .single()

      const blockedOtherOrder = otherOrder.error
        ? { data: null, error: otherOrder.error }
        : await demoClient.from("orders").select("id").eq("id", tempOtherOrderId)

      summary.demoTenantIsolation = {
        ok:
          !demoOrders.error &&
          (demoOrders.data?.length ?? 0) > 0 &&
          !otherTenant.error &&
          !otherOrder.error &&
          !blockedOtherOrder.error &&
          Array.isArray(blockedOtherOrder.data) &&
          blockedOtherOrder.data.length === 0,
        demoOrders: demoOrders.data?.length ?? 0,
        otherTenantSetupError: otherTenant.error?.message ?? null,
        otherOrderSetupError: otherOrder.error?.message ?? null,
        blockedOtherOrderError: blockedOtherOrder.error?.message ?? null,
      }

      const demoOrderId = demoOrders.data?.[0]?.id
      const quotaExceeded = demoOrderId
        ? await demoClient.rpc("assert_demo_quota_for_order", {
            p_order_id: demoOrderId,
            p_action: "asset.upload",
            p_weight: 999999,
            p_metadata: { source: "smoke-test" },
          })
        : { data: null, error: new Error("No demo order visible") }

      summary.demoQuotaGuard = {
        ok: Boolean(quotaExceeded.error?.message?.includes("Demo quota exceeded")),
        error: quotaExceeded.error?.message ?? null,
      }
    }
  } else {
    summary.demoTenantIsolation = {
      ok: null,
      skipped: true,
      reason: "Set DEMO_USER_EMAIL and DEMO_USER_PASSWORD to test demo tenant isolation.",
    }
    summary.demoQuotaGuard = {
      ok: null,
      skipped: true,
      reason: "Set DEMO_USER_EMAIL and DEMO_USER_PASSWORD to test demo quota guard.",
    }
  }

  const linkInsert = await supabase
    .from("order_links")
    .insert({
      source_order_id: sourceOrder.id,
      target_order_id: thirdOrder.id,
      link_type: "same",
      group_name: "smoke-test",
    })
    .select("id")
    .single()

  const auditInsert = await supabase
    .from("audit_logs")
    .insert({
      order_id: sourceOrder.id,
      action: "updated",
      entry_type: "tag",
      target_order_no: sourceOrder.order_no,
      details: "smoke test",
    })
    .select("id")
    .single()

  const candidateInsert = await supabase
    .from("candidates")
    .insert({
      source_order_id: secondOrder.id,
      target_order_id: thirdOrder.id,
      reason: "smoke test",
      confidence: "low",
      suggested_column: "references",
    })
    .select("id")
    .single()

  summary.anonymousWriteGuards = {
    ok: Boolean(linkInsert.error && auditInsert.error && candidateInsert.error),
    orderLinks: linkInsert.error?.message ?? null,
    auditLogs: auditInsert.error?.message ?? null,
    candidates: candidateInsert.error?.message ?? null,
  }

  if (assetClient) {
    const tempAudit = await assetClient
      .from("audit_logs")
      .insert({
        order_id: sourceOrder.id,
        action: "updated",
        entry_type: "order",
        target_order_no: sourceOrder.order_no,
        details: "smoke test delete guard",
        event_name: "smoke_test.audit_delete_guard",
      })
      .select("id")
      .single()

    tempAuditLogId = tempAudit.data?.id ?? null

    const anonAuditDelete = tempAuditLogId
      ? await supabase.from("audit_logs").delete().eq("id", tempAuditLogId).select("id")
      : { data: null, error: tempAudit.error }
    const auditStillExists = tempAuditLogId
      ? await assetClient.from("audit_logs").select("id").eq("id", tempAuditLogId).maybeSingle()
      : { data: null, error: tempAudit.error }

    summary.auditDeleteGuard = {
      ok:
        !tempAudit.error &&
        !anonAuditDelete.error &&
        Array.isArray(anonAuditDelete.data) &&
        anonAuditDelete.data.length === 0 &&
        Boolean(auditStillExists.data),
      setupError: tempAudit.error?.message ?? null,
      deleteError: anonAuditDelete.error?.message ?? null,
      stillExists: Boolean(auditStillExists.data),
    }

    tempStoragePath = `${sourceOrder.id}/smoke-test-${Date.now()}.png`
    const pngBytes = new Uint8Array([
      0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d,
      0x49, 0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01,
      0x08, 0x06, 0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00,
      0x0a, 0x49, 0x44, 0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00,
      0x05, 0x00, 0x01, 0x0d, 0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49,
      0x45, 0x4e, 0x44, 0xae, 0x42, 0x60, 0x82,
    ])
    const file = new File([pngBytes], "smoke-test.png", { type: "image/png" })
    const upload = await assetClient.storage.from("image-assets").upload(tempStoragePath, file)

    summary.uploadStorage = {
      ok: !upload.error,
      error: upload.error?.message ?? null,
    }

    if (!upload.error) {
      const imageInsert = await assetClient
        .from("image_assets")
        .insert({
          order_id: sourceOrder.id,
          storage_path: tempStoragePath,
          filename: "smoke-test.png",
          tags: ["smoke-test"],
          note: "temporary validation",
          uploaded_by: null,
          file_size_bytes: file.size,
          mime_type: file.type,
          metadata: {
            source: "smoke-test",
          },
        })
        .select("id")
        .single()

      summary.addImageAsset = {
        ok: !imageInsert.error,
        error: imageInsert.error?.message ?? null,
      }
      tempAssetId = imageInsert.data?.id ?? null

      if (tempAssetId) {
        const reviewInsert = await assetClient
          .from("asset_reviews")
          .insert({
            asset_id: tempAssetId,
            order_id: sourceOrder.id,
            reviewer_id: null,
            judgment: "on_hold",
            comment_text: "smoke test review",
            asset_snapshot: {
              source: "smoke-test",
              filename: "smoke-test.png",
            },
          })
          .select("id")
          .single()

        summary.assetReviewInsert = {
          ok: !reviewInsert.error,
          error: reviewInsert.error?.message ?? null,
        }
        tempAssetReviewId = reviewInsert.data?.id ?? null
      }
    }
  } else {
    summary.auditDeleteGuard = {
      ok: null,
      skipped: true,
      reason: "Audit delete guard requires SUPABASE_SERVICE_ROLE_KEY to create and inspect a temporary log.",
    }
    summary.uploadStorage = {
      ok: null,
      skipped: true,
      reason: "Private asset smoke test requires SUPABASE_SERVICE_ROLE_KEY or an authenticated test session.",
    }
    summary.addImageAsset = {
      ok: null,
      skipped: true,
      reason: "Private image_assets writes are intentionally blocked for anonymous clients.",
    }
    summary.assetReviewInsert = {
      ok: null,
      skipped: true,
      reason: "asset_reviews smoke test requires SUPABASE_SERVICE_ROLE_KEY.",
    }
  }
} finally {
  if (tempOtherOrderId) {
    const { error } = await (assetClient || supabase).from("orders").delete().eq("id", tempOtherOrderId)
    summary.cleanup.otherTenantOrder = error?.message ?? null
  }

  if (tempTenantId) {
    const { error } = await (assetClient || supabase).from("tenants").delete().eq("id", tempTenantId)
    summary.cleanup.otherTenant = error?.message ?? null
  }

  if (tempAssetReviewId) {
    const { error } = await (assetClient || supabase).from("asset_reviews").delete().eq("id", tempAssetReviewId)
    summary.cleanup.assetReview = error?.message ?? null
  }

  if (tempAssetId) {
    const { error } = await (assetClient || supabase).from("image_assets").delete().eq("id", tempAssetId)
    summary.cleanup.imageAsset = error?.message ?? null
  }

  if (tempAuditLogId) {
    const { error } = await (assetClient || supabase).from("audit_logs").delete().eq("id", tempAuditLogId)
    summary.cleanup.auditLog = error?.message ?? null
  }

  if (tempStoragePath) {
    const { error } = await (assetClient || supabase).storage.from("image-assets").remove([tempStoragePath])
    summary.cleanup.storage = error?.message ?? null
  }
}

console.log(JSON.stringify(summary, null, 2))
