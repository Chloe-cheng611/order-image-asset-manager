import Link from "next/link"
import { redirect } from "next/navigation"
import { Activity, Boxes, ClipboardList, GitBranch, Search, Sparkles } from "lucide-react"
import type { LucideIcon } from "lucide-react"

import { WorkspaceShell } from "@/components/workspace/workspace-shell"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { getCurrentUser } from "@/lib/auth"
import { getActivityLogData } from "@/lib/actions"

interface Props {
  params: Promise<{ orderNo: string }>
  searchParams: Promise<Record<string, string | string[] | undefined>>
}

function getParam(params: Record<string, string | string[] | undefined>, key: string) {
  const value = params[key]
  return Array.isArray(value) ? value[0] : value
}

export default async function ActivityLogPage({ params, searchParams }: Props) {
  const user = await getCurrentUser()

  if (!user) {
    redirect("/auth")
  }

  const { orderNo } = await params
  const queryParams = await searchParams
  const query = getParam(queryParams, "q") ?? ""
  const eventName = getParam(queryParams, "eventName") ?? "all"
  const page = Number(getParam(queryParams, "page") ?? 1)
  const data = await getActivityLogData(orderNo, { query, eventName, page, pageSize: 30 })

  if (!data) {
    redirect("/orders")
  }

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize))
  const statCards: Array<[string, number, LucideIcon]> = [
    ["Total", data.stats.totalEvents, Activity],
    ["Assets", data.stats.assetEvents, Boxes],
    ["Reviews", data.stats.reviewEvents, ClipboardList],
    ["Links", data.stats.linkEvents, GitBranch],
    ["Candidates", data.stats.candidateEvents, Sparkles],
  ]

  return (
    <WorkspaceShell
      active="activity"
      currentOrderNo={data.order.orderNo}
      description="変更履歴、レビュー判断、候補処理、アセット操作を時系列で追跡します。"
      title="Activity Log"
      userEmail={user.email ?? null}
    >
      <section className="grid gap-3 md:grid-cols-5">
        {statCards.map(([label, value, Icon]) => (
          <div key={label} className="ops-panel p-4">
            <div className="flex items-center justify-between">
              <p className="ops-kicker">{label}</p>
              <Icon className="h-4 w-4 text-zinc-400" />
            </div>
            <p className="mt-2 text-2xl font-semibold text-zinc-950">{value}</p>
          </div>
        ))}
      </section>

      <section className="ops-panel overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
          <form className="flex min-w-0 flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-64 flex-1 sm:max-w-md">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
              <Input
                className="ops-input ops-focus-ring h-9 rounded-lg pl-9 text-sm"
                defaultValue={query}
                name="q"
                placeholder="Search activity"
              />
            </div>
            <input name="eventName" type="hidden" value={eventName} />
            <Button className="ops-focus-ring h-9 rounded-lg bg-indigo-600 text-white hover:bg-indigo-700" type="submit">
              <Search className="h-4 w-4" />
              Search
            </Button>
          </form>
        </div>

        <div className="divide-y divide-zinc-50">
          {data.entries.map((entry) => (
            <article key={entry.id} className="grid gap-3 px-4 py-3 md:grid-cols-[10rem_minmax(0,1fr)_12rem]">
              <div>
                <Badge className="rounded-full border-0 bg-zinc-100 text-zinc-600">{entry.type}</Badge>
                <p className="mt-2 text-xs text-zinc-400">{entry.timestamp}</p>
              </div>
              <div className="min-w-0">
                <p className="font-medium text-zinc-900">{entry.eventName ?? entry.action}</p>
                <p className="mt-1 text-sm leading-6 text-zinc-500">{entry.details ?? entry.targetOrderNo}</p>
                {entry.before || entry.after ? (
                  <details className="mt-2 rounded-lg border border-zinc-100 bg-zinc-50 p-3 text-xs text-zinc-500">
                    <summary className="cursor-pointer font-medium text-zinc-700">Before / After</summary>
                    <pre className="mt-2 overflow-auto whitespace-pre-wrap">{JSON.stringify({ before: entry.before, after: entry.after }, null, 2)}</pre>
                  </details>
                ) : null}
              </div>
              <div className="text-sm text-zinc-500">
                <p>{entry.actorName ?? "System"}</p>
                {entry.entityType ? <p className="mt-1 text-xs text-zinc-400">{entry.entityType}</p> : null}
              </div>
            </article>
          ))}
          {data.entries.length === 0 ? (
            <div className="px-4 py-12 text-center text-sm text-zinc-400">No activity matched the current filters.</div>
          ) : null}
        </div>

        <div className="flex items-center justify-between border-t border-zinc-100 px-4 py-3 text-sm text-zinc-500">
          <span>
            Page {data.page} / {totalPages} · {data.total} events
          </span>
          <div className="flex gap-2">
            <Button asChild className="ops-focus-ring h-8 rounded-lg border-zinc-200 bg-white px-3 text-zinc-600 shadow-none hover:bg-zinc-50" size="sm" variant="outline">
              <Link href={`?q=${encodeURIComponent(query)}&eventName=${encodeURIComponent(eventName)}&page=${Math.max(1, data.page - 1)}`}>Previous</Link>
            </Button>
            <Button asChild className="ops-focus-ring h-8 rounded-lg border-zinc-200 bg-white px-3 text-zinc-600 shadow-none hover:bg-zinc-50" size="sm" variant="outline">
              <Link href={`?q=${encodeURIComponent(query)}&eventName=${encodeURIComponent(eventName)}&page=${Math.min(totalPages, data.page + 1)}`}>Next</Link>
            </Button>
          </div>
        </div>
      </section>
    </WorkspaceShell>
  )
}
