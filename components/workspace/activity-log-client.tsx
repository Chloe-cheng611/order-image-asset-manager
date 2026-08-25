"use client"

import { useMemo, useState, useTransition } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import {
  Upload,
  CheckCircle,
  Tag,
  FileText,
  Link2,
  Search,
  MessageSquare,
  Shield,
  AlertTriangle,
  User,
  ChevronRight,
  X,
  Download,
  Calendar,
  Filter,
  RotateCcw,
  Activity,
  LayoutDashboard,
  Eye,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetTitle } from "@/components/ui/sheet"
import { SavedViewControls } from "@/components/workspace/saved-view-controls"
import { useLocale } from "@/components/providers/locale-provider"
import { useIsMobile } from "@/hooks/use-mobile"
import { useRealtimeRefresh } from "@/hooks/use-realtime-refresh"
import { useToast } from "@/hooks/use-toast"
import { createComment, exportActivityLogCsv } from "@/lib/actions"
import type { Messages } from "@/lib/i18n/messages"
import type { ActivityLogData, AuditLogEntry, CommentEntityType, JsonValue } from "@/lib/types"

// ─── tab ───────────────────────────────────────────────────────────────────

type TabKey = ActivityLogData["filters"]["entryType"]

type ActivityMessages = Messages["workspace"]["activity"]

// ─── event key ─────────────────────────────────────────────────────────────

function getEntryKey(entry: AuditLogEntry): string {
  const evt = (entry.eventName ?? "").toLowerCase()
  if (entry.type === "review") {
    if (evt.includes("approv")) return "review_approved"
    if (evt.includes("reject")) return "review_rejected"
    return "review_updated"
  }
  if (entry.type === "asset" && entry.action === "added") return "asset_added"
  if (entry.type === "asset") return "asset_updated"
  if (entry.type === "tag") return "tag_updated"
  if (entry.type === "link" && entry.action === "removed") return "link_removed"
  if (entry.type === "link") return "link_added"
  if (entry.type === "candidate") return "candidate_resolved"
  if (entry.type === "comment") return "comment_created"
  if (entry.type === "order") return "order_updated"
  return "default"
}

function getEventLabel(entry: AuditLogEntry, activity: ActivityMessages): string {
  const key = getEntryKey(entry) as keyof typeof activity.eventLabels
  return activity.eventLabels[key] ?? (entry.eventName ?? entry.action)
}

// ─── status badge ──────────────────────────────────────────────────────────

const STATUS_CLS: Record<string, string> = {
  asset_added: "bg-green-100 text-green-700 border-green-200",
  review_approved: "bg-green-100 text-green-700 border-green-200",
  review_rejected: "bg-amber-100 text-amber-700 border-amber-200",
  review_updated: "bg-blue-100 text-blue-700 border-blue-200",
  asset_updated: "bg-blue-100 text-blue-700 border-blue-200",
  tag_updated: "bg-blue-100 text-blue-700 border-blue-200",
  link_added: "bg-purple-100 text-purple-700 border-purple-200",
  link_removed: "bg-zinc-100 text-zinc-600 border-zinc-200",
  candidate_resolved: "bg-green-100 text-green-700 border-green-200",
  comment_created: "bg-indigo-100 text-indigo-700 border-indigo-200",
  order_updated: "bg-violet-100 text-violet-700 border-violet-200",
  default: "bg-zinc-100 text-zinc-600 border-zinc-200",
}

function getStatusBadge(entry: AuditLogEntry, activity: ActivityMessages) {
  const key = getEntryKey(entry) as keyof typeof activity.statusBadge
  return {
    label: activity.statusBadge[key] ?? activity.statusBadge.default,
    cls: STATUS_CLS[key] ?? STATUS_CLS.default,
  }
}

// ─── icon ──────────────────────────────────────────────────────────────────

type IconCfg = { Icon: React.ElementType; bg: string; color: string }

