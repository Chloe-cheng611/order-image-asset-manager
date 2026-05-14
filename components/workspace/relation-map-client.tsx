"use client"

import Link from "next/link"
import { useMemo, useState, useTransition } from "react"
import { Check, ExternalLink, GitBranch, Sparkles, X } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { useToast } from "@/hooks/use-toast"
import { resolveCandidate } from "@/lib/actions"
import type { Candidate, RelationMapData } from "@/lib/types"

interface RelationMapClientProps {
  data: RelationMapData
}

export function RelationMapClient({ data }: RelationMapClientProps) {
  const { toast } = useToast()
  const [candidates, setCandidates] = useState(data.candidates)
  const [isPending, startTransition] = useTransition()
  const nodesById = useMemo(() => new Map(data.nodes.map((node) => [node.id, node])), [data.nodes])

  const groupedLinks = useMemo(() => {
    return data.links.reduce(
      (acc, link) => {
        acc[link.linkType].push(link)
        return acc
      },
      { same: [], relations: [], references: [] } as Record<"same" | "relations" | "references", RelationMapData["links"]>,
    )
  }, [data.links])

  const handleCandidate = (candidate: Candidate, status: "accepted" | "dismissed" | "rejected") => {
    if (isPending) return

    startTransition(async () => {
      const result = await resolveCandidate(candidate.id, status)

      if (!result.success) {
        toast({ title: "Candidate update failed", description: result.error, variant: "destructive" })
        return
      }

      setCandidates((currentCandidates) => currentCandidates.filter((currentCandidate) => currentCandidate.id !== candidate.id))
      toast({
        title: status === "accepted" ? "Candidate accepted" : "Candidate closed",
        description: `${candidate.orderNo} was marked ${status}.`,
      })
    })
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_24rem]">
      <section className="ops-panel overflow-hidden">
        <div className="border-b border-zinc-100 px-4 py-3">
          <p className="ops-kicker">Relation Graph</p>
          <h2 className="mt-1 text-sm font-semibold text-zinc-800">
            {data.nodes.length} nodes · {data.links.length} links
          </h2>
        </div>

        <div className="grid gap-4 p-4 lg:grid-cols-3">
          {(["same", "relations", "references"] as const).map((type) => (
            <div key={type} className="rounded-lg border border-zinc-200 bg-white">
              <div className="flex items-center justify-between border-b border-zinc-100 px-3 py-2">
                <div className="flex items-center gap-2">
                  <GitBranch className="h-4 w-4 text-zinc-400" />
                  <h3 className="text-sm font-semibold capitalize text-zinc-800">{type}</h3>
                </div>
                <Badge className="rounded-full border-0 bg-zinc-100 text-zinc-600">{groupedLinks[type].length}</Badge>
              </div>
              <div className="space-y-2 p-3">
                {groupedLinks[type].map((link) => {
                  const relatedId = link.sourceId === data.center.id ? link.targetId : link.sourceId
                  const relatedNode = nodesById.get(relatedId)

                  return (
                    <Link
                      key={link.id}
                      className="ops-focus-ring flex items-center justify-between gap-3 rounded-lg border border-zinc-100 px-3 py-2 transition hover:bg-zinc-50"
                      href={relatedNode?.orderNo ? `/orders/${relatedNode.orderNo}` : "#"}
                    >
                      <span className="min-w-0">
                        <span className="block truncate text-sm font-semibold text-zinc-900">{relatedNode?.orderNo ?? relatedId}</span>
                        <span className="block truncate text-xs text-zinc-500">{relatedNode?.title ?? "Untitled order"}</span>
                      </span>
                      <ExternalLink className="h-3.5 w-3.5 shrink-0 text-zinc-300" />
                    </Link>
                  )
                })}
                {groupedLinks[type].length === 0 ? (
                  <div className="rounded-lg border border-dashed border-zinc-200 px-3 py-6 text-center text-sm text-zinc-400">
                    No {type} links yet
                  </div>
                ) : null}
              </div>
            </div>
          ))}
        </div>
      </section>

      <aside className="space-y-4">
        <section className="ops-panel overflow-hidden">
          <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4 text-zinc-400" />
              <h2 className="text-sm font-semibold text-zinc-800">Candidates</h2>
            </div>
            <Badge className="rounded-full border-0 bg-indigo-50 text-indigo-700">{candidates.length}</Badge>
          </div>
          <div className="space-y-3 p-4">
            {candidates.map((candidate) => (
              <article key={candidate.id} className="rounded-lg border border-zinc-200 bg-white p-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-zinc-900">{candidate.orderNo}</p>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-zinc-500">{candidate.title}</p>
                  </div>
                  <Badge className="rounded-full border-0 bg-zinc-100 text-[10px] text-zinc-600">
                    {candidate.confidence}
                  </Badge>
                </div>
                <p className="mt-2 rounded-md bg-zinc-50 p-2 text-xs leading-5 text-zinc-500">{candidate.reason}</p>
                <div className="mt-3 flex gap-2">
                  <Button
                    className="ops-focus-ring h-8 flex-1 rounded-lg border-emerald-200 bg-emerald-50 text-emerald-700 shadow-none hover:bg-emerald-100"
                    disabled={isPending}
                    onClick={() => handleCandidate(candidate, "accepted")}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    <Check className="h-3.5 w-3.5" />
                    Accept
                  </Button>
                  <Button
                    className="ops-focus-ring h-8 rounded-lg text-zinc-400 hover:bg-zinc-50 hover:text-zinc-700"
                    disabled={isPending}
                    onClick={() => handleCandidate(candidate, "dismissed")}
                    size="sm"
                    type="button"
                    variant="ghost"
                  >
                    <X className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </article>
            ))}
            {candidates.length === 0 ? (
              <div className="rounded-lg border border-dashed border-zinc-200 px-3 py-8 text-center text-sm text-zinc-400">
                No pending candidates.
              </div>
            ) : null}
          </div>
        </section>
      </aside>
    </div>
  )
}
