"use server"

import { revalidatePath } from "next/cache"

import { getOrderByOrderNo } from "@/lib/actions"
import { getCurrentProfile } from "@/lib/auth"
import { getMessages, type Messages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"
import { canApprovePayments, canOperatePayments } from "@/lib/permissions"
import { createClient } from "@/lib/supabase/server"
import { todayInTokyo } from "@/lib/utils"
import type {
  ActionResult,
  OpenOrderRow,
  OrderPaymentData,
  PaymentAllocationEntry,
  PaymentAllocationStatus,
  PaymentDetailData,
  PaymentListData,
  PaymentListRow,
  PaymentMethod,
} from "./types"

type PaymentBalanceRow = {
  payment_id: string
  payment_no: string | null
  received_at: string | null
  amount: number | null
  currency: string | null
  method: string | null
  payer_name: string | null
  external_ref: string | null
  memo: string | null
  created_at: string | null
  allocated: number | null
  unallocated: number | null
  allocation_status: string | null
  voided_at: string | null
  void_reason: string | null
}

type AllocationRow = {
  id: string
  payment_id: string
  order_id: string
  amount: number | null
  effective_on: string | null
  reverses_allocation_id: string | null
  reason: string | null
  created_at: string | null
  created_by: string | null
  order?: { order_no: string | null; title: string | null } | { order_no: string | null; title: string | null }[] | null
  payment?: { payment_no: string | null; payer_name: string | null } | { payment_no: string | null; payer_name: string | null }[] | null
}

type OrderPaymentSummaryRow = {
  order_id: string
  order_no: string | null
  title: string | null
  order_total: number | null
  paid: number | null
  outstanding: number | null
}

function unwrapOne<T>(value: T | T[] | null | undefined): T | null {
  if (Array.isArray(value)) return value[0] ?? null
  return value ?? null
}

function normalizeMethod(value: string | null): PaymentMethod {
  return value === "cash" || value === "other" ? value : "bank_transfer"
}

function normalizeAllocationStatus(value: string | null): PaymentAllocationStatus {
  if (value === "partially_allocated" || value === "fully_allocated" || value === "voided") return value
  return "unallocated"
}

function mapPaymentRow(row: PaymentBalanceRow): PaymentListRow {
  return {
    id: row.payment_id,
    paymentNo: row.payment_no ?? row.payment_id,
    receivedAt: row.received_at ?? "",
    amount: row.amount ?? 0,
    currency: (row.currency ?? "JPY").trim(),
    method: normalizeMethod(row.method),
    payerName: row.payer_name ?? "",
    allocated: row.allocated ?? 0,
    unallocated: row.unallocated ?? 0,
    allocationStatus: normalizeAllocationStatus(row.allocation_status),
    voidedAt: row.voided_at ?? null,
  }
}

async function getProfileNameMap(
  supabase: Awaited<ReturnType<typeof createClient>>,
  userIds: string[],
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(new Set(userIds.filter(Boolean)))
  if (uniqueIds.length === 0) return new Map()

  const { data } = await supabase
    .from("profiles")
    .select("id, display_name")
    .in("id", uniqueIds)

  const map = new Map<string, string>()
  for (const row of data ?? []) {
    if (row.id && row.display_name) map.set(row.id as string, row.display_name as string)
  }
  return map
}

function mapAllocationRow(
  row: AllocationRow,
  names: Map<string, string>,
  fallback: { paymentNo?: string; payerName?: string; orderNo?: string; orderTitle?: string } = {},
): PaymentAllocationEntry {
  const order = unwrapOne(row.order)
  const payment = unwrapOne(row.payment)

  return {
    id: row.id,
    paymentId: row.payment_id,
    paymentNo: payment?.payment_no ?? fallback.paymentNo ?? "",
    payerName: payment?.payer_name ?? fallback.payerName ?? "",
    orderId: row.order_id,
    orderNo: order?.order_no ?? fallback.orderNo ?? "",
    orderTitle: order?.title ?? fallback.orderTitle ?? "",
    amount: row.amount ?? 0,
    effectiveOn: row.effective_on ?? "",
    reversesAllocationId: row.reverses_allocation_id,
    reason: row.reason,
    createdAt: row.created_at ?? "",
    createdById: row.created_by ?? null,
    createdByName: row.created_by ? (names.get(row.created_by) ?? null) : null,
  }
}

function mapRpcError(message: string, m: Messages["payments"]["errors"]): string {
  if (message.includes("PERIOD_CLOSED")) return m.periodClosed
  if (message.includes("PAYMENT_OVERALLOCATED")) return m.overAllocated
  if (message.includes("ORDER_OVERPAID")) return m.orderOverpaid
  if (message.includes("PAYMENT_HAS_ALLOCATIONS")) return m.financialLocked
  if (message.includes("VOID_HAS_ALLOCATIONS")) return m.voidHasAllocations
  if (message.includes("PAYMENT_VOIDED")) return m.paymentVoided
  if (message.includes("ALREADY_VOIDED")) return m.alreadyVoided
  if (message.includes("AMOUNT_BELOW_PAID")) return m.amountBelowPaid
  if (message.includes("DUPLICATE_ORDER")) return m.duplicateOrder
  if (message.includes("FORBIDDEN")) return m.forbidden
  if (message.includes("INVALID_EFFECTIVE_DATE")) return m.invalidEffectiveDate
  if (message.includes("EFFECTIVE_BEFORE_RECEIVED")) return m.effectiveBeforeReceived
  if (message.includes("INVALID_RECEIVED_DATE")) return m.futureReceivedDate
  if (message.includes("PAYMENT_NOT_FOUND")) return m.notFound
  if (message.includes("ORDER_NOT_FOUND")) return m.orderNotFound
  if (message.includes("SELF_REVERSAL_FORBIDDEN")) return m.selfReversal
  if (message.includes("ALREADY_REVERSED")) return m.alreadyReversed
  if (message.includes("REVERSAL_TARGET_INVALID")) return m.reversalTarget
  if (message.includes("ALLOCATION_NOT_FOUND")) return m.notFound
  if (message.includes("INVALID_REASON")) return m.invalidReason
  if (message.includes("INVALID_CLOSE_DATE")) return m.invalidCloseDate
  if (message.includes("INVALID_")) return m.invalidInput
  if (message.includes("Demo quota exceeded")) return m.demoQuota
  if (message.includes("read-only mode") || message.includes("temporarily closed")) return m.demoReadOnly
  return message
}

async function getPaymentErrorMessages() {
  const locale = await getRequestLocale()
  return getMessages(locale).payments.errors
}

// ============ READS ============

export type PaymentListFilter = {
  query?: string
  status?: "all" | "open" | PaymentAllocationStatus
  dateFrom?: string
  dateTo?: string
  page?: number
  pageSize?: number
}

export async function getPaymentListData(input: PaymentListFilter = {}): Promise<PaymentListData> {
  const supabase = await createClient()
  const profile = await getCurrentProfile()
  const page = Math.max(1, input.page ?? 1)
  const pageSize = Math.min(100, Math.max(1, input.pageSize ?? 25))

  let request = supabase
    .from("v_payment_balance")
    .select(
      "payment_id, payment_no, received_at, amount, currency, method, payer_name, allocated, unallocated, allocation_status, voided_at, void_reason",
      { count: "exact" },
    )

  // Strip PostgREST or() syntax characters, then escape LIKE wildcards so
  // user input matches literally.
  const query = (input.query ?? "")
    .trim()
    .replaceAll(",", " ")
    .replaceAll("(", " ")
    .replaceAll(")", " ")
    .replaceAll("\\", "\\\\")
    .replaceAll("%", "\\%")
    .replaceAll("_", "\\_")
  if (query) {
    request = request.or(`payment_no.ilike.%${query}%,payer_name.ilike.%${query}%`)
  }

  if (input.status === "open") {
    request = request.gt("unallocated", 0).is("voided_at", null)
  } else if (input.status && input.status !== "all") {
    request = request.eq("allocation_status", input.status)
  }

  if (input.dateFrom) request = request.gte("received_at", input.dateFrom)
  if (input.dateTo) request = request.lte("received_at", input.dateTo)

  const from = (page - 1) * pageSize
  const { data, count } = await request
    .order("received_at", { ascending: false })
    .order("payment_no", { ascending: false })
    .range(from, from + pageSize - 1)

  // Open-balance totals aggregate in the database (v_payment_open_totals)
  // instead of shipping every open row to the app.
  let totalsRequest = supabase.from("v_payment_open_totals").select("open_count, unallocated_total")
  if (profile?.tenantId) totalsRequest = totalsRequest.eq("tenant_id", profile.tenantId)

  const [{ data: openTotals }, { data: tenantRow }] = await Promise.all([
    totalsRequest.maybeSingle(),
    profile?.tenantId
      ? supabase.from("tenants").select("payments_closed_through").eq("id", profile.tenantId).maybeSingle()
      : Promise.resolve({ data: null }),
  ])

  const totals = (openTotals ?? null) as { open_count: number | null; unallocated_total: number | null } | null

  return {
    rows: ((data ?? []) as PaymentBalanceRow[]).map(mapPaymentRow),
    totalCount: count ?? 0,
    page,
    pageSize,
    summary: {
      unallocatedTotal: totals?.unallocated_total ?? 0,
      unallocatedCount: totals?.open_count ?? 0,
    },
    canOperate: canOperatePayments(profile?.role),
    canApprove: canApprovePayments(profile?.role),
    closedThrough: (tenantRow as { payments_closed_through?: string | null } | null)?.payments_closed_through ?? null,
  }
}

export async function getPaymentDetailData(paymentNo: string): Promise<PaymentDetailData | null> {
  const supabase = await createClient()
  const profile = await getCurrentProfile()

  const { data: paymentRow } = await supabase
    .from("v_payment_balance")
    .select("*")
    .eq("payment_no", paymentNo)
    .maybeSingle()

  if (!paymentRow) return null
  const payment = paymentRow as PaymentBalanceRow

  const [{ data: allocationRows }, { data: openOrderRows }] = await Promise.all([
    supabase
      .from("payment_allocations")
      .select(
        "id, payment_id, order_id, amount, effective_on, reverses_allocation_id, reason, created_at, created_by, order:orders(order_no, title)",
      )
      .eq("payment_id", payment.payment_id)
      .order("created_at", { ascending: false }),
    supabase
      .from("v_order_payment_summary")
      .select("order_id, order_no, title, order_total, paid, outstanding")
      .gt("outstanding", 0)
      .order("order_no", { ascending: true })
      .limit(100),
  ])

  const allocations = (allocationRows ?? []) as AllocationRow[]
  const names = await getProfileNameMap(
    supabase,
    allocations.map((row) => row.created_by ?? ""),
  )

  const openOrders: OpenOrderRow[] = ((openOrderRows ?? []) as OrderPaymentSummaryRow[]).map((row) => ({
    orderId: row.order_id,
    orderNo: row.order_no ?? row.order_id,
    title: row.title ?? "Untitled order",
    orderTotal: row.order_total ?? 0,
    paid: row.paid ?? 0,
    outstanding: row.outstanding ?? 0,
  }))

  return {
    payment: {
      ...mapPaymentRow(payment),
      externalRef: payment.external_ref,
      memo: payment.memo,
      createdAt: payment.created_at ?? "",
      voidReason: payment.void_reason ?? null,
    },
    allocations: allocations.map((row) =>
      mapAllocationRow(row, names, {
        paymentNo: payment.payment_no ?? undefined,
        payerName: payment.payer_name ?? undefined,
      }),
    ),
    openOrders,
    canOperate: canOperatePayments(profile?.role),
    canApprove: canApprovePayments(profile?.role),
    isAdmin: profile?.role === "admin",
    currentUserId: profile?.id ?? null,
  }
}

export async function getOrderPaymentData(orderNo: string): Promise<OrderPaymentData | null> {
  const supabase = await createClient()
  const profile = await getCurrentProfile()

  const order = await getOrderByOrderNo(orderNo)
  if (!order) return null

  const [{ data: summaryRow }, { data: allocationRows }] = await Promise.all([
    supabase
      .from("v_order_payment_summary")
      .select("order_id, order_no, title, order_total, paid, outstanding")
      .eq("order_id", order.id)
      .maybeSingle(),
    supabase
      .from("payment_allocations")
      .select(
        "id, payment_id, order_id, amount, effective_on, reverses_allocation_id, reason, created_at, created_by, payment:payments(payment_no, payer_name)",
      )
      .eq("order_id", order.id)
      .order("created_at", { ascending: false }),
  ])

  const summary = (summaryRow ?? null) as OrderPaymentSummaryRow | null
  const allocations = (allocationRows ?? []) as AllocationRow[]
  const names = await getProfileNameMap(
    supabase,
    allocations.map((row) => row.created_by ?? ""),
  )

  return {
    order,
    summary: {
      orderTotal: summary?.order_total ?? 0,
      paid: summary?.paid ?? 0,
      outstanding: summary?.outstanding ?? 0,
    },
    allocations: allocations.map((row) =>
      mapAllocationRow(row, names, { orderNo: order.orderNo, orderTitle: order.title }),
    ),
    canOperate: canOperatePayments(profile?.role),
  }
}

// ============ MUTATIONS ============

export type RegisterPaymentInput = {
  receivedAt: string
  amount: number
  method: PaymentMethod
  payerName: string
  externalRef?: string
  memo?: string
}

export async function registerPayment(
  input: RegisterPaymentInput,
): Promise<ActionResult<{ paymentId: string; paymentNo: string; idempotent: boolean }>> {
  const supabase = await createClient()
  const errors = await getPaymentErrorMessages()

  if (!Number.isSafeInteger(input.amount) || input.amount <= 0) {
    return { success: false, error: errors.invalidInput, code: "invalid_amount" }
  }
  if (!input.receivedAt || !input.payerName.trim()) {
    return { success: false, error: errors.invalidInput, code: "invalid_input" }
  }

  // Demo quota is asserted inside the RPC, atomically with the write.
  const { data, error } = await supabase.rpc("register_payment", {
    p_received_at: input.receivedAt,
    p_amount: input.amount,
    p_method: input.method,
    p_payer_name: input.payerName,
    p_external_ref: input.externalRef?.trim() || null,
    p_memo: input.memo?.trim() || null,
  })

  if (error) {
    return { success: false, error: mapRpcError(error.message, errors), code: error.code }
  }

  const payload = (data ?? {}) as { payment_id?: string; payment_no?: string; idempotent?: boolean }
  revalidatePath("/payments")

  return {
    success: true,
    data: {
      paymentId: payload.payment_id ?? "",
      paymentNo: payload.payment_no ?? "",
      idempotent: Boolean(payload.idempotent),
    },
  }
}

export type UpdatePaymentInput = {
  payerName?: string
  memo?: string
  receivedAt?: string
  amount?: number
}

export async function updatePayment(
  paymentId: string,
  input: UpdatePaymentInput,
): Promise<ActionResult<{ paymentNo: string }>> {
  const supabase = await createClient()
  const errors = await getPaymentErrorMessages()

  if (input.amount !== undefined && (!Number.isSafeInteger(input.amount) || input.amount <= 0)) {
    return { success: false, error: errors.invalidInput, code: "invalid_amount" }
  }

  const { data, error } = await supabase.rpc("update_payment", {
    p_payment_id: paymentId,
    p_payer_name: input.payerName?.trim() || null,
    p_memo: input.memo ?? null,
    p_received_at: input.receivedAt || null,
    p_amount: input.amount ?? null,
  })

  if (error) {
    return { success: false, error: mapRpcError(error.message, errors), code: error.code }
  }

  const payload = (data ?? {}) as { payment_no?: string }
  revalidatePath("/payments")

  return { success: true, data: { paymentNo: payload.payment_no ?? "" } }
}

export type AllocationRequest = {
  orderId: string
  amount: number
}

export async function allocatePayment(
  paymentId: string,
  allocations: AllocationRequest[],
  effectiveOn?: string,
): Promise<ActionResult<{ allocated: number; unallocated: number }>> {
  const supabase = await createClient()
  const errors = await getPaymentErrorMessages()

  if (!allocations.length) {
    return { success: false, error: errors.invalidInput, code: "empty_allocations" }
  }
  for (const entry of allocations) {
    if (!entry.orderId || !Number.isSafeInteger(entry.amount) || entry.amount <= 0) {
      return { success: false, error: errors.invalidInput, code: "invalid_allocation" }
    }
  }

  const { data, error } = await supabase.rpc("allocate_payment", {
    p_payment_id: paymentId,
    p_allocations: allocations.map((entry) => ({ order_id: entry.orderId, amount: entry.amount })),
    p_effective_on: effectiveOn || todayInTokyo(),
  })

  if (error) {
    return { success: false, error: mapRpcError(error.message, errors), code: error.code }
  }

  const payload = (data ?? {}) as { allocated?: number; unallocated?: number }
  revalidatePath("/payments")
  revalidatePath("/orders")

  return {
    success: true,
    data: {
      allocated: payload.allocated ?? 0,
      unallocated: payload.unallocated ?? 0,
    },
  }
}

export async function reverseAllocation(
  allocationId: string,
  reason: string,
): Promise<ActionResult<{ reversedAmount: number; selfReversal: boolean }>> {
  const supabase = await createClient()
  const errors = await getPaymentErrorMessages()

  if (!reason.trim()) {
    return { success: false, error: errors.invalidReason, code: "invalid_reason" }
  }

  const { data, error } = await supabase.rpc("reverse_allocation", {
    p_allocation_id: allocationId,
    p_reason: reason.trim(),
  })

  if (error) {
    return { success: false, error: mapRpcError(error.message, errors), code: error.code }
  }

  const payload = (data ?? {}) as { reversed_amount?: number; self_reversal?: boolean }
  revalidatePath("/payments")
  revalidatePath("/orders")

  return {
    success: true,
    data: {
      reversedAmount: payload.reversed_amount ?? 0,
      selfReversal: Boolean(payload.self_reversal),
    },
  }
}

export async function closePaymentsThrough(
  through: string,
): Promise<ActionResult<{ closedThrough: string }>> {
  const supabase = await createClient()
  const errors = await getPaymentErrorMessages()

  if (!through) {
    return { success: false, error: errors.invalidCloseDate, code: "invalid_close_date" }
  }

  const { data, error } = await supabase.rpc("close_payments_through", {
    p_through: through,
  })

  if (error) {
    return { success: false, error: mapRpcError(error.message, errors), code: error.code }
  }

  const payload = (data ?? {}) as { closed_through?: string }
  revalidatePath("/payments")

  return { success: true, data: { closedThrough: payload.closed_through ?? through } }
}

export async function voidPayment(
  paymentId: string,
  reason: string,
): Promise<ActionResult<{ paymentNo: string }>> {
  const supabase = await createClient()
  const errors = await getPaymentErrorMessages()

  if (!reason.trim()) {
    return { success: false, error: errors.invalidReason, code: "invalid_reason" }
  }

  const { data, error } = await supabase.rpc("void_payment", {
    p_payment_id: paymentId,
    p_reason: reason.trim(),
  })

  if (error) {
    return { success: false, error: mapRpcError(error.message, errors), code: error.code }
  }

  const payload = (data ?? {}) as { payment_no?: string }
  revalidatePath("/payments")

  return { success: true, data: { paymentNo: payload.payment_no ?? "" } }
}

export async function setOrderAmount(
  orderId: string,
  amount: number,
): Promise<ActionResult<{ totalAmount: number }>> {
  const supabase = await createClient()
  const errors = await getPaymentErrorMessages()

  if (!Number.isSafeInteger(amount) || amount < 0) {
    return { success: false, error: errors.invalidInput, code: "invalid_amount" }
  }

  const { data, error } = await supabase.rpc("set_order_amount", {
    p_order_id: orderId,
    p_amount: amount,
  })

  if (error) {
    return { success: false, error: mapRpcError(error.message, errors), code: error.code }
  }

  const payload = (data ?? {}) as { total_amount?: number }
  revalidatePath("/orders")
  revalidatePath("/payments")

  return { success: true, data: { totalAmount: payload.total_amount ?? amount } }
}
