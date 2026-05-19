import Link from "next/link"
import { redirect } from "next/navigation"
import {
  AlertTriangle,
  CheckCircle2,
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
import { cn } from "@/lib/utils"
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
  if (order.reviewStatus === "blocked") return "bg-rose-50 text-rose-700 border-rose-100"
  if (order.reviewStatus === "reviewed") return "bg-emerald-50 text-emerald-700 border-emerald-100"
  if (order.reviewStatus === "in_review") return "bg-indigo-50 text-indigo-700 border-indigo-100"
  if (order.reviewStatus === "new") return "bg-zinc-100 text-zinc-600 border-zinc-200"
  return "bg-zinc-100 text-zinc-500 border-zinc-200"
}

const reviewStatusLabel: Record<string, string> = {
  new: "対応待ち",
  in_review: "レビュー中",
  reviewed: "完了",
  blocked: "差戻し",
}

function hasAlerts(order: OrderListRow) {
  return !order.hasHeroImage || order.rejectedAssets > 0 || order.needsUpdateAssets > 0
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const user = await getCurrentUser()

  if (!user) {
    redirect("/auth")
  }

  const params = await searchParams
  const query = getParam(params, "q") ?? ""
  const lifecycleStatus = getParam(params, "status") ?? "all"
  const reviewStatus = getParam(params, "reviewStatus") ?? "all"
  const assetStatus = getParam(params, "assetStatus") ?? "all"
  const page = Number(getParam(params, "page") ?? 1)

  const result = await getOrderListDataResult({
    query,
    status: lifecycleStatus,
    reviewStatus: reviewStatus as "all" | "new" | "in_review" | "reviewed" | "blocked",
    assetStatus: assetStatus as "all" | "missing" | "partial" | "ready",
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
      label: "対応待ち",
      value: data.kpis.pendingReview,
      icon: Clock3,
      iconClass: "text-amber-400",
      href: makeHref(params, { reviewStatus: "new", page: 1 }),
      active: reviewStatus === "new",
    },
    {
      label: "レビュー中",
      value: data.kpis.inReview,
      icon: ListChecks,
      iconClass: "text-indigo-400",
      href: makeHref(params, { reviewStatus: "in_review", page: 1 }),
      active: reviewStatus === "in_review",
    },
    {
      label: "差戻し",
      value: data.kpis.blocked,
      icon: AlertTriangle,
      iconClass: "text-rose-400",
      href: makeHref(params, { reviewStatus: "blocked", page: 1 }),
      active: reviewStatus === "blocked",
    },
    {
      label: "警告あり",
      value: data.kpis.withAlerts,
      icon: AlertTriangle,
      iconClass: "text-orange-400",
      href: makeHref(params, { page: 1 }),
      active: false,
    },
    {
      label: "今月完了",
      value: data.kpis.completedThisMonth,
      icon: CheckCircle2,
      iconClass: "text-emerald-400",
      href: makeHref(params, { reviewStatus: "reviewed", page: 1 }),
      active: reviewStatus === "reviewed",
    },
    {
      label: "全注文",
      value: data.kpis.total,
      icon: ListChecks,
      iconClass: "text-zinc-400",
      href: makeHref(params, { reviewStatus: "all", assetStatus: "all", page: 1 }),
      active: reviewStatus === "all" && assetStatus === "all",
    },
  ]

  const statusTabs = [
    { key: "all", label: `すべて`, count: data.kpis.total },
    { key: "new", label: "対応待ち", count: data.kpis.pendingReview },
    { key: "in_review", label: "レビュー中", count: data.kpis.inReview },
    { key: "blocked", label: "差戻し", count: data.kpis.blocked },
    { key: "reviewed", label: "完了", count: data.kpis.completedThisMonth },
  ]

  return (
    <WorkspaceShell
      active="orders"
      description="すべての注文を一覧し、優先度の高い作業画面へすぐ移動します。"
      title="注文一覧"
      userEmail={user.email ?? null}
    >
      {/* KPI Cards */}
      <section className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        {kpiCards.map(({ label, value, icon: Icon, iconClass, href, active }) => (
          <Link
            key={label}
            className={cn(
              "ops-panel ops-focus-ring block p-4 transition hover:shadow-md",
              active && "ring-2 ring-indigo-500",
            )}
            href={href}
          >
            <div className="flex items-center justify-between gap-3">
              <p className="ops-kicker">{label}</p>
              <Icon className={cn("h-4 w-4", iconClass)} />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950">{value}</p>
          </Link>
        ))}
      </section>

      {/* Table Panel */}
      <section className="ops-panel overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
          <form action="/orders" className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-64 flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input
                className="ops-input ops-focus-ring h-9 rounded-lg pl-9 text-sm"
                defaultValue={query}
                name="q"
                placeholder="注文番号・タイトル・ブランドで検索..."
              />
            </div>
            <select
              className="ops-input ops-focus-ring h-9 rounded-lg px-3 text-sm"
              defaultValue={lifecycleStatus}
              name="status"
            >
              <option value="all">注文状態: すべて</option>
              <option value="active">Active</option>
              <option value="pending">Pending</option>
              <option value="completed">Completed</option>
            </select>
            <input name="reviewStatus" type="hidden" value={reviewStatus} />
            <input name="assetStatus" type="hidden" value={assetStatus} />
            <Button
              className="ops-focus-ring h-9 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
              type="submit"
            >
              <Search className="h-4 w-4" />
              検索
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

        {/* Status tabs */}
        <div className="flex flex-wrap items-center gap-1 border-b border-zinc-100 px-4 py-2">
          {statusTabs.map(({ key, label, count }) => (
            <Link
              key={key}
              className={cn(
                "ops-focus-ring inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition",
                reviewStatus === key
                  ? "bg-indigo-600 text-white"
                  : "bg-zinc-50 text-zinc-600 hover:bg-zinc-100",
              )}
              href={makeHref(params, { reviewStatus: key, page: 1 })}
            >
              {label}
              <span
                className={cn(
                  "rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                  reviewStatus === key ? "bg-white/20 text-white" : "bg-zinc-200 text-zinc-500",
                )}
              >
                {count}
              </span>
            </Link>
          ))}
          <div className="mx-2 h-4 w-px bg-zinc-200" />
          {(["all", "missing", "partial", "ready"] as const).map((status) => (
            <Link
              key={status}
              className={cn(
                "ops-focus-ring inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition",
                assetStatus === status
                  ? "bg-zinc-800 text-white"
                  : "bg-zinc-50 text-zinc-500 hover:bg-zinc-100",
              )}
              href={makeHref(params, { assetStatus: status, page: 1 })}
            >
              <span className="text-zinc-400">素材:</span>
              {status === "all" ? "すべて" : status === "missing" ? "未登録" : status === "partial" ? "一部" : "完備"}
            </Link>
          ))}
        </div>

        {/* Table */}
        <Table>
          <TableHeader>
            <TableRow className="bg-zinc-50/80">
              <TableHead className="w-8 px-4" />
              <TableHead className="px-2">注文番号</TableHead>
              <TableHead>タイトル</TableHead>
              <TableHead>ステータス</TableHead>
              <TableHead>画像</TableHead>
              <TableHead>レビュー</TableHead>
              <TableHead>関連</TableHead>
              <TableHead>更新日時</TableHead>
              <TableHead>担当者</TableHead>
              <TableHead className="pr-4 text-right">アクション</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.orders.map((order) => (
              <TableRow key={order.id} className="group">
                {/* Alert indicator */}
                <TableCell className="w-8 px-4">
                  {hasAlerts(order) ? (
                    <AlertTriangle className="h-3.5 w-3.5 text-amber-400" />
                  ) : null}
                </TableCell>

                {/* Order No */}
                <TableCell className="px-2">
                  <Link
                    className="ops-focus-ring inline-block rounded-md p-1 hover:bg-zinc-50"
                    href={`/orders/${order.orderNo}`}
                  >
                    <span className="block font-mono text-xs font-semibold text-indigo-700">
                      {order.orderNo}
                    </span>
                    {order.createdDate ? (
                      <span className="mt-0.5 block text-[11px] text-zinc-400">{order.createdDate}</span>
                    ) : null}
                  </Link>
                </TableCell>

                {/* Title */}
                <TableCell>
                  <div className="max-w-xs">
                    <span className="block truncate text-sm font-medium text-zinc-900">{order.title}</span>
                    <div className="mt-1 flex flex-wrap gap-1">
                      {order.brand ? (
                        <span className="inline-block rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500">
                          {order.brand}
                        </span>
                      ) : null}
                      {order.category ? (
                        <span className="inline-block rounded bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-500">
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
                      "rounded-full border px-2.5 py-1 text-[11px] font-medium capitalize",
                      statusBadgeClass(order),
                    )}
                  >
                    {reviewStatusLabel[order.reviewStatus ?? "new"] ?? order.reviewStatus}
                  </Badge>
                </TableCell>

                {/* Assets */}
                <TableCell>
                  <div className="flex items-center gap-2 text-sm">
                    <span className="font-medium text-zinc-700">{order.totalAssets}</span>
                    <span className="text-xs text-zinc-400">承認 {order.approvedAssets}</span>
                    {!order.hasHeroImage && order.totalAssets > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-amber-600">
                        <AlertTriangle className="h-3 w-3" />
                        メイン未
                      </span>
                    ) : null}
                    {order.rejectedAssets > 0 ? (
                      <span className="inline-flex items-center gap-0.5 text-[10px] text-rose-600">
                        <AlertTriangle className="h-3 w-3" />
                        却下 {order.rejectedAssets}
                      </span>
                    ) : null}
                  </div>
                </TableCell>

                {/* Review */}
                <TableCell>
                  <div className="flex items-center gap-2 text-xs">
                    {order.pendingAssets > 0 ? (
                      <span className="rounded bg-zinc-100 px-1.5 py-0.5 text-zinc-500">
                        待ち {order.pendingAssets}
                      </span>
                    ) : null}
                    {order.needsUpdateAssets > 0 ? (
                      <span className="rounded bg-amber-50 px-1.5 py-0.5 text-amber-700">
                        差戻 {order.needsUpdateAssets}
                      </span>
                    ) : null}
                    {order.pendingAssets === 0 && order.needsUpdateAssets === 0 ? (
                      <span className="text-zinc-300">—</span>
                    ) : null}
                  </div>
                </TableCell>

                {/* Relations */}
                <TableCell className="text-xs text-zinc-500">
                  <span>{order.totalLinks} リンク</span>
                  {order.pendingCandidates > 0 ? (
                    <span className="ml-1.5 rounded bg-indigo-50 px-1.5 py-0.5 text-indigo-600">
                      候補 {order.pendingCandidates}
                    </span>
                  ) : null}
                </TableCell>

                {/* Updated */}
                <TableCell className="text-xs text-zinc-400">{order.updatedDate}</TableCell>

                {/* Assignee */}
                <TableCell>
                  {order.assignee ? (
                    <div
                      className="inline-flex h-7 w-7 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-semibold text-indigo-700"
                      title={`${order.assignee.displayName} · ${order.assignee.role}`}
                    >
                      {order.assignee.displayName.slice(0, 1).toUpperCase() || <User className="h-3.5 w-3.5" />}
                    </div>
                  ) : (
                    <span className="text-xs text-zinc-300">—</span>
                  )}
                </TableCell>

                {/* Actions */}
                <TableCell className="pr-4 text-right">
                  <div className="inline-flex gap-1">
                    <Link
                      className="ops-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-700"
                      href={`/orders/${order.orderNo}`}
                      title="ワークベンチ"
                    >
                      <Layers className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      className="ops-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-700"
                      href={`/orders/${order.orderNo}/studio`}
                      title="アセットスタジオ"
                    >
                      <ImageIcon className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      className="ops-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-700"
                      href={`/orders/${order.orderNo}/review`}
                      title="レビューキュー"
                    >
                      <ClipboardCheck className="h-3.5 w-3.5" />
                    </Link>
                    <Link
                      className="ops-focus-ring inline-flex h-8 w-8 items-center justify-center rounded-lg border border-zinc-200 bg-white text-zinc-500 transition hover:bg-zinc-50 hover:text-zinc-700"
                      href={`/orders/${order.orderNo}/relations`}
                      title="関連マップ"
                    >
                      <GitBranch className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </TableCell>
              </TableRow>
            ))}

            {data.orders.length === 0 ? (
              <TableRow>
                <TableCell className="px-4 py-12 text-center text-sm text-zinc-400" colSpan={10}>
                  現在のフィルターに一致する注文はありません。
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>

        {/* Pagination */}
        <div className="flex items-center justify-between border-t border-zinc-100 px-4 py-3 text-xs text-zinc-500">
          <span>
            {data.page} / {totalPages} ページ · {data.total} 件
          </span>
          <div className="flex gap-2">
            <Button
              asChild={data.page > 1}
              className="ops-focus-ring h-8 rounded-lg border-zinc-200 bg-white px-3 text-zinc-600 shadow-none hover:bg-zinc-50 disabled:opacity-40"
              disabled={data.page <= 1}
              size="sm"
              variant="outline"
            >
              {data.page > 1 ? (
                <Link href={makeHref(params, { page: Math.max(1, data.page - 1) })}>前へ</Link>
              ) : (
                <span>前へ</span>
              )}
            </Button>
            <Button
              asChild={data.page < totalPages}
              className="ops-focus-ring h-8 rounded-lg border-zinc-200 bg-white px-3 text-zinc-600 shadow-none hover:bg-zinc-50 disabled:opacity-40"
              disabled={data.page >= totalPages}
              size="sm"
              variant="outline"
            >
              {data.page < totalPages ? (
                <Link href={makeHref(params, { page: Math.min(totalPages, data.page + 1) })}>次へ</Link>
              ) : (
                <span>次へ</span>
              )}
            </Button>
          </div>
        </div>
      </section>
    </WorkspaceShell>
  )
}
