import Link from "next/link"
import { redirect } from "next/navigation"
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  ChevronsUpDown,
  ClipboardCheck,
  Clock3,
  GitBranch,
  ImageIcon,
  Layers,
  ListChecks,
  Search,
  User,
} from "lucide-react"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { OrderListToolbarActions } from "@/components/workspace/order-list-toolbar-actions"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getCurrentUser } from "@/lib/auth"
import { getOrderListDataResult } from "@/lib/actions"
import { getMessages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"
import { cn, formatMoney } from "@/lib/utils"
import type { OrderListRow } from "@/lib/types"

interface OrdersPageProps {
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
  return suffix ? `/orders?${suffix}` : "/orders"
}

function statusBadgeClass(order: OrderListRow) {
  if (order.reviewStatus === "blocked") return "border-rose-200/70 bg-rose-50 text-rose-700"
  if (order.reviewStatus === "reviewed") return "border-emerald-200/70 bg-emerald-50 text-emerald-700"
  if (order.reviewStatus === "in_review") return "border-[rgba(79,70,229,0.18)] bg-[rgba(79,70,229,0.06)] text-[var(--accent-strong)]"
  if (order.reviewStatus === "new") return "border-[var(--hairline-strong)] bg-[var(--secondary)] text-[var(--ink-3)]"
  return "border-[var(--hairline-strong)] bg-[var(--secondary)] text-[var(--ink-4)]"
}

function statusDotClass(order: OrderListRow) {
  if (order.reviewStatus === "blocked") return "bg-rose-500"
  if (order.reviewStatus === "reviewed") return "bg-emerald-500"
  if (order.reviewStatus === "in_review") return "bg-[var(--accent)]"
  return "bg-[var(--ink-5)]"
}

function hasAlerts(order: OrderListRow) {
  return !order.hasHeroImage || order.rejectedAssets > 0 || order.needsUpdateAssets > 0
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const user = await getCurrentUser()
  const locale = await getRequestLocale()
  const messages = getMessages(locale)
  const ordersList = messages.workspace.ordersList

  if (!user) {
    redirect("/auth")
  }

  const params = await searchParams
  const query = getParam(params, "q") ?? ""
  const lifecycleStatus = getParam(params, "status") ?? "all"
  const reviewStatus = getParam(params, "reviewStatus") ?? "all"
  const assetStatus = getParam(params, "assetStatus") ?? "all"
  const sort = getParam(params, "sort") ?? ""
  const [sortKey, sortDir] = sort.split(".")
  const page = Number(getParam(params, "page") ?? 1)

  const result = await getOrderListDataResult({
    query,
    status: lifecycleStatus,
    reviewStatus: reviewStatus as "all" | "new" | "in_review" | "reviewed" | "blocked",
    assetStatus: assetStatus as "all" | "missing" | "partial" | "ready",
    sort,
    page,
    pageSize: 20,
  })
  const data = result.data

  if (!data) {
    throw new Error(result.error)
  }

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize))

  const kpiCards = [
    {
      label: ordersList.kpi.pendingReview,
      value: data.kpis.pendingReview,
      icon: Clock3,
      iconClass: "text-amber-500",
      href: makeHref(params, { reviewStatus: "new", page: 1 }),
      active: reviewStatus === "new",
    },
    {
      label: ordersList.kpi.inReview,
      value: data.kpis.inReview,
      icon: ListChecks,
      iconClass: "text-[var(--accent)]",
      href: makeHref(params, { reviewStatus: "in_review", page: 1 }),
      active: reviewStatus === "in_review",
    },
    {
      label: ordersList.kpi.blocked,
      value: data.kpis.blocked,
      icon: AlertTriangle,
      iconClass: "text-rose-500",
      href: makeHref(params, { reviewStatus: "blocked", page: 1 }),
      active: reviewStatus === "blocked",
    },
    {
      label: ordersList.kpi.withAlerts,
      value: data.kpis.withAlerts,
      icon: AlertTriangle,
      iconClass: "text-orange-500",
      href: makeHref(params, { page: 1 }),
      active: false,
    },
    {
      label: ordersList.kpi.completedThisMonth,
      value: data.kpis.completedThisMonth,
      icon: CheckCircle2,
      iconClass: "text-emerald-500",
      href: makeHref(params, { reviewStatus: "reviewed", page: 1 }),
      active: reviewStatus === "reviewed",
    },
    {
      label: ordersList.kpi.total,
      value: data.kpis.total,
      icon: ListChecks,
      iconClass: "text-[var(--ink-4)]",
      href: makeHref(params, { reviewStatus: "all", assetStatus: "all", page: 1 }),
      active: reviewStatus === "all" && assetStatus === "all",
    },
  ]

  const statusTabs: Array<{ key: "all" | "new" | "in_review" | "blocked" | "reviewed"; label: string; count: number }> = [
    { key: "all", label: ordersList.reviewStatusTabs.all, count: data.kpis.total },
    { key: "new", label: ordersList.reviewStatusTabs.new, count: data.kpis.pendingReview },
    { key: "in_review", label: ordersList.reviewStatusTabs.in_review, count: data.kpis.inReview },
    { key: "blocked", label: ordersList.reviewStatusTabs.blocked, count: data.kpis.blocked },
    { key: "reviewed", label: ordersList.reviewStatusTabs.reviewed, count: data.kpis.completedThisMonth },
  ]

  const assetStatusLabel = (status: "all" | "missing" | "partial" | "ready") => {
    switch (status) {
      case "all":
        return ordersList.assetStatusFilter.all
      case "missing":
        return ordersList.assetStatusFilter.missing
      case "partial":
        return ordersList.assetStatusFilter.partial
      case "ready":
        return ordersList.assetStatusFilter.ready
    }
  }

  const sortHead = (columnKey: string, label: string, extraClass?: string) => {
    const isActive = sortKey === columnKey
    const nextDir = isActive && sortDir === "asc" ? "desc" : "asc"
    return (
      <TableHead
        aria-sort={isActive ? (sortDir === "asc" ? "ascending" : "descending") : "none"}
        className={cn("text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]", extraClass)}
      >
        <Link
          className="ops-focus-ring -mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 transition hover:text-[var(--ink-1)]"
          href={makeHref(params, { sort: `${columnKey}.${nextDir}`, page: 1 })}
        >
          {label}
          {isActive ? (
            sortDir === "asc" ? (
              <ArrowUp className="h-3 w-3 text-[var(--ink-2)]" />
            ) : (
              <ArrowDown className="h-3 w-3 text-[var(--ink-2)]" />
            )
          ) : (
            <ChevronsUpDown aria-hidden="true" className="h-3 w-3 opacity-40" />
          )}
        </Link>
      </TableHead>
    )
  }

  return (
    <WorkspaceShell
      active="orders"
      description={ordersList.description}
      title={ordersList.title}
      userEmail={user.email ?? null}
    >
      {/* KPI Cards */}
      <section className="grid grid-cols-2 gap-2.5 sm:gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map(({ label, value, icon: Icon, iconClass, href, active }) => (
          <Link
            key={label}
            className={cn(
              "ops-panel ops-focus-ring ops-card-lift block px-4 py-3.5",
              active && "border-[rgba(79,70,229,0.35)] shadow-[0_0_0_3px_rgba(79,70,229,0.08)]",
            )}
            href={href}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="ops-kicker">{label}</p>
              <Icon className={cn("h-3.5 w-3.5", iconClass)} strokeWidth={2} />
            </div>
            <p className="mt-2.5 text-[1.65rem] font-semibold leading-none tracking-tight text-[var(--ink-1)]">{value}</p>
          </Link>
        ))}
      </section>

      {/* Table Panel */}
      <section className="ops-panel overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--soft-divider)] px-4 py-3">
          <form action="/orders" className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="relative w-full min-w-0 flex-1 sm:w-auto sm:min-w-64 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[var(--ink-4)]" />
              <Input
                className="ops-input ops-focus-ring h-9 rounded-md pl-9 text-sm placeholder:text-[var(--ink-4)]"
                defaultValue={query}
                name="q"
                placeholder={ordersList.searchPlaceholder}
              />
            </div>
            <select
              className="ops-input ops-focus-ring h-9 rounded-md border px-3 text-sm text-[var(--ink-2)]"
              defaultValue={lifecycleStatus}
              name="status"
            >
              <option value="all">{ordersList.orderStatusSelect.all}</option>
              <option value="active">{ordersList.orderStatusSelect.active}</option>
              <option value="pending">{ordersList.orderStatusSelect.pending}</option>
              <option value="completed">{ordersList.orderStatusSelect.completed}</option>
            </select>
            <input name="reviewStatus" type="hidden" value={reviewStatus} />
            <input name="assetStatus" type="hidden" value={assetStatus} />
            <Button
              className="ops-focus-ring h-9 rounded-md bg-[var(--ink-1)] px-3.5 text-[13px] text-white shadow-none hover:bg-black"
              type="submit"
            >
              <Search className="h-4 w-4" />
              {ordersList.searchButton}
            </Button>
          </form>
          <OrderListToolbarActions
            currentFilters={{
              q: query,
              status: lifecycleStatus,
              reviewStatus: reviewStatus as "all" | "new" | "in_review" | "reviewed" | "blocked",
              assetStatus: assetStatus as "all" | "missing" | "partial" | "ready",
            }}
            savedViews={data.savedViews}
          />
        </div>

        {/* Status tabs — horizontally scrollable on phones */}
        <div className="flex items-center gap-1 overflow-x-auto border-b border-[var(--soft-divider)] px-4 py-2 [scrollbar-width:none] sm:flex-wrap [&::-webkit-scrollbar]:hidden">
          {statusTabs.map(({ key, label, count }) => (
            <Link
              key={key}
              className={cn(
                "ops-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium transition",
                reviewStatus === key
                  ? "bg-[var(--ink-1)] text-white"
                  : "text-[var(--ink-3)] hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]",
              )}
              href={makeHref(params, { reviewStatus: key, page: 1 })}
            >
              {label}
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                  reviewStatus === key ? "bg-white/15 text-white" : "bg-[var(--secondary)] text-[var(--ink-4)]",
                )}
              >
                {count}
              </span>
            </Link>
          ))}
          <div className="mx-2 h-4 w-px shrink-0 bg-[var(--hairline)]" />
          {(["all", "missing", "partial", "ready"] as const).map((status) => (
            <Link
              key={status}
              className={cn(
                "ops-focus-ring inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full px-3 py-1.5 text-[12px] font-medium transition",
                assetStatus === status
                  ? "bg-[var(--accent-soft)] text-[var(--accent-strong)] shadow-[inset_0_0_0_1px_rgba(79,70,229,0.2)]"
                  : "text-[var(--ink-4)] hover:bg-[var(--secondary)] hover:text-[var(--ink-2)]",
              )}
              href={makeHref(params, { assetStatus: status, page: 1 })}
            >
              <span className="text-[var(--ink-4)]">{ordersList.assetStatusFilter.prefix}</span>
              {assetStatusLabel(status)}
            </Link>
          ))}
        </div>

        {/* Mobile card list (below md) */}
        <div className="md:hidden">
          {data.orders.map((order) => (
            <div key={order.id} className="border-b border-[var(--soft-divider)] px-4 py-3">
              <Link className="ops-focus-ring block rounded-md" href={`/orders/${order.orderNo}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 flex-1">
                    <p className="flex items-center gap-1.5 font-mono text-[12px] font-medium text-[var(--ink-1)]">
                      {hasAlerts(order) ? (
                        <span aria-label="has alerts" className="inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                      ) : null}
                      {order.orderNo}
                      {order.createdDate ? (
                        <span className="font-sans text-[11px] font-normal text-[var(--ink-4)]">{order.createdDate}</span>
                      ) : null}
                    </p>
                    <p className="mt-1 truncate text-[13.5px] font-medium text-[var(--ink-1)]">{order.title}</p>
                  </div>
                  <Badge
                    className={cn(
                      "inline-flex shrink-0 items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize",
                      statusBadgeClass(order),
                    )}
                  >
                    <span aria-hidden="true" className={cn("inline-block h-1.5 w-1.5 rounded-full", statusDotClass(order))} />
                    {ordersList.reviewStatusLabel[(order.reviewStatus ?? "new") as keyof typeof ordersList.reviewStatusLabel] ?? order.reviewStatus}
                  </Badge>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums">
                  <span className="inline-flex items-center gap-1 text-[var(--ink-3)]">
                    <ImageIcon aria-hidden="true" className="h-3.5 w-3.5 text-[var(--ink-4)]" strokeWidth={1.75} />
                    <span className="font-medium">{order.totalAssets}</span>
                    <span className="text-[var(--ink-4)]">{ordersList.cell.approved(order.approvedAssets)}</span>
                  </span>
                  {!order.hasHeroImage && order.totalAssets > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-amber-700">
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />
                      {ordersList.cell.heroMissing}
                    </span>
                  ) : null}
                  {order.rejectedAssets > 0 ? (
                    <span className="inline-flex items-center gap-1 text-[10.5px] text-rose-600">
                      <span className="inline-block h-1.5 w-1.5 rounded-full bg-rose-500" />
                      {ordersList.cell.rejected(order.rejectedAssets)}
                    </span>
                  ) : null}
                  {order.needsUpdateAssets > 0 ? (
                    <span className="rounded border border-amber-200/70 bg-amber-50 px-1.5 py-0.5 text-[10.5px] text-amber-700">
                      {ordersList.cell.needsUpdateTag(order.needsUpdateAssets)}
                    </span>
                  ) : null}
                  {order.pendingCandidates > 0 ? (
                    <span className="rounded border border-[rgba(79,70,229,0.18)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[10.5px] text-[var(--accent-strong)]">
                      {ordersList.cell.candidatesTag(order.pendingCandidates)}
                    </span>
                  ) : null}
                </div>

                <div className="mt-2 flex items-center justify-between gap-2 text-[11px] text-[var(--ink-4)]">
                  <span className="tabular-nums">{order.updatedDate}</span>
                  {order.assignee ? (
                    <span className="inline-flex items-center gap-1.5 text-[var(--ink-4)]">
                      <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--secondary)] text-[9.5px] font-semibold text-[var(--ink-2)]">
                        {order.assignee.displayName.slice(0, 1).toUpperCase()}
                      </span>
                      <span className="max-w-32 truncate">{order.assignee.displayName}</span>
                    </span>
                  ) : null}
                </div>
              </Link>

              {/* Labeled quick actions — 44px touch targets, no hover dependency */}
              <div className="mt-2.5 grid grid-cols-2 gap-1.5">
                <Link
                  className="ops-focus-ring inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[var(--hairline-strong)] bg-white text-[12px] font-medium text-[var(--ink-3)] transition active:bg-[var(--secondary)]"
                  href={`/orders/${order.orderNo}/studio`}
                >
                  <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {ordersList.mobileActions.studio}
                </Link>
                <Link
                  className="ops-focus-ring inline-flex h-10 items-center justify-center gap-1.5 rounded-md border border-[var(--hairline-strong)] bg-white text-[12px] font-medium text-[var(--ink-3)] transition active:bg-[var(--secondary)]"
                  href={`/orders/${order.orderNo}/review`}
                >
                  <ClipboardCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                  {ordersList.mobileActions.review}
                </Link>
              </div>
            </div>
          ))}

          {data.orders.length === 0 ? (
            <p className="px-4 py-12 text-center text-sm text-[var(--ink-4)]">{ordersList.noResultsCell}</p>
          ) : null}
        </div>

        {/* Table (md and up) */}
        <div className="hidden md:block">
        <Table>
          <TableHeader>
            <TableRow className="border-b border-[var(--soft-divider)] bg-[var(--secondary)]/60 hover:bg-[var(--secondary)]/60">
              <TableHead className="w-8 px-4" />
              {sortHead("order_no", ordersList.columns.orderNo, "px-2")}
              {sortHead("title", ordersList.columns.title)}
              {sortHead("review_status", ordersList.columns.status)}
              {sortHead("total_assets", ordersList.columns.assets)}
              <TableHead className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">{ordersList.columns.review}</TableHead>
              <TableHead className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">{ordersList.columns.relations}</TableHead>
              <TableHead className="text-right text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">{ordersList.columns.outstanding}</TableHead>
              {sortHead("updated_at", ordersList.columns.updated)}
              <TableHead className="text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">{ordersList.columns.assignee}</TableHead>
              <TableHead className="pr-4 text-right text-[11px] font-medium uppercase tracking-wider text-[var(--ink-4)]">{ordersList.columns.actions}</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.orders.map((order) => (
              <TableRow key={order.id} className="group relative cursor-pointer border-b border-[var(--soft-divider)] transition-colors hover:bg-[var(--secondary)]/50">
                {/* Alert indicator */}
                <TableCell className="w-8 px-4">
                  {hasAlerts(order) ? (
                    <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500" aria-label="has alerts" />
                  ) : null}
                </TableCell>

                {/* Order No */}
                <TableCell className="px-2">
                  <Link
                    className="ops-focus-ring relative z-10 inline-block rounded-md p-1"
                    href={`/orders/${order.orderNo}`}
                  >
                    <span className="block font-mono text-[12px] font-medium text-[var(--ink-1)] group-hover:text-[var(--accent)]">
                      {order.orderNo}
                    </span>
                    {order.createdDate ? (
                      <span className="mt-0.5 block text-[11px] text-[var(--ink-4)]">{order.createdDate}</span>
                    ) : null}
                  </Link>
                </TableCell>

                {/* Title — primary link, stretched to make the whole row clickable */}
                <TableCell>
                  <div className="max-w-xs">
                    <Link
                      className="ops-focus-ring block truncate rounded-sm text-[13px] font-medium text-[var(--ink-1)] after:absolute after:inset-0 after:content-[''] group-hover:text-[var(--accent)]"
                      href={`/orders/${order.orderNo}`}
                    >
                      {order.title}
                    </Link>
                    <div className="relative z-10 mt-1 flex flex-wrap gap-1">
                      {order.brand ? (
                        <span className="inline-block rounded border border-[var(--hairline)] bg-white px-1.5 py-0.5 text-[10px] text-[var(--ink-4)]">
                          {order.brand}
                        </span>
                      ) : null}
                      {order.category ? (
                        <span className="inline-block rounded border border-[var(--hairline)] bg-white px-1.5 py-0.5 text-[10px] text-[var(--ink-4)]">
                          {order.category}
                        </span>
                      ) : null}
                    </div>
                  </div>
                </TableCell>

                {/* Status */}
                <TableCell>
                  <Badge
                    className={cn(
                      "inline-flex items-center gap-1.5 rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize",
                      statusBadgeClass(order),
                    )}
                  >
                    <span aria-hidden="true" className={cn("inline-block h-1.5 w-1.5 rounded-full", statusDotClass(order))} />
                    {ordersList.reviewStatusLabel[(order.reviewStatus ?? "new") as keyof typeof ordersList.reviewStatusLabel] ?? order.reviewStatus}
                  </Badge>
                </TableCell>

                {/* Assets */}
                <TableCell>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm tabular-nums">
                    <span className="font-medium text-[var(--ink-2)]">{order.totalAssets}</span>
                    <span className="text-xs text-[var(--ink-4)]">{ordersList.cell.approved(order.approvedAssets)}</span>
                    {!order.hasHeroImage && order.totalAssets > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[10.5px] text-amber-700">
                        <span className="inline-block h-1.5 w-1.5 rounded-full bg-amber-500" />
                        {ordersList.cell.heroMissing}
                      </span>
                    ) : null}
                    {order.rejectedAssets > 0 ? (
                      <span className="inline-flex items-center gap-1 text-[10.5px] text-rose-600">
                        <span className="inline-block h-1.5 w-1.5 rounded-full bg-rose-500" />
                        {ordersList.cell.rejected(order.rejectedAssets)}
                      </span>
                    ) : null}
                  </div>
                </TableCell>

                {/* Review */}
                <TableCell>
                  <div className="flex items-center gap-1.5 text-xs tabular-nums">
                    {order.pendingAssets > 0 ? (
                      <span className="rounded border border-[var(--hairline)] bg-white px-1.5 py-0.5 text-[var(--ink-4)]">
                        {ordersList.cell.pendingTag(order.pendingAssets)}
                      </span>
                    ) : null}
                    {order.needsUpdateAssets > 0 ? (
                      <span className="rounded border border-amber-200/70 bg-amber-50 px-1.5 py-0.5 text-amber-700">
                        {ordersList.cell.needsUpdateTag(order.needsUpdateAssets)}
                      </span>
                    ) : null}
                    {order.pendingAssets === 0 && order.needsUpdateAssets === 0 ? (
                      <span className="text-[var(--ink-4)]">—</span>
                    ) : null}
                  </div>
                </TableCell>

                {/* Relations */}
                <TableCell className="text-xs text-[var(--ink-4)] tabular-nums">
                  <span>{ordersList.cell.linksSuffix(order.totalLinks)}</span>
                  {order.pendingCandidates > 0 ? (
                    <span className="ml-1.5 rounded border border-[rgba(79,70,229,0.18)] bg-[var(--accent-soft)] px-1.5 py-0.5 text-[var(--accent-strong)]">
                      {ordersList.cell.candidatesTag(order.pendingCandidates)}
                    </span>
                  ) : null}
                </TableCell>

                {/* Outstanding (payment) */}
                <TableCell className="text-right text-xs tabular-nums">
                  {order.outstanding != null && order.outstanding > 0 ? (
                    <Link
                      className="ops-focus-ring rounded font-medium text-amber-600 underline-offset-2 hover:underline"
                      href={`/orders/${order.orderNo}/payments`}
                    >
                      {formatMoney(order.outstanding)}
                    </Link>
                  ) : (
                    <span className="text-[var(--ink-4)]">—</span>
                  )}
                </TableCell>

                {/* Updated */}
                <TableCell className="text-xs text-[var(--ink-4)] tabular-nums">{order.updatedDate}</TableCell>

                {/* Assignee */}
                <TableCell>
                  {order.assignee ? (
                    <div
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--secondary)] text-[10.5px] font-semibold text-[var(--ink-2)]"
                      title={`${order.assignee.displayName} · ${order.assignee.role}`}
                    >
                      {order.assignee.displayName.slice(0, 1).toUpperCase() || <User className="h-3.5 w-3.5" />}
                    </div>
                  ) : (
                    <span className="text-xs text-[var(--ink-4)]">—</span>
                  )}
                </TableCell>

                {/* Actions */}
                <TableCell className="pr-4 text-right">
                  <div className="relative z-10 inline-flex gap-0.5 opacity-60 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
                    <Link
                      className="ops-focus-ring inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-4)] transition hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
                      href={`/orders/${order.orderNo}`}
                      title={ordersList.actionTitles.workbench}
                    >
                      <Layers className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                    <Link
                      className="ops-focus-ring inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-4)] transition hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
                      href={`/orders/${order.orderNo}/studio`}
                      title={ordersList.actionTitles.studio}
                    >
                      <ImageIcon className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                    <Link
                      className="ops-focus-ring inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-4)] transition hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
                      href={`/orders/${order.orderNo}/review`}
                      title={ordersList.actionTitles.review}
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                    <Link
                      className="ops-focus-ring inline-flex h-7 w-7 items-center justify-center rounded-md text-[var(--ink-4)] transition hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
                      href={`/orders/${order.orderNo}/relations`}
                      title={ordersList.actionTitles.relations}
                    >
                      <GitBranch className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                  </div>
                </TableCell>
              </TableRow>
            ))}

            {data.orders.length === 0 ? (
              <TableRow>
                <TableCell className="px-4 py-12 text-center text-sm text-[var(--ink-4)]" colSpan={11}>
                  {ordersList.noResultsCell}
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>
        </div>

        {/* Pagination */}
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--soft-divider)] px-4 py-3 text-xs text-[var(--ink-4)]">
          <span className="tabular-nums">{ordersList.pagination.info(data.page, totalPages, data.total)}</span>
          <div className="flex gap-1.5">
            <Button
              asChild={data.page > 1}
              className="ops-focus-ring h-8 rounded-md border-[var(--hairline-strong)] bg-white px-3 text-[var(--ink-3)] shadow-none hover:bg-[var(--secondary)] hover:text-[var(--ink-1)] disabled:opacity-40"
              disabled={data.page <= 1}
              size="sm"
              variant="outline"
            >
              {data.page > 1 ? (
                <Link href={makeHref(params, { page: Math.max(1, data.page - 1) })}>{ordersList.pagination.previous}</Link>
              ) : (
                <span>{ordersList.pagination.previous}</span>
              )}
            </Button>
            <Button
              asChild={data.page < totalPages}
              className="ops-focus-ring h-8 rounded-md border-[var(--hairline-strong)] bg-white px-3 text-[var(--ink-3)] shadow-none hover:bg-[var(--secondary)] hover:text-[var(--ink-1)] disabled:opacity-40"
              disabled={data.page >= totalPages}
              size="sm"
              variant="outline"
            >
              {data.page < totalPages ? (
                <Link href={makeHref(params, { page: Math.min(totalPages, data.page + 1) })}>{ordersList.pagination.next}</Link>
              ) : (
                <span>{ordersList.pagination.next}</span>
              )}
            </Button>
          </div>
        </div>
      </section>
    </WorkspaceShell>
  )
}
