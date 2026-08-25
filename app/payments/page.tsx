import Link from "next/link"
import { redirect } from "next/navigation"
import { Banknote, CalendarCheck, Search, Wallet } from "lucide-react"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { PaymentCloseDialog } from "@/components/workspace/payment-close-dialog"
import { PaymentRegisterDialog } from "@/components/workspace/payment-register-dialog"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getCurrentUser } from "@/lib/auth"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"
import { getPaymentListData, type PaymentListFilter } from "@/lib/payment-actions"
import type { PaymentAllocationStatus, PaymentListRow } from "@/lib/types"
import { cn, formatMoney } from "@/lib/utils"

interface PaymentsPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function getParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key]
  return Array.isArray(value) ? value[0] : value
}

function makeHref(
  params: Record<string, string | string[] | undefined>,
  next: Record<string, string | number | undefined>,
) {
  const query = new URLSearchParams()

  for (const [key, value] of Object.entries(params)) {
    const normalized = Array.isArray(value) ? value[0] : value
    if (normalized) query.set(key, normalized)
  }

  for (const [key, value] of Object.entries(next)) {
    if (value === undefined || value === "") {
      query.delete(key)
    } else {
      query.set(key, String(value))
    }
  }

  const suffix = query.toString()
  return suffix ? `/payments?${suffix}` : "/payments"
}

function statusBadgeClass(status: PaymentAllocationStatus) {
  if (status === "voided") return "border-rose-200/70 bg-rose-50 text-rose-700"
  if (status === "fully_allocated") return "border-emerald-200/70 bg-emerald-50 text-emerald-700"
  if (status === "partially_allocated") return "border-[rgba(79,70,229,0.18)] bg-[rgba(79,70,229,0.06)] text-[var(--accent-strong)]"
  return "border-amber-200/70 bg-amber-50 text-amber-700"
}

