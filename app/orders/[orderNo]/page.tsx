import Image from "next/image"
import Link from "next/link"
import { redirect } from "next/navigation"
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  ChevronRight,
  ClipboardCheck,
  GitBranch,
  ImageIcon,
  Info,
  Upload,
} from "lucide-react"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { WorkbenchRealtimeSync } from "@/components/workspace/workbench-realtime"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { getCurrentUser } from "@/lib/auth"
import { getWorkbenchData } from "@/lib/actions"
import { getActivityEventKey } from "@/lib/activity-events"
import { getMessages, type Messages } from "@/lib/i18n/messages"
import { getRequestLocale } from "@/lib/i18n/server"
import { cn } from "@/lib/utils"

function fmtDate(d?: string | null) {
  if (!d) return "—"
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return "—"
  return `${dt.getFullYear()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getDate()).padStart(2, "0")}`
}

function reviewStatusBadge(s: string | null | undefined, workbench: Messages["workspace"]["workbench"]) {
  switch (s) {
    case "in_review":
      return { label: workbench.reviewStatusBadge.in_review, cls: "bg-indigo-50 text-indigo-700" }
    case "reviewed":
      return { label: workbench.reviewStatusBadge.reviewed, cls: "bg-emerald-50 text-emerald-700" }
    case "blocked":
      return { label: workbench.reviewStatusBadge.blocked, cls: "bg-rose-50 text-rose-700" }
    default:
      return { label: workbench.reviewStatusBadge.new, cls: "bg-zinc-100 text-zinc-600" }
  }
}

function priorityBadge(p: string | null | undefined, workbench: Messages["workspace"]["workbench"]) {
  switch (p) {
    case "urgent":
      return { label: workbench.priorityBadge.urgent, cls: "bg-rose-50 text-rose-700" }
    case "high":
      return { label: workbench.priorityBadge.high, cls: "bg-amber-50 text-amber-700" }
    case "low":
      return { label: workbench.priorityBadge.low, cls: "bg-zinc-100 text-zinc-500" }
    default:
      return { label: workbench.priorityBadge.normal, cls: "bg-zinc-100 text-zinc-600" }
  }
}

function progressStep(reviewStatus?: string | null): number {
  switch (reviewStatus) {
    case "in_review":
      return 1
    case "blocked":
      return 3
    case "reviewed":
      return 4
    default:
      return 0
  }
}

interface Props {
  params: Promise<{ orderNo: string }>
}

