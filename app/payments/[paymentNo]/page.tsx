import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft, Undo2 } from "lucide-react"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { PaymentAllocateForm } from "@/components/workspace/payment-allocate-form"
import { PaymentEditDialog } from "@/components/workspace/payment-edit-dialog"
import { PaymentReverseDialog } from "@/components/workspace/payment-reverse-dialog"
import { PaymentVoidDialog } from "@/components/workspace/payment-void-dialog"
import { Badge } from "@/components/ui/badge"
import { getCurrentUser } from "@/lib/auth"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"
import { getPaymentDetailData } from "@/lib/payment-actions"
import { cn, formatMoney } from "@/lib/utils"

interface PaymentDetailPageProps {
  params: Promise<{ paymentNo: string }>
}

export default async function PaymentDetailPage({ params }: PaymentDetailPageProps) {
  const user = await getCurrentUser()
  if (!user) redirect("/auth")

  const locale = await getRequestLocale()
  const messages = getMessages(locale)
  const copy = messages.payments.detail
  const intl = locale === "ja" ? "ja-JP" : "en-US"

  const { paymentNo } = await params
  const data = await getPaymentDetailData(decodeURIComponent(paymentNo))
  if (!data) redirect("/payments")

  const { payment, allocations, openOrders, canOperate, canApprove, isAdmin, currentUserId } = data
  const financialLocked = allocations.length > 0
  const isVoided = Boolean(payment.voidedAt)

  // Standing (un-reversed) amount per positive allocation: reversal rows carry
  // negative amounts and point at their target via reversesAllocationId.
  const reversedByTarget = new Map<string, number>()
  for (const entry of allocations) {
    if (entry.reversesAllocationId) {
      reversedByTarget.set(
        entry.reversesAllocationId,
        (reversedByTarget.get(entry.reversesAllocationId) ?? 0) + entry.amount,
      )
    }
  }

  const summaryCards = [
    { label: copy.amount, value: formatMoney(payment.amount, payment.currency), accent: false },
    { label: copy.allocated, value: formatMoney(payment.allocated, payment.currency), accent: false },
    { label: copy.unallocated, value: formatMoney(payment.unallocated, payment.currency), accent: payment.unallocated > 0 },
  ]

  const metaRows = [
    { label: copy.receivedAt, value: payment.receivedAt ? new Date(payment.receivedAt).toLocaleDateString(intl) : messages.common.none },
    { label: copy.method, value: messages.payments.list.method[payment.method] },
    { label: copy.payer, value: payment.payerName },
    { label: copy.externalRef, value: payment.externalRef ?? messages.common.none },
    { label: copy.memo, value: payment.memo ?? messages.common.none },
  ]

  return (
    <WorkspaceShell
      active="payments"
      description={messages.payments.list.description}
      title={payment.paymentNo}
      userEmail={user.email ?? null}
    >
      <div className="flex items-center justify-between gap-3">
        <Link
          className="ops-focus-ring inline-flex items-center gap-1.5 rounded px-1 py-0.5 text-sm text-[var(--ink-3)] transition hover:text-[var(--ink-1)]"
          href="/payments"
        >
          <ArrowLeft className="h-4 w-4" />
          {copy.backToList}
        </Link>
        <div className="flex items-center gap-2">
          {isVoided ? (
            <Badge className="border-rose-200/70 bg-rose-50 text-rose-700" variant="outline">
              {messages.payments.list.status.voided}
            </Badge>
          ) : null}
          {canApprove && !isVoided ? (
            <PaymentVoidDialog
              amount={payment.amount}
              currency={payment.currency}
              netAllocated={payment.allocated}
              paymentId={payment.id}
              paymentNo={payment.paymentNo}
            />
          ) : null}
          {canOperate && !isVoided ? (
            <PaymentEditDialog
              amount={payment.amount}
              financialLocked={financialLocked}
              memo={payment.memo}
              payerName={payment.payerName}
              paymentId={payment.id}
              receivedAt={payment.receivedAt}
            />
          ) : null}
        </div>
      </div>

      {isVoided ? (
        <p className="rounded-md border border-rose-200/70 bg-rose-50 px-3 py-2 text-sm text-rose-700">
          {copy.void.voidedNotice}
          {payment.voidReason ? ` — ${copy.reasonLabel}: ${payment.voidReason}` : null}
        </p>
      ) : null}

      {/* Balance summary */}
      <section className="grid grid-cols-1 gap-2.5 sm:grid-cols-3 sm:gap-3">
        {summaryCards.map(({ label, value, accent }) => (
          <div className="ops-panel px-4 py-3.5" key={label}>
            <p className="ops-kicker">{label}</p>
            <p
              className={cn(
                "mt-2.5 text-[1.65rem] font-semibold leading-none tracking-tight tabular-nums",
                accent ? "text-amber-600" : "text-[var(--ink-1)]",
              )}
            >
              {value}
            </p>
          </div>
        ))}
      </section>

      {/* Meta */}
      <section className="ops-panel px-4 py-4">
        {financialLocked ? (
          <p className="mb-3 rounded-md bg-[var(--secondary)] px-3 py-2 text-xs text-[var(--ink-3)]">{copy.lockedHint}</p>
        ) : null}
        <dl className="grid grid-cols-1 gap-x-8 gap-y-2 sm:grid-cols-2">
          {metaRows.map(({ label, value }) => (
            <div className="flex items-baseline justify-between gap-4 border-b border-[var(--soft-divider)] py-1.5 sm:justify-start" key={label}>
              <dt className="w-28 shrink-0 text-xs uppercase tracking-wider text-[var(--ink-4)]">{label}</dt>
              <dd className="min-w-0 truncate text-sm text-[var(--ink-2)]">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      {/* Allocation (SC-03) */}
      {canOperate && !isVoided ? (
        <section className="ops-panel px-4 py-4">
          <h2 className="text-sm font-semibold text-[var(--ink-1)]">{copy.allocate.title}</h2>
          <p className="mb-4 mt-1 text-xs text-[var(--ink-4)]">{copy.allocate.description}</p>
          <PaymentAllocateForm
            currency={payment.currency}
            openOrders={openOrders}
            paymentId={payment.id}
            receivedAt={payment.receivedAt}
            unallocated={payment.unallocated}
          />
        </section>
      ) : null}

      {/* Allocation history */}
      <section className="ops-panel px-4 py-4">
        <h2 className="mb-3 text-sm font-semibold text-[var(--ink-1)]">{copy.historyTitle}</h2>
        {allocations.length === 0 ? (
          <p className="text-sm text-[var(--ink-4)]">{copy.historyEmpty}</p>
        ) : (
          <ol className="space-y-0">
            {allocations.map((entry) => {
              const isReversal = entry.amount < 0
              const remaining = entry.amount + (reversedByTarget.get(entry.id) ?? 0)
              const canReverse = canApprove && !isReversal && remaining > 0

              return (
                <li
                  className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-[var(--soft-divider)] py-2.5 last:border-b-0"
                  key={entry.id}
                >
                  <span className="w-32 shrink-0 text-xs tabular-nums text-[var(--ink-4)]">
                    {entry.createdAt ? new Date(entry.createdAt).toLocaleString(intl) : messages.common.none}
                  </span>
                  {isReversal ? (
                    <Badge className="gap-1 border-rose-200/70 bg-rose-50 text-rose-700" variant="outline">
                      <Undo2 className="h-3 w-3" />
                      {copy.reversalBadge}
                    </Badge>
                  ) : null}
                  <Link
                    className="ops-focus-ring rounded font-medium text-[var(--ink-1)] underline-offset-2 hover:underline"
                    href={`/orders/${entry.orderNo}/payments`}
                  >
                    {entry.orderNo}
                  </Link>
                  <span className="max-w-[220px] truncate text-xs text-[var(--ink-4)]">{entry.orderTitle}</span>
                  <span
                    className={cn(
                      "ml-auto font-semibold tabular-nums",
                      isReversal ? "text-rose-600" : "text-[var(--ink-1)]",
                    )}
                  >
                    {formatMoney(entry.amount, payment.currency)}
                  </span>
                  {entry.createdByName ? (
                    <span className="text-xs text-[var(--ink-4)]">
                      {copy.byLabel} {entry.createdByName}
                    </span>
                  ) : null}
                  {canReverse ? (
                    <PaymentReverseDialog
                      allocationId={entry.id}
                      currency={payment.currency}
                      isAdmin={isAdmin}
                      isOwn={Boolean(currentUserId && entry.createdById === currentUserId)}
                      orderNo={entry.orderNo}
                      remaining={remaining}
                    />
                  ) : null}
                  {entry.reason ? (
                    <span className="w-full text-xs text-[var(--ink-4)]">
                      {copy.reasonLabel}: {entry.reason}
                    </span>
                  ) : null}
                </li>
              )
            })}
          </ol>
        )}
      </section>
    </WorkspaceShell>
  )
}