export default async function PaymentsPage({ searchParams }: PaymentsPageProps) {
  const user = await getCurrentUser()
  if (!user) redirect("/auth")

  const locale = await getRequestLocale()
  const messages = getMessages(locale)
  const copy = messages.payments.list

  const params = await searchParams
  const query = getParam(params, "q") ?? ""
  const status = (getParam(params, "status") ?? "all") as NonNullable<PaymentListFilter["status"]>
  const page = Number(getParam(params, "page") ?? 1)

  const data = await getPaymentListData({ query, status, page, pageSize: 25 })
  const totalPages = Math.max(1, Math.ceil(data.totalCount / data.pageSize))

  const statusTabs: Array<{ key: NonNullable<PaymentListFilter["status"]>; label: string }> = [
    { key: "all", label: copy.filters.all },
    { key: "open", label: copy.filters.open },
    { key: "unallocated", label: copy.filters.unallocated },
    { key: "partially_allocated", label: copy.filters.partial },
    { key: "fully_allocated", label: copy.filters.full },
    { key: "voided", label: copy.filters.voided },
  ]

  const methodLabel = (row: PaymentListRow) => copy.method[row.method]
  const statusLabel = (row: PaymentListRow) => copy.status[row.allocationStatus]
  const intl = locale === "ja" ? "ja-JP" : "en-US"

  return (
    <WorkspaceShell
      active="payments"
      description={copy.description}
      title={copy.title}
      userEmail={user.email ?? null}
    >
      {/* Summary strip */}
      <section className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-4">
        <div className="ops-panel px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <p className="ops-kicker">{copy.summaryUnallocated}</p>
            <Wallet className="h-3.5 w-3.5 text-amber-500" strokeWidth={2} />
          </div>
          <p className="mt-2.5 text-[1.65rem] font-semibold leading-none tracking-tight text-[var(--ink-1)] tabular-nums">
            {formatMoney(data.summary.unallocatedTotal)}
          </p>
          <p className="mt-1 text-xs text-[var(--ink-4)]">{copy.summaryUnallocatedCount(data.summary.unallocatedCount)}</p>
        </div>
        <div className="ops-panel px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <p className="ops-kicker">{copy.columns.status}</p>
            <Banknote className="h-3.5 w-3.5 text-[var(--ink-4)]" strokeWidth={2} />
          </div>
          <p className="mt-2.5 text-[1.65rem] font-semibold leading-none tracking-tight text-[var(--ink-1)]">
            {data.totalCount}
          </p>
          <p className="mt-1 text-xs text-[var(--ink-4)]">{messages.common.items}</p>
        </div>
        <div className="ops-panel px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <p className="ops-kicker">{messages.payments.close.currentLabel}</p>
            <CalendarCheck className="h-3.5 w-3.5 text-[var(--ink-4)]" strokeWidth={2} />
          </div>
          <p className="mt-2.5 text-lg font-semibold leading-none tracking-tight text-[var(--ink-1)] tabular-nums">
            {data.closedThrough
              ? new Date(data.closedThrough).toLocaleDateString(intl)
              : messages.payments.close.notClosed}
          </p>
          {data.canApprove ? (
            <div className="mt-2">
              <PaymentCloseDialog closedThrough={data.closedThrough} />
            </div>
          ) : null}
        </div>
      </section>

      {/* Table panel */}
      <section className="ops-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--soft-divider)] px-4 py-3">
          <form action="/payments" className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="relative w-full min-w-0 flex-1 sm:w-auto sm:min-w-64 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-4)]" />
              <Input
                className="ops-input ops-focus-ring h-9 rounded-md pl-9 text-sm placeholder:text-[var(--ink-4)]"
                defaultValue={query}
                name="q"
                placeholder={copy.searchPlaceholder}
              />
            </div>
            <input name="status" type="hidden" value={status} />
            <Button
              className="ops-focus-ring h-9 rounded-md bg-[var(--ink-1)] px-3.5 text-[13px] text-white shadow-none hover:bg-black"
              type="submit"
            >
              <Search className="h-4 w-4" />
              {messages.common.search}
            </Button>
          </form>
          {data.canOperate ? <PaymentRegisterDialog /> : null}
        </div>

        <div className="flex gap-1 overflow-x-auto border-b border-[var(--soft-divider)] px-4 py-2">
          {statusTabs.map((tab) => (
            <Link
              className={cn(
                "ops-focus-ring whitespace-nowrap rounded-full px-3 py-1 text-[13px] transition",
                status === tab.key
                  ? "bg-[var(--ink-1)] text-white"
                  : "text-[var(--ink-3)] hover:bg-[var(--secondary)]",
              )}
              href={makeHref(params, { status: tab.key, page: 1 })}
              key={tab.key}
            >
              {tab.label}
            </Link>
          ))}
        </div>

        {data.rows.length === 0 ? (
          <p className="px-4 py-10 text-center text-sm text-[var(--ink-4)]">{copy.empty}</p>
        ) : (
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">
                    {copy.columns.paymentNo}
                  </TableHead>
                  <TableHead className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">
                    {copy.columns.receivedAt}
                  </TableHead>
                  <TableHead className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">
                    {copy.columns.payerName}
                  </TableHead>
                  <TableHead className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">
                    {copy.columns.method}
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">
                    {copy.columns.amount}
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">
                    {copy.columns.allocated}
                  </TableHead>
                  <TableHead className="text-right text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">
                    {copy.columns.unallocated}
                  </TableHead>
                  <TableHead className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">
                    {copy.columns.status}
                  </TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data.rows.map((row) => (
                  <TableRow className={cn(row.voidedAt && "opacity-60")} key={row.id}>
                    <TableCell>
                      <Link
                        className="ops-focus-ring font-medium text-[var(--accent-strong)] underline-offset-2 hover:underline"
                        href={`/payments/${row.paymentNo}`}
                      >
                        {row.paymentNo}
                      </Link>
                    </TableCell>
                    <TableCell className="text-[var(--ink-3)]">
                      {row.receivedAt ? new Date(row.receivedAt).toLocaleDateString(intl) : messages.common.none}
                    </TableCell>
                    <TableCell className="max-w-[220px] truncate text-[var(--ink-2)]">{row.payerName}</TableCell>
                    <TableCell className="text-[var(--ink-3)]">{methodLabel(row)}</TableCell>
                    <TableCell className="text-right tabular-nums text-[var(--ink-2)]">
                      {formatMoney(row.amount, row.currency)}
                    </TableCell>
                    <TableCell className="text-right tabular-nums text-[var(--ink-3)]">
                      {formatMoney(row.allocated, row.currency)}
                    </TableCell>
                    <TableCell
                      className={cn(
                        "text-right font-semibold tabular-nums",
                        row.unallocated > 0 && !row.voidedAt ? "text-amber-600" : "text-[var(--ink-4)]",
                        row.voidedAt && "line-through",
                      )}
                    >
                      {formatMoney(row.unallocated, row.currency)}
                    </TableCell>
                    <TableCell>
                      <Badge className={cn("border", statusBadgeClass(row.allocationStatus))} variant="outline">
                        {statusLabel(row)}
                      </Badge>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {totalPages > 1 ? (
          <div className="flex items-center justify-between border-t border-[var(--soft-divider)] px-4 py-3 text-sm text-[var(--ink-3)]">
            <span>
              {messages.common.page} {data.page} {messages.common.of} {totalPages}
            </span>
            <div className="flex gap-2">
              {data.page > 1 ? (
                <Link className="ops-focus-ring rounded px-2 py-1 hover:bg-[var(--secondary)]" href={makeHref(params, { page: data.page - 1 })}>
                  {messages.common.previous}
                </Link>
              ) : null}
              {data.page < totalPages ? (
                <Link className="ops-focus-ring rounded px-2 py-1 hover:bg-[var(--secondary)]" href={makeHref(params, { page: data.page + 1 })}>
                  {messages.common.next}
                </Link>
              ) : null}
            </div>
          </div>
        ) : null}
      </section>
    </WorkspaceShell>
  )
}
