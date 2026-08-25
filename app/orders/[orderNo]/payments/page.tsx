import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowRight, Undo2 } from "lucide-react"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { OrderAmountDialog } from "@/components/workspace/order-amount-dialog"
import { Badge } from "@/components/ui/badge"
import { getCurrentUser } from "@/lib/auth"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"
import { getOrderPaymentData } from "@/lib/payment-actions"
import { cn, formatMoney } from "@/lib/utils"

interface OrderPaymentsPageProps {
  params: Promise<{ orderNo: string }>
}

export default async function OrderPaymentsPage({ params }: OrderPaymentsPageProps) {
  const user = await getCurrentUser()
  if (!user) redirect("/auth")

  const locale = await getRequestLocale()
  const messages = getMessages(locale)
  const copy = messages.payments.orderTab
  const detail = messages.payments.detail
  const intl = locale === "ja" ? "ja-JP" : "en-US"

  const { orderNo } = await params
  const data = await getOrderPaymentData(decodeURIComponent(orderNo))
  if (!data) redirect("/orders")

  const { order, summary, allocations, canOperate } = data

  const summaryCards = [
    { label: copy.orderTotal, value: formatMoney(summary.orderTotal), accent: false },
    { label: copy.paid, value: formatMoney(summary.paid), accent: false },
    { label: copy.outstanding, value: formatMoney(summary.outstanding), accent: summary.outstanding > 0 },
  ]

  return (
    <WorkspaceShell
      active="payments"
      currentOrderNo={order.orderNo}
      description={copy.description}
      title={`${order.orderNo} — ${copy.title}`}
      userEmail={user.email ?? null}
    >
      {/* Order payment summary (SC-04) */}
      {canOperate ? (
        <div className="flex justify-end">
          <OrderAmountDialog
            currentAmount={summary.orderTotal}
            orderId={order.id}
            orderNo={order.orderNo}
            paid={summary.paid}
          />
        </div>
      ) : null}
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

      {/* Allocation history for this order */}
      <section className="ops-panel px-4 py-4">
        <div className="mb-3 flex items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-[var(--ink-1)]">{copy.historyTitle}</h2>
          <Link
            className="ops-focus-ring inline-flex items-center gap-1 rounded px-1 py-0.5 text-sm text-[var(--ink-3)] transition hover:text-[var(--ink-1)]"
            href="/payments"
          >
            {copy.goToPayments}
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
        {allocations.length === 0 ? (
          <p className="text-sm text-[var(--ink-4)]">{copy.empty}</p>
        ) : (
          <ol className="space-y-0">
            {allocations.map((entry) => {
              const isReversal = entry.amount < 0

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
                      {detail.reversalBadge}
                    </Badge>
                  ) : null}
                  <Link
                    className="ops-focus-ring rounded font-medium text-[var(--accent-strong)] underline-offset-2 hover:underline"
                    href={`/payments/${entry.paymentNo}`}
                  >
                    {entry.paymentNo}
                  </Link>
                  <span className="max-w-[220px] truncate text-xs text-[var(--ink-4)]">{entry.payerName}</span>
                  <span
                    className={cn(
                      "ml-auto font-semibold tabular-nums",
                      isReversal ? "text-rose-600" : "text-[var(--ink-1)]",
                    )}
                  >
                    {formatMoney(entry.amount)}
                  </span>
                  {entry.createdByName ? (
                    <span className="text-xs text-[var(--ink-4)]">
                      {detail.byLabel} {entry.createdByName}
                    </span>
                  ) : null}
                  {entry.reason ? (
                    <span className="w-full text-xs text-[var(--ink-4)]">
                      {detail.reasonLabel}: {entry.reason}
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
