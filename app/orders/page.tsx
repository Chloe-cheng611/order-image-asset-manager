import Link from "next/link"
import { redirect } from "next/navigation"
import { AlertTriangle, CheckCircle2, Clock3, ImageIcon, ListChecks, Plus, Search } from "lucide-react"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { getCurrentUser } from "@/lib/auth"
import { getOrderListData } from "@/lib/actions"
import { cn } from "@/lib/utils"
import type { OrderListRow } from "@/lib/types"

interface OrdersPageProps {
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function getParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key]
  return Array.isArray(value) ? value[0] : value
}

function makeHref(params: Record<string, string | string[] | undefined>, next: Record<string, string | number | undefined>) {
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

function statusClasses(order: OrderListRow) {
  if (order.reviewStatus === "blocked" || order.rejectedAssets > 0 || order.needsUpdateAssets > 0) {
    return "bg-rose-50 text-rose-700"
  }

  if (order.reviewStatus === "reviewed") {
    return "bg-emerald-50 text-emerald-700"
  }

  if (order.reviewStatus === "in_review") {
    return "bg-indigo-50 text-indigo-700"
  }

  return "bg-zinc-100 text-zinc-600"
}

export default async function OrdersPage({ searchParams }: OrdersPageProps) {
  const user = await getCurrentUser()

  if (!user) {
    redirect("/auth")
  }

  const params = await searchParams
  const query = getParam(params, "q") ?? ""
  const reviewStatus = getParam(params, "reviewStatus") ?? "all"
  const assetStatus = getParam(params, "assetStatus") ?? "all"
  const page = Number(getParam(params, "page") ?? 1)
  const data = await getOrderListData({
    query,
    reviewStatus: reviewStatus as "all" | "new" | "in_review" | "reviewed" | "blocked",
    assetStatus: assetStatus as "all" | "missing" | "partial" | "ready",
    page,
    pageSize: 20,
  })
  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize))

  return (
    <WorkspaceShell
      active="orders"
      description="すべての注文を一覧し、優先度の高い作業画面へすぐ移動します。"
      title="Order List"
      userEmail={user.email ?? null}
    >
      <section className="grid gap-3 md:grid-cols-3 xl:grid-cols-6">
        {[
          { label: "Pending review", value: data.kpis.pendingReview, icon: Clock3 },
          { label: "In review", value: data.kpis.inReview, icon: ListChecks },
          { label: "Blocked", value: data.kpis.blocked, icon: AlertTriangle },
          { label: "With alerts", value: data.kpis.withAlerts, icon: AlertTriangle },
          { label: "Completed", value: data.kpis.completedThisMonth, icon: CheckCircle2 },
          { label: "All orders", value: data.kpis.total, icon: ListChecks },
        ].map(({ label, value, icon: Icon }) => (
          <div key={label} className="ops-panel p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="ops-kicker">{label}</p>
              <Icon className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-3 text-3xl font-semibold tracking-tight text-zinc-950">{value}</p>
          </div>
        ))}
      </section>

      <section className="ops-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
          <form action="/orders" className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-64 flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input
                className="ops-input ops-focus-ring h-9 rounded-lg pl-9 text-sm"
                defaultValue={query}
                name="q"
                placeholder="Search order number, title, brand..."
              />
            </div>
            <input name="reviewStatus" type="hidden" value={reviewStatus} />
            <input name="assetStatus" type="hidden" value={assetStatus} />
            <Button className="ops-focus-ring h-9 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700" type="submit">
              <Search className="h-4 w-4" />
              Search
            </Button>
          </form>
          <Button className="ops-focus-ring h-9 rounded-lg border-zinc-200 bg-white text-zinc-600 shadow-none hover:bg-zinc-50" variant="outline">
            <Plus className="h-4 w-4" />
            New order
          </Button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-zinc-100 px-4 py-3">
          {(["all", "new", "in_review", "reviewed", "blocked"] as const).map((status) => (
            <Link
              key={status}
              className={cn(
                "ops-focus-ring rounded-full px-3 py-1.5 text-xs font-medium transition",
                reviewStatus === status ? "bg-indigo-600 text-white" : "bg-zinc-50 text-zinc-600 hover:bg-zinc-100",
              )}
              href={makeHref(params, { reviewStatus: status, page: 1 })}
            >
              {status.replace("_", " ")}
            </Link>
          ))}
          {(["all", "missing", "partial", "ready"] as const).map((status) => (
            <Link
              key={status}
              className={cn(
                "ops-focus-ring rounded-full px-3 py-1.5 text-xs font-medium transition",
                assetStatus === status ? "bg-zinc-900 text-white" : "bg-zinc-50 text-zinc-600 hover:bg-zinc-100",
              )}
              href={makeHref(params, { assetStatus: status, page: 1 })}
            >
              assets: {status}
            </Link>
          ))}
        </div>

        <Table>
          <TableHeader>
            <TableRow className="bg-zinc-50/80">
              <TableHead className="px-4">Order</TableHead>
              <TableHead>Status</TableHead>
              <TableHead>Assets</TableHead>
              <TableHead>Relations</TableHead>
              <TableHead>Latest</TableHead>
              <TableHead className="pr-4 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.orders.map((order) => (
              <TableRow key={order.id}>
                <TableCell className="px-4">
                  <Link className="ops-focus-ring inline-block rounded-md p-1 hover:bg-zinc-50" href={`/orders/${order.orderNo}`}>
                    <span className="block font-mono text-xs font-semibold text-indigo-700">{order.orderNo}</span>
                    <span className="mt-1 block max-w-md truncate text-sm font-semibold text-zinc-900">{order.title}</span>
                  </Link>
                </TableCell>
                <TableCell>
                  <Badge className={cn("rounded-full border-0 px-2.5 py-1 text-[11px] capitalize", statusClasses(order))}>
                    {(order.reviewStatus ?? "new").replace("_", " ")}
                  </Badge>
                </TableCell>
                <TableCell>
                  <div className="flex items-center gap-2 text-sm text-zinc-600">
                    <ImageIcon className="h-4 w-4 text-zinc-400" />
                    <span>{order.totalAssets}</span>
                    <span className="text-xs text-zinc-400">approved {order.approvedAssets}</span>
                  </div>
                </TableCell>
                <TableCell className="text-sm text-zinc-600">
                  {order.totalLinks} links · {order.pendingCandidates} candidates
                </TableCell>
                <TableCell className="text-sm text-zinc-500">{order.updatedDate}</TableCell>
                <TableCell className="pr-4 text-right">
                  <div className="inline-flex gap-1">
                    <Button asChild className="ops-focus-ring h-8 rounded-lg border-zinc-200 bg-white px-2 text-zinc-600 shadow-none hover:bg-zinc-50" size="sm" variant="outline">
                      <Link href={`/orders/${order.orderNo}/studio`}>Studio</Link>
                    </Button>
                    <Button asChild className="ops-focus-ring h-8 rounded-lg border-zinc-200 bg-white px-2 text-zinc-600 shadow-none hover:bg-zinc-50" size="sm" variant="outline">
                      <Link href={`/orders/${order.orderNo}/review`}>Review</Link>
                    </Button>
                  </div>
                </TableCell>
              </TableRow>
            ))}
            {data.orders.length === 0 ? (
              <TableRow>
                <TableCell className="px-4 py-12 text-center text-sm text-zinc-400" colSpan={6}>
                  No orders matched the current filters.
                </TableCell>
              </TableRow>
            ) : null}
          </TableBody>
        </Table>

        <div className="flex items-center justify-between border-t border-zinc-100 px-4 py-3 text-sm text-zinc-500">
          <span>
            Page {data.page} / {totalPages} · {data.total} orders
          </span>
          <div className="flex gap-2">
            <Button asChild className="ops-focus-ring h-8 rounded-lg border-zinc-200 bg-white px-3 text-zinc-600 shadow-none hover:bg-zinc-50" disabled={data.page <= 1} size="sm" variant="outline">
              <Link href={makeHref(params, { page: Math.max(1, data.page - 1) })}>Previous</Link>
            </Button>
            <Button asChild className="ops-focus-ring h-8 rounded-lg border-zinc-200 bg-white px-3 text-zinc-600 shadow-none hover:bg-zinc-50" disabled={data.page >= totalPages} size="sm" variant="outline">
              <Link href={makeHref(params, { page: Math.min(totalPages, data.page + 1) })}>Next</Link>
            </Button>
          </div>
        </div>
      </section>
    </WorkspaceShell>
  )
}
