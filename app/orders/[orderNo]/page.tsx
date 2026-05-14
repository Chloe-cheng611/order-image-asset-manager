import Image from "next/image"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Activity, AlertTriangle, CheckCircle2, GalleryVerticalEnd, GitBranch, PackageSearch } from "lucide-react"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { getCurrentUser } from "@/lib/auth"
import { getWorkbenchData } from "@/lib/actions"
import { cn } from "@/lib/utils"

interface Props {
  params: Promise<{ orderNo: string }>
}

export default async function OrderWorkbenchPage({ params }: Props) {
  const user = await getCurrentUser()

  if (!user) {
    redirect("/auth")
  }

  const { orderNo } = await params

  if (orderNo === "__empty") {
    redirect("/orders")
  }

  const data = await getWorkbenchData(orderNo)

  if (!data) {
    redirect("/orders")
  }

  const reviewPercent = data.reviewSummary.total
    ? Math.round((data.reviewSummary.done / data.reviewSummary.total) * 100)
    : 0

  return (
    <WorkspaceShell
      active="workbench"
      currentOrderNo={data.currentOrder.orderNo}
      description="注文の進行状況、アセット、レビュー、関連、履歴を一画面で確認します。"
      title={data.currentOrder.title}
      userEmail={user.email ?? null}
    >
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-4">
        {[
          {
            label: "Asset readiness",
            value: data.assetSummary.assetStatus.replace("_", " "),
            detail: `${data.assetSummary.total} files · ${data.assetSummary.heroCount} hero`,
            icon: GalleryVerticalEnd,
            tone: data.assetSummary.assetStatus === "ready" ? "emerald" : data.assetSummary.assetStatus === "missing" ? "rose" : "amber",
          },
          {
            label: "Review progress",
            value: `${reviewPercent}%`,
            detail: `${data.reviewSummary.done}/${data.reviewSummary.total} reviewed`,
            icon: PackageSearch,
            tone: data.reviewSummary.blocked ? "rose" : "indigo",
          },
          {
            label: "Relations",
            value: data.relationSummary.total,
            detail: `${data.relationSummary.candidates} candidates`,
            icon: GitBranch,
            tone: "zinc",
          },
          {
            label: "Recent activity",
            value: data.recentActivity.length,
            detail: data.recentActivity[0]?.timestamp ?? "No activity yet",
            icon: Activity,
            tone: "zinc",
          },
        ].map(({ label, value, detail, icon: Icon, tone }) => (
          <div key={label} className="ops-panel p-4">
            <div className="flex items-center justify-between gap-3">
              <p className="ops-kicker">{label}</p>
              <Icon className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-zinc-950">{value}</p>
            <p className={cn(
              "mt-1 text-sm",
              tone === "emerald" && "text-emerald-700",
              tone === "rose" && "text-rose-700",
              tone === "amber" && "text-amber-700",
              tone === "indigo" && "text-indigo-700",
              tone === "zinc" && "text-zinc-500",
            )}>
              {detail}
            </p>
          </div>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
        <div className="space-y-4">
          <section className="ops-panel overflow-hidden">
            <div className="flex items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
              <div>
                <p className="ops-kicker">Order Summary</p>
                <h2 className="mt-1 text-sm font-semibold text-zinc-800">{data.currentOrder.orderNo}</h2>
              </div>
              <Badge className="rounded-full border-0 bg-indigo-50 text-indigo-700">
                {(data.currentOrder.reviewStatus ?? "new").replace("_", " ")}
              </Badge>
            </div>
            <div className="grid gap-4 p-4 lg:grid-cols-2">
              <div className="space-y-3">
                <div className="grid grid-cols-2 gap-3 text-sm">
                  {[
                    ["Status", data.currentOrder.status],
                    ["Priority", data.currentOrder.priority ?? "normal"],
                    ["Brand", data.currentOrder.brand ?? "Unassigned"],
                    ["Season", data.currentOrder.season ?? "Unassigned"],
                    ["Category", data.currentOrder.category ?? "Unassigned"],
                    ["Channel", data.currentOrder.channel ?? "Unassigned"],
                  ].map(([label, value]) => (
                    <div key={label} className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                      <p className="text-[11px] uppercase tracking-wide text-zinc-400">{label}</p>
                      <p className="mt-1 truncate font-medium text-zinc-800">{value}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="mb-2 flex items-center justify-between text-sm">
                    <span className="font-medium text-zinc-700">Review progress</span>
                    <span className="text-zinc-500">{reviewPercent}%</span>
                  </div>
                  <Progress value={reviewPercent} />
                </div>
                <div className="grid grid-cols-3 gap-2 text-center text-sm">
                  <div className="rounded-lg bg-emerald-50 px-3 py-3 text-emerald-700">
                    <CheckCircle2 className="mx-auto h-4 w-4" />
                    <p className="mt-1 font-semibold">{data.assetSummary.approved}</p>
                  </div>
                  <div className="rounded-lg bg-amber-50 px-3 py-3 text-amber-700">
                    <AlertTriangle className="mx-auto h-4 w-4" />
                    <p className="mt-1 font-semibold">{data.assetSummary.needsUpdate}</p>
                  </div>
                  <div className="rounded-lg bg-rose-50 px-3 py-3 text-rose-700">
                    <AlertTriangle className="mx-auto h-4 w-4" />
                    <p className="mt-1 font-semibold">{data.assetSummary.rejected}</p>
                  </div>
                </div>
              </div>
            </div>
          </section>

          <section className="ops-panel overflow-hidden">
            <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
              <h2 className="text-sm font-semibold text-zinc-800">Asset preview</h2>
              <Button asChild className="ops-focus-ring h-8 rounded-lg bg-indigo-600 px-3 text-white hover:bg-indigo-700" size="sm">
                <Link href={`/orders/${data.currentOrder.orderNo}/studio`}>Open Studio</Link>
              </Button>
            </div>
            <div className="grid gap-3 p-4 sm:grid-cols-3 xl:grid-cols-6">
              {data.previewAssets.map((asset) => (
                <Link key={asset.id} className="ops-focus-ring group rounded-lg border border-zinc-200 bg-white p-2 transition hover:border-indigo-200 hover:bg-indigo-50" href={`/orders/${data.currentOrder.orderNo}/studio`}>
                  <span className="relative block aspect-square overflow-hidden rounded-md bg-zinc-100">
                    <Image alt={asset.filename} className="object-cover transition group-hover:scale-105" fill sizes="160px" src={asset.url || "/placeholder.svg"} unoptimized />
                  </span>
                  <span className="mt-2 block truncate text-xs font-medium text-zinc-700">{asset.filename}</span>
                </Link>
              ))}
              {data.previewAssets.length === 0 ? (
                <div className="col-span-full rounded-lg border border-dashed border-zinc-200 px-4 py-10 text-center text-sm text-zinc-400">
                  No assets uploaded yet.
                </div>
              ) : null}
            </div>
          </section>
        </div>

        <aside className="space-y-4">
          <section className="ops-panel overflow-hidden">
            <div className="border-b border-zinc-100 px-4 py-3">
              <p className="ops-kicker">Quick Actions</p>
            </div>
            <div className="grid gap-2 p-4">
              {[
                ["Asset Studio", `/orders/${data.currentOrder.orderNo}/studio`],
                ["Review Queue", `/orders/${data.currentOrder.orderNo}/review`],
                ["Relation Map", `/orders/${data.currentOrder.orderNo}/relations`],
                ["Activity Log", `/orders/${data.currentOrder.orderNo}/activity`],
              ].map(([label, href]) => (
                <Button key={href} asChild className="ops-focus-ring justify-start rounded-lg border-zinc-200 bg-white text-zinc-700 shadow-none hover:bg-zinc-50" variant="outline">
                  <Link href={href}>{label}</Link>
                </Button>
              ))}
            </div>
          </section>

          <section className="ops-panel overflow-hidden">
            <div className="border-b border-zinc-100 px-4 py-3">
              <p className="ops-kicker">Recent Activity</p>
            </div>
            <div className="divide-y divide-zinc-50">
              {data.recentActivity.map((entry) => (
                <div key={entry.id} className="px-4 py-3">
                  <p className="text-sm font-medium text-zinc-800">{entry.eventName ?? entry.type}</p>
                  <p className="mt-1 text-xs leading-5 text-zinc-500">{entry.details ?? entry.targetOrderNo}</p>
                  <p className="mt-1 text-[11px] text-zinc-400">{entry.timestamp}</p>
                </div>
              ))}
              {data.recentActivity.length === 0 ? (
                <div className="px-4 py-8 text-center text-sm text-zinc-400">No activity yet.</div>
              ) : null}
            </div>
          </section>
        </aside>
      </section>
    </WorkspaceShell>
  )
}