const ICON_CFG: Record<string, IconCfg> = {
  asset_added: { Icon: Upload, bg: "bg-green-100", color: "text-green-600" },
  asset_updated: { Icon: FileText, bg: "bg-blue-100", color: "text-blue-600" },
  tag_updated: { Icon: Tag, bg: "bg-indigo-100", color: "text-indigo-600" },
  review_approved: { Icon: CheckCircle, bg: "bg-green-100", color: "text-green-600" },
  review_rejected: { Icon: AlertTriangle, bg: "bg-amber-100", color: "text-amber-600" },
  review_updated: { Icon: CheckCircle, bg: "bg-blue-100", color: "text-blue-600" },
  link_added: { Icon: Link2, bg: "bg-purple-100", color: "text-purple-600" },
  link_removed: { Icon: Link2, bg: "bg-zinc-100", color: "text-zinc-500" },
  candidate_resolved: { Icon: Search, bg: "bg-amber-100", color: "text-amber-600" },
  order_updated: { Icon: User, bg: "bg-violet-100", color: "text-violet-600" },
  default: { Icon: Activity, bg: "bg-zinc-100", color: "text-zinc-500" },
}

function getIconCfg(entry: AuditLogEntry): IconCfg {
  return ICON_CFG[getEntryKey(entry)] ?? ICON_CFG.default
}

// ─── date helpers ──────────────────────────────────────────────────────────

function fmtDateGroup(dateKey: string, activity: ActivityMessages): string {
  const d = new Date(dateKey + "T00:00:00")
  return activity.dateGroupFormat(d.getFullYear(), d.getMonth() + 1, d.getDate(), activity.daysShort[d.getDay()])
}

function fmtTime(isoStr?: string | null): string {
  if (!isoStr) return "--:--"
  const d = new Date(isoStr)
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
}

function fmtDateTime(isoStr: string | null | undefined, activity: ActivityMessages): string {
  if (!isoStr) return "—"
  const d = new Date(isoStr)
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  const hh = String(d.getHours()).padStart(2, "0")
  const mi = String(d.getMinutes()).padStart(2, "0")
  const ss = String(d.getSeconds()).padStart(2, "0")
  return `${d.getFullYear()}/${mm}/${dd} ${hh}:${mi}:${ss} ${activity.timezoneSuffix}`
}

function groupByDate(entries: AuditLogEntry[]): [string, AuditLogEntry[]][] {
  const map = new Map<string, AuditLogEntry[]>()
  for (const e of entries) {
    const key = (e.createdAt ?? e.timestamp ?? "").slice(0, 10) || "unknown"
    if (!map.has(key)) map.set(key, [])
    map.get(key)!.push(e)
  }
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0]))
}

function getCommentTarget(entry: AuditLogEntry, orderId: string): { entityType: CommentEntityType; entityId: string } {
  if (entry.entityId && entry.entityType === "image_asset") return { entityType: "asset", entityId: entry.entityId }
  if (entry.entityId && entry.entityType === "review") return { entityType: "review", entityId: entry.entityId }
  if (entry.entityId && entry.entityType === "order_link") return { entityType: "link", entityId: entry.entityId }
  if (entry.entityId && entry.type === "link") return { entityType: "link", entityId: entry.entityId }
  return { entityType: "order", entityId: orderId }
}

function extractMentionEmails(text: string): string[] {
  const matches = text.match(/@([A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,})/gi) ?? []
  return [...new Set(matches.map((match) => match.slice(1).toLowerCase()))]
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

function makeActivityHref(
  orderNo: string,
  current: ActivityLogData["filters"],
  next: Partial<ActivityLogData["filters"]> & { page?: number },
) {
  const query = new URLSearchParams()
  const merged = { ...current, ...next }

  if (merged.query) query.set("q", merged.query)
  if (merged.entryType && merged.entryType !== "all") query.set("entryType", merged.entryType)
  if (merged.eventName) query.set("eventName", merged.eventName)
  if (merged.actorName) query.set("actorName", merged.actorName)
  if (merged.dateFrom) query.set("dateFrom", merged.dateFrom)
  if (merged.dateTo) query.set("dateTo", merged.dateTo)
  if (next.page && next.page > 1) query.set("page", String(next.page))

  const suffix = query.toString()
  return suffix ? `/orders/${orderNo}/activity?${suffix}` : `/orders/${orderNo}/activity`
}

// ─── Before / After table ──────────────────────────────────────────────────

type JsonObj = Record<string, unknown>

// Machine-only fields (UUIDs, storage paths, internal timestamps) that should
// never surface in a human-facing diff.
const HIDDEN_DIFF_KEYS = new Set([
  "id",
  "order_id",
  "asset_id",
  "tenant_id",
  "storage_path",
  "uploaded_by",
  "reviewed_by",
  "actor_user_id",
  "entity_id",
  "deleted_at",
  "created_at",
  "updated_at",
])

function humanizeKey(key: string) {
  return key.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase())
}

