"use client"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useLocale } from "@/components/providers/locale-provider"
import { Skeleton } from "@/components/ui/skeleton"
import { TruncatedTooltip } from "@/components/truncated-tooltip"
import { Check, Sparkles, X } from "lucide-react"
import type { Candidate } from "@/lib/types"
import { cn } from "@/lib/utils"

interface CandidatesPanelProps {
  candidates: Candidate[]
  isLoading?: boolean
  onAcceptCandidate: (candidate: Candidate) => void
  onDismissCandidate: (candidate: Candidate) => void
}

function CandidatesPanelSkeleton() {
  return (
    <section className="ops-panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
        <Skeleton className="ops-skeleton h-4 w-32" />
        <Skeleton className="ops-skeleton h-3 w-4" />
      </div>
      <div className="space-y-3 px-4 py-4">
        {Array.from({ length: 2 }).map((_, index) => (
          <div key={index} className="rounded-xl border border-zinc-200 bg-white p-3.5">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0 flex-1 space-y-2">
                <Skeleton className="ops-skeleton h-4 w-28" />
                <Skeleton className="ops-skeleton h-3 w-24" />
                <Skeleton className="ops-skeleton h-3.5 w-11/12" />
                <Skeleton className="ops-skeleton h-3.5 w-9/12" />
              </div>
              <Skeleton className="ops-skeleton h-5 w-16 rounded-full" />
            </div>
            <div className="mt-3 space-y-1.5 rounded-lg bg-zinc-50 px-3 py-2.5">
              <Skeleton className="ops-skeleton h-3.5 w-full" />
              <Skeleton className="ops-skeleton h-3.5 w-10/12" />
            </div>
            <Skeleton className="ops-skeleton mt-3 h-8 w-full rounded-lg" />
          </div>
        ))}
      </div>
    </section>
  )
}

export function CandidatesPanel({ candidates, isLoading = false, onAcceptCandidate, onDismissCandidate }: CandidatesPanelProps) {
  const { messages } = useLocale()

  if (isLoading) {
    return <CandidatesPanelSkeleton />
  }

  const getConfidenceClasses = (confidence: string) => {
    const variants = {
      high: "bg-emerald-50 text-emerald-700",
      medium: "bg-amber-50 text-amber-700",
      low: "bg-slate-100 text-slate-600",
    }

    return variants[confidence as keyof typeof variants] || variants.low
  }

  return (
    <section className="ops-panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
        <div className="flex items-center gap-2">
          <Sparkles className="h-3.5 w-3.5 text-zinc-400" />
          <h3 className="text-[13px] font-semibold text-zinc-700">{messages.dashboard.panels.candidates.title}</h3>
        </div>
        <span className="text-[11px] font-medium text-zinc-400">{candidates.length}</span>
      </div>

      <div className="space-y-3 px-4 py-4">
        {candidates.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-200 px-4 py-8 text-center">
            <Sparkles className="h-5 w-5 text-zinc-300" />
            <p className="text-[13px] text-zinc-400">{messages.dashboard.panels.candidates.noRecommendationsTitle}</p>
          </div>
        ) : (
          candidates.map((candidate) => (
            <article key={candidate.id} className="rounded-xl border border-zinc-200 bg-white p-3.5 transition-colors hover:border-zinc-300 hover:bg-zinc-50">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <TruncatedTooltip className="text-[13px] font-semibold text-zinc-800" text={candidate.orderNo} />
                  <p className="mt-0.5 text-[11px] text-zinc-400">
                    {messages.dashboard.panels.candidates.suggestedFor(messages.labels.columns[candidate.suggestedColumn])}
                  </p>
                  <TruncatedTooltip className="mt-1.5 text-[12.5px] leading-5 text-zinc-500" text={candidate.title} />
                </div>
                <Badge className={cn("rounded-full border-0 px-2 py-0.5 text-[10px]", getConfidenceClasses(candidate.confidence))}>
                  {messages.labels.confidence[candidate.confidence]}
                </Badge>
              </div>

              <p className="mt-2.5 rounded-lg bg-zinc-50 px-3 py-2.5 text-[12px] leading-5 text-zinc-500">
                {candidate.reason}
              </p>

              <div className="mt-3 flex gap-2">
                <Button
                  className="ops-focus-ring h-8 flex-1 rounded-lg border-zinc-200 text-[12.5px] text-zinc-600 shadow-none hover:bg-zinc-50"
                  onClick={() => onAcceptCandidate(candidate)}
                  size="sm"
                  variant="outline"
                >
                  <Check className="h-3.5 w-3.5" />
                  {messages.dashboard.panels.candidates.accept}
                </Button>
                <Button
                  className="ops-focus-ring h-8 rounded-lg text-zinc-300 hover:bg-zinc-50 hover:text-zinc-500"
                  onClick={() => onDismissCandidate(candidate)}
                  size="sm"
                  variant="ghost"
                  title={messages.dashboard.panels.candidates.dismiss}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </div>
            </article>
          ))
        )}
      </div>
    </section>
  )
}
