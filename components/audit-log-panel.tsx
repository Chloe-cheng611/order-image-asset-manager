"use client"

import { useLocale } from "@/components/providers/locale-provider"
import { Skeleton } from "@/components/ui/skeleton"
import { Clock3, Edit, Plus, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import type { AuditLogEntry } from "@/lib/types"

interface AuditLogPanelProps {
  entries: AuditLogEntry[]
  highlightedEntryId?: string | null
  isLoading?: boolean
}

function AuditLogPanelSkeleton() {
  return (
    <section className="ops-panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
        <Skeleton className="ops-skeleton h-4 w-28" />
        <Skeleton className="ops-skeleton h-3 w-6" />
      </div>
      <div className="divide-y divide-zinc-50">
        {Array.from({ length: 4 }).map((_, index) => (
          <div key={index} className="flex gap-3 px-4 py-2.5">
            <Skeleton className="ops-skeleton mt-0.5 h-5 w-5 shrink-0 rounded-full" />
            <div className="min-w-0 flex-1 space-y-1.5">
              <div className="flex gap-2">
                <Skeleton className="ops-skeleton h-3.5 w-20" />
                <Skeleton className="ops-skeleton h-3.5 w-14" />
              </div>
              <Skeleton className="ops-skeleton h-3 w-full" />
              <Skeleton className="ops-skeleton h-3 w-24" />
            </div>
          </div>
        ))}
      </div>
    </section>
  )
}

const getActionIcon = (action: string) => {
  switch (action) {
    case "added":
      return <Plus className="h-3 w-3" />
    case "removed":
      return <Trash2 className="h-3 w-3" />
    case "updated":
      return <Edit className="h-3 w-3" />
    default:
      return <Clock3 className="h-3 w-3" />
  }
}

const getActionClasses = (action: string) => {
  switch (action) {
    case "added":
      return "bg-emerald-50 text-emerald-700"
    case "removed":
      return "bg-rose-50 text-rose-700"
    case "updated":
      return "bg-indigo-50 text-indigo-700"
    default:
      return "bg-zinc-100 text-zinc-500"
  }
}

export function AuditLogPanel({ entries, highlightedEntryId = null, isLoading = false }: AuditLogPanelProps) {
  const { messages } = useLocale()

  if (isLoading) {
    return <AuditLogPanelSkeleton />
  }

  return (
    <section className="ops-panel overflow-hidden">
      <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
        <h3 className="text-[13px] font-semibold text-zinc-700">{messages.dashboard.panels.audit.title}</h3>
        <span className="text-[11px] font-medium text-zinc-400">{entries.length}</span>
      </div>

      {entries.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-2 px-4 py-10 text-center">
          <Clock3 className="h-5 w-5 text-zinc-300" />
          <p className="text-[13px] text-zinc-400">{messages.dashboard.panels.audit.noActivityTitle}</p>
        </div>
      ) : (
        <div className="ops-soft-scroll max-h-[32rem] divide-y divide-zinc-50 overflow-y-auto">
          {entries.map((entry) => (
            <div
              key={entry.id}
              className={cn(
                "flex gap-3 px-4 py-2.5 transition-colors",
                highlightedEntryId === entry.id && "animate-[audit-flash_2s_ease-out_1]",
              )}
            >
              <div className={cn("mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px]", getActionClasses(entry.action))}>
                {getActionIcon(entry.action)}
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-1.5 gap-y-0.5">
                  <span className="text-[12.5px] font-semibold text-zinc-700">{entry.targetOrderNo}</span>
                  <span className="text-[11.5px] text-zinc-400">{messages.labels.auditAction[entry.action]}</span>
                  {entry.column ? (
                    <span className="text-[11.5px] text-zinc-400">→ {messages.labels.columns[entry.column]}</span>
                  ) : null}
                </div>
                {entry.details ? (
                  <p className="mt-0.5 text-[12px] leading-5 text-zinc-400">{entry.details}</p>
                ) : null}
                <p className="mt-0.5 text-[11px] text-zinc-300">{entry.timestamp}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