function formatDiffValue(value: unknown): string {
  if (value === null || value === undefined || value === "") return "—"
  if (typeof value === "boolean") return value ? "✓" : "✗"
  if (Array.isArray(value)) return value.length ? value.map(String).join(", ") : "—"
  if (typeof value === "object") {
    try {
      return JSON.stringify(value)
    } catch {
      return "—"
    }
  }
  return String(value)
}

function BeforeAfterTable({ before, after, activity }: { before: unknown; after: unknown; activity: ActivityMessages }) {
  const isObj = (v: unknown): v is JsonObj => typeof v === "object" && v !== null && !Array.isArray(v)

  const b = isObj(before) ? before : {}
  const a = isObj(after) ? after : {}
  const fieldLabels = activity.beforeAfter.fieldLabels
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])].filter((k) => !HIDDEN_DIFF_KEYS.has(k))
  if (keys.length === 0) return null

  return (
    <table className="w-full table-fixed text-xs">
      <thead>
        <tr className="border-b border-zinc-100">
          <th className="w-[34%] whitespace-nowrap py-1.5 pr-3 text-left font-medium text-zinc-500">{activity.beforeAfter.item}</th>
          <th className="w-[33%] whitespace-nowrap py-1.5 pr-3 text-left font-medium text-zinc-500">{activity.beforeAfter.before}</th>
          <th className="w-[33%] whitespace-nowrap py-1.5 text-left font-medium text-zinc-500">{activity.beforeAfter.after}</th>
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => (
          <tr key={k} className="border-b border-zinc-50 align-top last:border-0">
            <td className="py-1.5 pr-3 text-zinc-500">{fieldLabels[k] ?? humanizeKey(k)}</td>
            <td className="break-words py-1.5 pr-3 text-zinc-500 line-through">{formatDiffValue(b[k])}</td>
            <td className="break-words py-1.5 font-medium text-zinc-900">{formatDiffValue(a[k])}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ─── selected entry detail panel ──────────────────────────────────────────

function EntryDetailPanel({
  entry,
  orderId,
  orderNo,
  activity,
  onClose,
  showClose = true,
}: {
  entry: AuditLogEntry
  orderId: string
  orderNo: string
  activity: ActivityMessages
  onClose: () => void
  showClose?: boolean
}) {
  const router = useRouter()
  const { toast } = useToast()
  const [comment, setComment] = useState("")
  const [isCommentPending, startCommentTransition] = useTransition()
  const { Icon, bg, color } = getIconCfg(entry)
  const badge = getStatusBadge(entry, activity)
  const label = getEventLabel(entry, activity)
  const meta =
    entry.metadata && typeof entry.metadata === "object" && !Array.isArray(entry.metadata)
      ? (entry.metadata as Record<string, unknown>)
      : {}

  const metaRows: [string, string][] = [
    [activity.detail.actor, entry.actorName ?? activity.detail.actorSystem],
    [activity.detail.datetime, fmtDateTime(entry.createdAt, activity)],
    ...(entry.entityId ? ([[activity.detail.relatedEntity, entry.entityId]] as [string, string][]) : []),
    [activity.detail.order, orderNo],
    ...(entry.entityType ? ([[activity.detail.assetType, entry.entityType]] as [string, string][]) : []),
    ...(meta.ip ? ([[activity.detail.ipAddress, String(meta.ip)]] as [string, string][]) : []),
  ]

  const commentsCount = entry.details ? 1 : 0

  const handleSubmitComment = () => {
    const content = comment.trim()
    if (!content || isCommentPending) return
    const target = getCommentTarget(entry, orderId)

    startCommentTransition(async () => {
      const result = await createComment(
        orderId,
        target.entityType,
        target.entityId,
        content,
        extractMentionEmails(content),
      )

      if (!result.success) {
        toast({ title: activity.detail.commentFailed, description: result.error, variant: "destructive" })
        return
      }

      setComment("")
      toast({ title: activity.detail.commentSaved })
      router.refresh()
    })
  }

  return (
    <div className="flex flex-col divide-y divide-zinc-100">
      {/* header */}
      <div className="flex items-start gap-3 p-4">
        <div className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full ${bg}`}>
          <Icon className={`h-4 w-4 ${color}`} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-2">
            <p className="text-sm font-semibold text-zinc-900">{label}</p>
            <span className={`rounded-full border px-2 py-0.5 text-xs font-medium ${badge.cls}`}>
              {badge.label}
            </span>
          </div>
          <p className="mt-0.5 text-xs text-zinc-500">{entry.type}</p>
        </div>
        {showClose && (
          <button
            aria-label={activity.detail.close ?? "Close"}
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-zinc-100"
            onClick={onClose}
            type="button"
          >
            <X className="h-3.5 w-3.5 text-zinc-500" />
          </button>
        )}
      </div>

      {/* meta rows */}
      <div className="px-4 py-3">
        <p className="mb-2 text-xs font-semibold text-zinc-500">{activity.detail.selectedEvent}</p>
        <dl className="space-y-1.5">
          {metaRows.map(([key, val]) => (
            <div key={key} className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-xs text-zinc-500">{key}</dt>
              <dd className="min-w-0 break-all text-right text-xs font-medium text-zinc-700">{val}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* before / after */}
      {(entry.before || entry.after) && (
        <div className="px-4 py-3">
          <p className="mb-2 text-xs font-semibold text-zinc-500">{activity.detail.beforeAfterTitle}</p>
          <BeforeAfterTable before={entry.before} after={entry.after} activity={activity} />
        </div>
      )}

      {/* comment / details */}
      <div className="px-4 py-3">
        <p className="mb-2 text-xs font-semibold text-zinc-500">
          {activity.detail.commentsLabel}
          {activity.detail.commentsCount(commentsCount)}
        </p>
        {entry.details && (
          <div className="mb-3 rounded-lg border border-zinc-100 bg-zinc-50 p-3">
            <div className="flex items-center gap-2">
              <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-600">
                {(entry.actorName ?? "S").charAt(0)}
              </div>
              <span className="text-xs font-medium text-zinc-700">{entry.actorName ?? activity.detail.actorSystem}</span>
              <span className="text-xs text-zinc-500">{fmtDateTime(entry.createdAt, activity)}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">{entry.details}</p>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Input
            className="h-8 flex-1 rounded-lg border-zinc-200 text-xs"
            placeholder={activity.detail.commentPlaceholder}
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <Button
            className="h-8 w-8 shrink-0 rounded-lg border-zinc-200 bg-white p-0 shadow-none hover:bg-zinc-50"
            disabled={!comment.trim() || isCommentPending}
            onClick={handleSubmitComment}
            size="sm"
            type="button"
            variant="outline"
          >
            <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />
          </Button>
        </div>
      </div>

      {/* quick nav */}
      <div className="px-4 py-3">
        <p className="mb-2 text-xs font-semibold text-zinc-500">{activity.detail.quickNav}</p>
        <div className="flex flex-col gap-0.5">
          {(
            [
              {
                href: `/orders/${orderNo}`,
                Icon: LayoutDashboard,
                label: activity.detail.openWorkbench,
                sub: orderNo,
              },
              ...(entry.entityId
                ? [
                    {
                      href: `/orders/${orderNo}/studio`,
                      Icon: Eye,
                      label: activity.detail.openStudio,
                      sub: entry.entityId.length > 18 ? `${entry.entityId.slice(0, 15)}…` : entry.entityId,
                    },
                  ]
                : []),
              {
                href: `/orders/${orderNo}/review`,
                Icon: CheckCircle,
                label: activity.detail.openReview,
                sub: "",
              },
              {
                href: `/orders/${orderNo}/relations`,
                Icon: Link2,
                label: activity.detail.openRelations,
                sub: "",
              },
            ] as Array<{ href: string; Icon: React.ElementType; label: string; sub: string }>
          ).map(({ href, Icon: NavIcon, label, sub }) => (
            <Link
              key={href}
              className="flex items-center justify-between rounded-lg px-3 py-2 text-xs text-zinc-600 hover:bg-zinc-50"
              href={href}
            >
              <span className="flex items-center gap-2">
                <NavIcon className="h-3.5 w-3.5 text-zinc-500" />
                {label}
              </span>
              <span className="flex items-center gap-1 text-zinc-500">
                {sub && <span className="max-w-28 truncate">{sub}</span>}
                <ChevronRight className="h-3 w-3" />
              </span>
            </Link>
          ))}
        </div>
      </div>
    </div>
  )
}

// ─── main component ────────────────────────────────────────────────────────

interface Props {
  data: ActivityLogData
  orderNo: string
  initialQuery: string
}

export function ActivityLogClient({ data, orderNo, initialQuery }: Props) {
  const router = useRouter()
  const { messages } = useLocale()
  const { toast } = useToast()
  const activity = messages.workspace.activity
  const csv = messages.workspace.csv
  useRealtimeRefresh("audit_logs", `order_id=eq.${data.order.id}`)
  // Phones show entry details in a bottom sheet driven directly by the selection.
  const isMobile = useIsMobile()
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState(initialQuery)
  const [actorName, setActorName] = useState(data.filters.actorName)
  const [dateFrom, setDateFrom] = useState(data.filters.dateFrom)
  const [dateTo, setDateTo] = useState(data.filters.dateTo)
  const [showFilters, setShowFilters] = useState(false)
  const [isExportPending, startExportTransition] = useTransition()

  const entries = data.entries
  const tab = data.filters.entryType

  const grouped = useMemo(() => groupByDate(entries), [entries])

  const tabCounts: Record<TabKey, number> = {
    all: data.total,
    asset: data.stats.assetEvents,
    review: data.stats.reviewEvents,
    tag: data.stats.tagEvents,
    link: data.stats.linkEvents,
    candidate: data.stats.candidateEvents,
    comment: data.stats.commentEvents,
    order: data.stats.orderEvents,
    payment: data.stats.paymentEvents,
    allocation: data.stats.allocationEvents,
  }

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? null,
    [entries, selectedId],
  )

  const STATS = [
    { label: activity.stats.today, value: data.stats.totalEvents },
    { label: activity.stats.review, value: data.stats.reviewEvents },
    { label: activity.stats.upload, value: data.stats.assetEvents },
    { label: activity.stats.metadata, value: data.stats.tagEvents },
    { label: activity.stats.relations, value: data.stats.linkEvents },
  ]

  const tabKeys = Object.keys(activity.tabLabels) as TabKey[]

  const hasMore = data.total > data.page * data.pageSize
  const currentFilters: Record<string, JsonValue | undefined> = {
    q: search.trim(),
    entryType: tab,
    eventName: data.filters.eventName,
    actorName: actorName.trim(),
    dateFrom,
    dateTo,
  }

  const handleExport = () => {
    if (isExportPending) return
    startExportTransition(async () => {
      const result = await exportActivityLogCsv(orderNo, {
        query: search.trim(),
        entryType: tab,
        eventName: data.filters.eventName,
        actorName: actorName.trim(),
        dateFrom,
        dateTo,
      })

      if (!result.success) {
        toast({ title: csv.failed, description: result.error, variant: "destructive" })
        return
      }

      downloadCsv(result.data.filename, result.data.content)
      toast({
        title: csv.success,
        description: `${csv.rowCount(result.data.rowCount)}${result.data.truncated ? csv.limitSuffix : ""}`,
      })
    })
  }

  return (
    <div className="flex flex-col gap-4">
      {/* ── filter bar ─────────────────────────────────────────── */}
      <div className="ops-panel overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <Input
              className="h-9 rounded-lg border-zinc-200 pl-9 text-sm focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300"
              placeholder={activity.searchPlaceholder}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  router.push(makeActivityHref(orderNo, data.filters, { query: search.trim(), page: 1 }))
                }
              }}
            />
          </div>
          <Button
            className="h-9 gap-1.5 rounded-lg border-zinc-200 bg-white text-sm text-zinc-600 shadow-none hover:bg-zinc-50"
            size="sm"
            type="button"
            variant="outline"
            onClick={() => setShowFilters((v) => !v)}
          >
            <Filter className="h-3.5 w-3.5" />
            {activity.filterBar.filter}
          </Button>
          <SavedViewControls
            basePath={`/orders/${orderNo}/activity`}
            className="w-full min-w-0 sm:w-auto"
            currentFilters={currentFilters}
            orderNo={orderNo}
            savedViews={data.savedViews}
            scope="activity_log"
          />
          <Button
            className="h-9 gap-1.5 rounded-lg border-zinc-200 bg-white text-sm text-zinc-600 shadow-none hover:bg-zinc-50"
            disabled={isExportPending}
            onClick={handleExport}
            size="sm"
            type="button"
            variant="outline"
          >
            <Download className="h-3.5 w-3.5" />
            {csv.label}
          </Button>
        </div>

        {/* advanced filters */}
        {showFilters && (
          <div className="flex flex-wrap items-center gap-4 border-t border-zinc-100 bg-zinc-50/60 px-4 py-3">
            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">{activity.filterBar.period}</span>
              <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-600">
                <Calendar className="h-3.5 w-3.5 text-zinc-500" />
                <input
                  className="w-28 bg-transparent outline-none"
                  onChange={(e) => setDateFrom(e.target.value)}
                  type="date"
                  value={dateFrom}
                />
                <span>~</span>
                <input
                  className="w-28 bg-transparent outline-none"
                  onChange={(e) => setDateTo(e.target.value)}
                  type="date"
                  value={dateTo}
                />
              </div>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">{activity.filterBar.user}</span>
              <input
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                onChange={(e) => setActorName(e.target.value)}
                placeholder={activity.filterBar.userPlaceholder}
                value={actorName}
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">{activity.filterBar.eventType}</span>
              <select
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                onChange={(e) =>
                  router.push(makeActivityHref(orderNo, data.filters, { entryType: e.target.value as TabKey, page: 1 }))
                }
                value={tab}
              >
                {tabKeys.map((key) => (
                  <option key={key} value={key}>
                    {activity.tabLabels[key]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">{activity.filterBar.assetTagFilter}</span>
              <select className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-300">
                <option>{activity.filterBar.all}</option>
              </select>
            </label>
            <div className="ml-auto flex items-center gap-3">
              <button
                className="flex items-center gap-1 text-xs text-zinc-500 hover:text-zinc-700"
                type="button"
                onClick={() => {
                  setSearch("")
                  setActorName("")
                  setDateFrom("")
                  setDateTo("")
                  router.push(`/orders/${orderNo}/activity`)
                }}
              >
                <RotateCcw className="h-3 w-3" />
                {activity.filterBar.reset}
              </button>
              <button className="text-xs font-medium text-indigo-600 hover:text-indigo-700" type="button">
                {activity.filterBar.savedFilters}
              </button>
              <button
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                onClick={() =>
                  router.push(
                    makeActivityHref(orderNo, data.filters, {
                      query: search.trim(),
                      actorName: actorName.trim(),
                      dateFrom,
                      dateTo,
                      page: 1,
                    }),
                  )
                }
                type="button"
              >
                {activity.filterBar.apply}
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── stats cards ────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {STATS.map(({ label, value }) => (
          <div key={label} className="ops-panel p-4">
            <p className="text-xs font-medium text-zinc-500">{label}</p>
            <p className="mt-1.5 text-2xl font-semibold tabular-nums text-zinc-900">{value}</p>
          </div>
        ))}
      </div>

      {/* ── tabs + timeline ─────────────────────────────────────── */}
      <div className="ops-panel overflow-hidden">
        {/* tabs */}
        <div className="flex gap-0 overflow-x-auto border-b border-zinc-100 px-3 pt-1">
          {tabKeys.map((key) => (
            <Link
              key={key}
              className={[
                "flex shrink-0 items-center gap-1.5 rounded-t px-3 py-2.5 text-sm transition-colors",
                tab === key
                  ? "border-b-2 border-indigo-600 font-medium text-indigo-600"
                  : "text-zinc-500 hover:text-zinc-700",
              ].join(" ")}
              href={makeActivityHref(orderNo, data.filters, { entryType: key, page: 1 })}
            >
              {activity.tabLabels[key]}
              <span
                className={[
                  "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                  tab === key ? "bg-indigo-100 text-indigo-600" : "bg-zinc-100 text-zinc-500",
                ].join(" ")}
              >
                {tabCounts[key]}
              </span>
            </Link>
          ))}
        </div>

        {/* body: timeline + detail panel */}
        <div className="grid grid-cols-[minmax(0,1fr)] xl:grid-cols-[minmax(0,1fr)_22rem]">
          {/* timeline */}
          <div className="min-h-0 divide-y divide-zinc-50 border-r border-zinc-100">
            {grouped.length === 0 && (
              <p className="px-4 py-12 text-center text-sm text-zinc-500">{activity.timeline.empty}</p>
            )}

            {grouped.map(([dateKey, dayEntries]) => (
              <div key={dateKey}>
                <div className="sticky top-0 z-10 flex items-center justify-between bg-zinc-50/90 px-4 py-2 backdrop-blur-sm">
                  <span className="text-xs font-semibold text-zinc-500">{fmtDateGroup(dateKey, activity)}</span>
                  <span className="text-xs text-zinc-500">{activity.itemsSuffix(dayEntries.length)}</span>
                </div>

                {dayEntries.map((entry) => {
                  const { Icon, bg, color } = getIconCfg(entry)
                  const badge = getStatusBadge(entry, activity)
                  const label = getEventLabel(entry, activity)
                  const isSelected = entry.id === selectedId

                  return (
                    <button
                      key={entry.id}
                      className={[
                        "flex w-full items-start gap-3 px-4 py-3 text-left transition-colors",
                        isSelected ? "bg-indigo-50" : "hover:bg-zinc-50",
                      ].join(" ")}
                      type="button"
                      onClick={() => setSelectedId(isSelected ? null : entry.id)}
                    >
                      <span className="mt-0.5 w-10 shrink-0 text-right text-xs tabular-nums text-zinc-500">
                        {fmtTime(entry.createdAt)}
                      </span>

                      <div className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${bg}`}>
                        <Icon className={`h-3.5 w-3.5 ${color}`} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium ${isSelected ? "text-indigo-900" : "text-zinc-800"}`}
                        >
                          {label}
                        </p>
                        {entry.details && (
                          <p className="mt-0.5 truncate text-xs text-zinc-500">{entry.details}</p>
                        )}
                      </div>

                      <div className="hidden shrink-0 text-right sm:block">
                        <p className="text-xs font-medium text-zinc-700">
                          {entry.actorName ?? activity.detail.actorSystem}
                        </p>
                        {entry.entityType && (
                          <p className="text-xs text-zinc-500">{entry.entityType}</p>
                        )}
                      </div>

                      {entry.entityId && (
                        <span className="hidden shrink-0 max-w-[7rem] truncate rounded border border-zinc-100 bg-white px-1.5 py-0.5 text-xs text-zinc-500 md:block">
                          {entry.entityId}
                        </span>
                      )}

                      <span
                        className={`hidden shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium sm:inline-block ${badge.cls}`}
                      >
                        {badge.label}
                      </span>

                      <ChevronRight className="h-4 w-4 shrink-0 text-zinc-300" />
                    </button>
                  )
                })}
              </div>
            ))}

            {hasMore && (
              <div className="flex justify-center px-4 py-4">
                <Link
                  className="flex items-center gap-2 rounded-lg border border-zinc-200 bg-white px-4 py-2 text-sm text-zinc-600 hover:bg-zinc-50"
                  href={makeActivityHref(orderNo, data.filters, { query: search.trim(), page: data.page + 1 })}
                >
                  {activity.timeline.loadMore}
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </div>

          {/* detail panel (md and up; phones use the bottom sheet below) */}
          <div className="hidden md:block xl:sticky xl:top-4 xl:max-h-[calc(100vh-8rem)] xl:self-start xl:overflow-y-auto">
            {selectedEntry ? (
              <EntryDetailPanel
                entry={selectedEntry}
                orderId={data.order.id}
                orderNo={orderNo}
                activity={activity}
                onClose={() => setSelectedId(null)}
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100">
                  <Eye className="h-5 w-5 text-zinc-500" />
                </div>
                <p className="text-sm font-medium text-zinc-500">{activity.detailEmpty.title}</p>
                <p className="text-xs text-zinc-500">{activity.detailEmpty.helper}</p>
              </div>
            )}
          </div>
        </div>

        {/* Mobile: entry detail as a bottom sheet */}
        <Sheet
          onOpenChange={(open) => {
            if (!open) setSelectedId(null)
          }}
          open={isMobile && Boolean(selectedEntry)}
        >
          <SheetContent
            className="max-h-[85dvh] gap-0 overflow-y-auto rounded-t-xl p-0 pb-[env(safe-area-inset-bottom)]"
            side="bottom"
          >
            <SheetTitle className="sr-only">
              {selectedEntry ? getEventLabel(selectedEntry, activity) : activity.detailEmpty.title}
            </SheetTitle>
            {selectedEntry ? (
              <EntryDetailPanel
                entry={selectedEntry}
                orderId={data.order.id}
                orderNo={orderNo}
                activity={activity}
                onClose={() => setSelectedId(null)}
                showClose={false}
              />
            ) : null}
          </SheetContent>
        </Sheet>

        {/* footer legend + audit */}
        <div className="border-t border-zinc-100 px-4 pb-4 pt-3">
          <div className="flex flex-wrap items-start gap-6">
            <div>
              <p className="mb-2 text-xs font-semibold text-zinc-500">{activity.legend.eventTypesTitle}</p>
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    { label: activity.legend.eventTypes.upload, Icon: Upload, color: "text-green-600" },
                    { label: activity.legend.eventTypes.review, Icon: CheckCircle, color: "text-green-600" },
                    { label: activity.legend.eventTypes.metadata, Icon: FileText, color: "text-blue-600" },
                    { label: activity.legend.eventTypes.relationChange, Icon: Link2, color: "text-purple-600" },
                    { label: activity.legend.eventTypes.comment, Icon: MessageSquare, color: "text-teal-600" },
                    { label: activity.legend.eventTypes.audit, Icon: Shield, color: "text-violet-600" },
                  ] as Array<{ label: string; Icon: React.ElementType; color: string }>
                ).map(({ label, Icon: LegIcon, color }) => (
                  <span key={label} className="flex items-center gap-1 text-xs text-zinc-500">
                    <LegIcon className={`h-3.5 w-3.5 ${color}`} />
                    {label}
                  </span>
                ))}
              </div>
            </div>

            <div>
              <p className="mb-2 text-xs font-semibold text-zinc-500">{activity.legend.statusTitle}</p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { label: activity.legend.status.success, cls: "bg-green-100 text-green-700" },
                    { label: activity.legend.status.approved, cls: "bg-green-100 text-green-700" },
                    { label: activity.legend.status.change, cls: "bg-blue-100 text-blue-700" },
                    { label: activity.legend.status.update, cls: "bg-blue-100 text-blue-700" },
                    { label: activity.legend.status.needsAction, cls: "bg-amber-100 text-amber-700" },
                    { label: activity.legend.status.audit, cls: "bg-violet-100 text-violet-700" },
                  ] as Array<{ label: string; cls: string }>
                ).map(({ label, cls }) => (
                  <span key={label} className={`rounded-full px-2 py-0.5 text-xs font-medium ${cls}`}>
                    {label}
                  </span>
                ))}
              </div>
            </div>

            <div className="ml-auto flex items-center gap-2">
              <Button
                className="h-8 gap-1.5 rounded-lg border-zinc-200 bg-white text-xs text-zinc-600 shadow-none hover:bg-zinc-50"
                size="sm"
                type="button"
                variant="outline"
              >
                <Download className="h-3.5 w-3.5" />
                {activity.footer.exportAudit}
              </Button>
              <Button
                className="h-8 gap-1.5 rounded-lg border-zinc-200 bg-white text-xs text-zinc-600 shadow-none hover:bg-zinc-50"
                size="sm"
                type="button"
                variant="outline"
              >
                <Calendar className="h-3.5 w-3.5" />
                {activity.footer.retention}
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