export default async function OrderWorkbenchPage({ params }: Props) {
  const user = await getCurrentUser()
  const locale = await getRequestLocale()
  const messages = getMessages(locale)
  const workbench = messages.workspace.workbench
  const activityLabels = messages.workspace.activity.eventLabels

  if (!user) redirect("/auth")

  const { orderNo } = await params
  if (orderNo === "__empty") redirect("/orders")

  const data = await getWorkbenchData(orderNo)
  if (!data) redirect("/orders")

  const { currentOrder: order, assignee, assetSummary, reviewSummary, relationSummary, recentActivity, previewAssets } = data

  const reviewPercent = reviewSummary.total
    ? Math.round((reviewSummary.done / reviewSummary.total) * 100)
    : 0
  const currentStep = progressStep(order.reviewStatus)
  const statusBadge = reviewStatusBadge(order.reviewStatus, workbench)
  const prioBadge = priorityBadge(order.priority, workbench)
  const progressStepLabels = workbench.progressSteps

  const alerts: Array<{ type: "warning" | "info"; message: string }> = []
  if (!assetSummary.heroCount) alerts.push({ type: "warning", message: workbench.alertPanel.missingHero })
  if (assetSummary.rejected > 0)
    alerts.push({ type: "warning", message: workbench.alertPanel.rejectedAssets(assetSummary.rejected) })
  if (relationSummary.candidates > 0)
    alerts.push({ type: "info", message: workbench.alertPanel.pendingCandidates(relationSummary.candidates) })

  const tabs = [
    { label: workbench.tabs.overview, href: `/orders/${order.orderNo}`, active: true },
    { label: workbench.tabs.assets, href: `/orders/${order.orderNo}/studio`, active: false },
    { label: workbench.tabs.review, href: `/orders/${order.orderNo}/review`, active: false },
    { label: workbench.tabs.relations, href: `/orders/${order.orderNo}/relations`, active: false },
    { label: workbench.tabs.activity, href: `/orders/${order.orderNo}/activity`, active: false },
  ]

  const quickActions = [
    { label: workbench.quickActions.openStudio, href: `/orders/${order.orderNo}/studio`, Icon: ImageIcon },
    { label: workbench.quickActions.openReview, href: `/orders/${order.orderNo}/review`, Icon: ClipboardCheck },
    { label: workbench.quickActions.openRelations, href: `/orders/${order.orderNo}/relations`, Icon: GitBranch },
    { label: workbench.quickActions.openActivity, href: `/orders/${order.orderNo}/activity`, Icon: Activity },
  ]

  return (
    <WorkspaceShell
      active="workbench"
      currentOrderNo={order.orderNo}
      description={workbench.description}
      title={order.title}
      userEmail={user.email ?? null}
    >
      <WorkbenchRealtimeSync orderId={order.id} />
      {/* Header actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span className={cn("inline-flex items-center rounded-full px-3 py-1 text-xs font-semibold", statusBadge.cls)}>
          {statusBadge.label}
        </span>
        <div className="flex items-center gap-2">
          <Button asChild className="h-8 rounded-lg bg-indigo-600 px-3 text-xs font-medium text-white hover:bg-indigo-700" size="sm">
            <Link href={`/orders/${order.orderNo}/studio`}>
              <Upload className="mr-1.5 h-3 w-3" />
              {workbench.headerActions.upload}
            </Link>
          </Button>
        </div>
      </div>

      {/* Progress steps — scrolls horizontally inside the panel on phones */}
      <div className="ops-panel overflow-x-auto px-5 py-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        <div className="flex min-w-[440px] items-start">
          {progressStepLabels.map((step, i) => (
            <div key={step} className="flex flex-1 items-start">
              <div className="flex flex-col items-center">
                <div
                  className={cn(
                    "flex h-7 w-7 items-center justify-center rounded-full border-2 text-xs font-semibold",
                    i < currentStep
                      ? "border-indigo-600 bg-indigo-600 text-white"
                      : i === currentStep
                        ? "border-indigo-600 bg-white text-indigo-600"
                        : "border-zinc-200 bg-white text-zinc-500",
                  )}
                >
                  {i < currentStep ? <CheckCircle2 className="h-3.5 w-3.5" /> : i + 1}
                </div>
                <span
                  className={cn(
                    "mt-1.5 max-w-[64px] text-center text-[11px] leading-tight",
                    i === currentStep ? "font-semibold text-indigo-700" : "text-zinc-500",
                  )}
                >
                  {step}
                </span>
              </div>
              {i < progressStepLabels.length - 1 && (
                <div
                  className={cn("mx-1 mt-3.5 h-0.5 flex-1", i < currentStep ? "bg-indigo-600" : "bg-zinc-200")}
                />
              )}
            </div>
          ))}
        </div>
      </div>

      {/* Tab navigation — swipeable on phones */}
      <div className="flex items-end gap-0 overflow-x-auto border-b border-zinc-200 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {tabs.map(({ label, href, active }) => (
          <Link
            key={label}
            className={cn(
              "-mb-px shrink-0 whitespace-nowrap px-4 py-2.5 text-sm font-medium transition-colors",
              active
                ? "border-b-2 border-indigo-600 text-indigo-700"
                : "text-zinc-500 hover:text-zinc-700",
            )}
            href={href}
          >
            {label}
          </Link>
        ))}
      </div>

      {/* Main 2-column content */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
        {/* Left: main content */}
        <div className="space-y-4">
          {/* Asset + Review summary cards */}
          <div className="grid gap-4 sm:grid-cols-2">
            {/* Asset summary */}
            <div className="ops-panel overflow-hidden">
              <div className="border-b border-zinc-100 px-4 py-3">
                <h2 className="text-sm font-semibold text-zinc-800">{workbench.assetSummary.title}</h2>
              </div>
              <div className="grid grid-cols-2 gap-x-4 gap-y-4 p-4">
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">{workbench.assetSummary.total}</p>
                  <p className="mt-1 text-2xl font-semibold text-zinc-900">{assetSummary.total}</p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">{workbench.assetSummary.hero}</p>
                  <p className={cn("mt-1 text-2xl font-semibold", assetSummary.heroCount ? "text-emerald-600" : "text-rose-600")}>
                    {assetSummary.heroCount ? "✓" : "✗"}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">{workbench.assetSummary.pending}</p>
                  <p className={cn("mt-1 text-2xl font-semibold", assetSummary.pending > 0 ? "text-amber-600" : "text-zinc-900")}>
                    {assetSummary.pending}
                  </p>
                </div>
                <div>
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">{workbench.assetSummary.alerts}</p>
                  <p className={cn("mt-1 text-2xl font-semibold", assetSummary.needsUpdate + assetSummary.rejected > 0 ? "text-rose-600" : "text-zinc-900")}>
                    {assetSummary.needsUpdate + assetSummary.rejected}
                  </p>
                </div>
              </div>
              <div className="border-t border-zinc-100 px-4">
                <Link className="ops-focus-ring inline-flex min-h-11 items-center rounded text-xs font-medium text-indigo-600 hover:text-indigo-700" href={`/orders/${order.orderNo}/studio`}>
                  {workbench.assetSummary.goto}
                </Link>
              </div>
            </div>

            {/* Review summary */}
            <div className="ops-panel overflow-hidden">
              <div className="border-b border-zinc-100 px-4 py-3">
                <h2 className="text-sm font-semibold text-zinc-800">{workbench.reviewSummary.title}</h2>
              </div>
              <div className="grid grid-cols-3 gap-2 px-4 pt-4 text-center">
                <div>
                  <p className="text-2xl font-semibold text-emerald-600">{assetSummary.approved}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">{workbench.reviewSummary.approved}</p>
                </div>
                <div>
                  <p className="text-2xl font-semibold text-rose-600">{assetSummary.rejected}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">{workbench.reviewSummary.rejected}</p>
                </div>
                <div>
                  <p className="text-2xl font-semibold text-amber-600">{reviewSummary.pending}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">{workbench.reviewSummary.pending}</p>
                </div>
              </div>
              <div className="px-4 pb-1 pt-4">
                <div className="mb-1 flex items-center justify-between text-[11px] text-zinc-500">
                  <span>{workbench.reviewSummary.progress}</span>
                  <span>{reviewPercent}%</span>
                </div>
                <Progress className="h-1.5" value={reviewPercent} />
              </div>
              <div className="border-t border-zinc-100 px-4">
                <Link className="ops-focus-ring inline-flex min-h-11 items-center rounded text-xs font-medium text-indigo-600 hover:text-indigo-700" href={`/orders/${order.orderNo}/review`}>
                  {workbench.reviewSummary.goto}
                </Link>
              </div>
            </div>
          </div>

          {/* Relation summary */}
          <div className="ops-panel overflow-hidden">
            <div className="border-b border-zinc-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-zinc-800">{workbench.relationSummary.title}</h2>
            </div>
            <div className="grid grid-cols-2 gap-2 px-4 py-4 text-center sm:grid-cols-4">
              {[
                { label: workbench.relationSummary.same, value: relationSummary.same },
                { label: workbench.relationSummary.relations, value: relationSummary.relations },
                { label: workbench.relationSummary.references, value: relationSummary.references },
                { label: workbench.relationSummary.candidates, value: relationSummary.candidates },
              ].map(({ label, value }) => (
                <div key={label}>
                  <p className="text-2xl font-semibold text-zinc-900">{value}</p>
                  <p className="mt-1 text-[11px] text-zinc-500">{label}</p>
                </div>
              ))}
            </div>
            <div className="border-t border-zinc-100 px-4">
              <Link className="ops-focus-ring inline-flex min-h-11 items-center rounded text-xs font-medium text-indigo-600 hover:text-indigo-700" href={`/orders/${order.orderNo}/relations`}>
                {workbench.relationSummary.goto}
              </Link>
            </div>
          </div>

          {/* Alerts */}
          {alerts.length > 0 && (
            <div className="ops-panel overflow-hidden">
              <div className="border-b border-zinc-100 px-4 py-3">
                <h2 className="text-sm font-semibold text-zinc-800">{workbench.alertPanel.title}</h2>
              </div>
              <div className="divide-y divide-zinc-50">
                {alerts.map(({ type, message }) => (
                  <div key={message} className="flex items-start gap-3 px-4 py-3">
                    {type === "warning" ? (
                      <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-500" />
                    ) : (
                      <Info className="mt-0.5 h-4 w-4 shrink-0 text-blue-500" />
                    )}
                    <p className="text-sm text-zinc-700">{message}</p>
                  </div>
                ))}
              </div>
              <div className="border-t border-zinc-100 px-4">
                <Link className="ops-focus-ring inline-flex min-h-11 items-center rounded text-xs font-medium text-indigo-600 hover:text-indigo-700" href={`/orders/${order.orderNo}/activity`}>
                  {workbench.alertPanel.viewAll}
                </Link>
              </div>
            </div>
          )}

          {/* Recent activity */}
          <div className="ops-panel overflow-hidden">
            <div className="border-b border-zinc-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-zinc-800">{workbench.recentActivity.title}</h2>
            </div>
            <div className="divide-y divide-zinc-50">
              {recentActivity.map((entry) => (
                <div key={entry.id} className="flex items-start gap-3 px-4 py-3">
                  <div className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-zinc-100">
                    <Activity className="h-3 w-3 text-zinc-500" />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm text-zinc-800">
                      {activityLabels[getActivityEventKey(entry) as keyof typeof activityLabels] ?? entry.details ?? entry.type}
                    </p>
                    <div className="mt-0.5 flex items-center gap-2 text-[11px] text-zinc-500">
                      <span>{entry.actorName ?? "—"}</span>
                      <span>·</span>
                      <span>{fmtDate(entry.timestamp)}</span>
                    </div>
                  </div>
                </div>
              ))}
              {recentActivity.length === 0 && (
                <div className="px-4 py-8 text-center text-sm text-zinc-500">{workbench.recentActivity.empty}</div>
              )}
            </div>
            {recentActivity.length > 0 && (
              <div className="border-t border-zinc-100 px-4">
                <Link className="ops-focus-ring inline-flex min-h-11 items-center rounded text-xs font-medium text-indigo-600 hover:text-indigo-700" href={`/orders/${order.orderNo}/activity`}>
                  {workbench.recentActivity.viewAll}
                </Link>
              </div>
            )}
          </div>

          {/* Collapsible order details */}
          <details className="group ops-panel overflow-hidden">
            <summary className="flex cursor-pointer select-none list-none items-center justify-between px-4 py-3 text-sm font-semibold text-zinc-700 hover:bg-zinc-50 [&::-webkit-details-marker]:hidden">
              {workbench.details.title}
              <ChevronRight className="h-4 w-4 text-zinc-500 transition-transform group-open:rotate-90" />
            </summary>
            <div className="grid gap-3 px-4 pb-4 pt-1 sm:grid-cols-2 lg:grid-cols-4">
              {[
                { label: workbench.details.brand, value: order.brand },
                { label: workbench.details.season, value: order.season },
                { label: workbench.details.category, value: order.category },
                { label: workbench.details.channel, value: order.channel },
              ].map(({ label, value }) => (
                <div key={label} className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                  <p className="text-[11px] uppercase tracking-wide text-zinc-500">{label}</p>
                  <p className="mt-1 truncate text-sm font-medium text-zinc-800">{value ?? "—"}</p>
                </div>
              ))}
            </div>
          </details>
        </div>

        {/* Right context rail */}
        <aside className="space-y-4">
          {/* Order summary */}
          <div className="ops-panel overflow-hidden">
            <div className="border-b border-zinc-100 px-4 py-3">
              <p className="ops-kicker">{workbench.orderSummary.title}</p>
            </div>
            <div className="divide-y divide-zinc-50 px-4">
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-zinc-500">{workbench.orderSummary.orderNo}</span>
                <span className="font-mono text-xs font-medium text-zinc-800">{order.orderNo}</span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-zinc-500">{workbench.orderSummary.status}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", statusBadge.cls)}>
                  {statusBadge.label}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-zinc-500">{workbench.orderSummary.priority}</span>
                <span className={cn("rounded-full px-2 py-0.5 text-xs font-semibold", prioBadge.cls)}>
                  {prioBadge.label}
                </span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-zinc-500">{workbench.orderSummary.assignee}</span>
                {assignee ? (
                  <span className="inline-flex items-center gap-1.5 font-medium text-zinc-800" title={`${assignee.displayName} · ${assignee.role}`}>
                    <span className="inline-flex h-5 w-5 items-center justify-center rounded-full border border-zinc-200 bg-zinc-50 text-[9.5px] font-semibold text-zinc-700">
                      {assignee.displayName.slice(0, 1).toUpperCase()}
                    </span>
                    <span className="max-w-[140px] truncate">{assignee.displayName}</span>
                  </span>
                ) : (
                  <span className="font-medium text-zinc-500">{workbench.orderSummary.unassigned}</span>
                )}
              </div>
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-zinc-500">{workbench.orderSummary.createdAt}</span>
                <span className="font-medium text-zinc-800">{fmtDate(order.createdAt)}</span>
              </div>
              <div className="flex items-center justify-between py-2.5 text-sm">
                <span className="text-zinc-500">{workbench.orderSummary.updatedAt}</span>
                <span className="font-medium text-zinc-800">{fmtDate(order.updatedAt)}</span>
              </div>
              {order.dueAt && (
                <div className="flex items-center justify-between py-2.5 text-sm">
                  <span className="text-zinc-500">{workbench.orderSummary.dueAt}</span>
                  <span className="font-medium text-zinc-800">{fmtDate(order.dueAt)}</span>
                </div>
              )}
            </div>
          </div>

          {/* Quick actions */}
          <div className="ops-panel overflow-hidden">
            <div className="border-b border-zinc-100 px-4 py-3">
              <p className="ops-kicker">{workbench.quickActions.title}</p>
            </div>
            <div className="grid gap-1.5 p-3">
              {quickActions.map(({ label, href, Icon }) => (
                <Button
                  key={href}
                  asChild
                  className="ops-focus-ring h-9 justify-start gap-2 rounded-lg border-zinc-200 bg-white text-sm text-zinc-700 shadow-none hover:bg-zinc-50"
                  size="sm"
                  variant="outline"
                >
                  <Link href={href}>
                    <Icon className="h-3.5 w-3.5 shrink-0 text-zinc-500" />
                    {label}
                  </Link>
                </Button>
              ))}
            </div>
          </div>

          {/* Asset preview */}
          <div className="ops-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <p className="ops-kicker">{workbench.assetPreview.title}</p>
              <Link className="ops-focus-ring inline-flex min-h-11 items-center rounded text-xs font-medium text-indigo-600 hover:text-indigo-700" href={`/orders/${order.orderNo}/studio`}>
                {workbench.assetPreview.viewAll}
              </Link>
            </div>
            <div className="grid grid-cols-3 gap-2 p-3">
              {previewAssets.map((asset) => (
                <Link
                  key={asset.id}
                  className="ops-focus-ring group relative aspect-square overflow-hidden rounded-lg border border-zinc-200 bg-zinc-100 transition hover:border-indigo-200"
                  href={`/orders/${order.orderNo}/studio`}
                >
                  <Image
                    alt={asset.filename}
                    className="object-cover transition group-hover:scale-105"
                    fill
                    sizes="80px"
                    src={asset.url || "/placeholder.svg"}
                    unoptimized
                  />
                </Link>
              ))}
              {previewAssets.length === 0 && (
                <Link
                  className="ops-focus-ring col-span-3 flex items-center justify-center rounded-lg border border-dashed border-zinc-200 py-8 text-sm text-zinc-500 hover:bg-zinc-50"
                  href={`/orders/${order.orderNo}/studio`}
                >
                  {workbench.assetPreview.addAsset}
                </Link>
              )}
            </div>
          </div>
        </aside>
      </div>
    </WorkspaceShell>
  )
}
