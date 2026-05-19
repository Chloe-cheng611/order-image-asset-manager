"use client"

import { useState, useMemo } from "react"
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
  Bookmark,
  Activity,
  LayoutDashboard,
  Eye,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useRealtimeRefresh } from "@/hooks/use-realtime-refresh"
import type { ActivityLogData, AuditLogEntry } from "@/lib/types"

// ─── tab ───────────────────────────────────────────────────────────────────

type TabKey = ActivityLogData["filters"]["entryType"]

const TAB_LABELS: Record<TabKey, string> = {
  all: "すべて",
  asset: "アセット",
  review: "レビュー",
  tag: "タグ",
  link: "関連",
  candidate: "候補",
  order: "監査",
}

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
  if (entry.type === "order") return "order_updated"
  return "default"
}

const EVENT_LABELS: Record<string, string> = {
  asset_added: "画像をアップロードしました",
  asset_updated: "メタデータを更新しました",
  tag_updated: "タグを更新しました",
  review_approved: "レビューが承認されました",
  review_rejected: "差戻しコメントを追加しました",
  review_updated: "レビューを更新しました",
  link_added: "関連リンクを追加しました",
  link_removed: "関連リンクを削除しました",
  candidate_resolved: "リンク候補を承認しました",
  order_updated: "ユーザーが権限を変更しました",
  default: "更新されました",
}

function getEventLabel(entry: AuditLogEntry): string {
  const key = getEntryKey(entry)
  return EVENT_LABELS[key] ?? (entry.eventName ?? entry.action)
}

// ─── status badge ──────────────────────────────────────────────────────────

const STATUS_BADGE: Record<string, { label: string; cls: string }> = {
  asset_added: { label: "成功", cls: "bg-green-100 text-green-700 border-green-200" },
  review_approved: { label: "承認", cls: "bg-green-100 text-green-700 border-green-200" },
  review_rejected: { label: "要対応", cls: "bg-amber-100 text-amber-700 border-amber-200" },
  review_updated: { label: "更新", cls: "bg-blue-100 text-blue-700 border-blue-200" },
  asset_updated: { label: "変更", cls: "bg-blue-100 text-blue-700 border-blue-200" },
  tag_updated: { label: "更新", cls: "bg-blue-100 text-blue-700 border-blue-200" },
  link_added: { label: "追加", cls: "bg-purple-100 text-purple-700 border-purple-200" },
  link_removed: { label: "削除", cls: "bg-zinc-100 text-zinc-600 border-zinc-200" },
  candidate_resolved: { label: "承認", cls: "bg-green-100 text-green-700 border-green-200" },
  order_updated: { label: "監査", cls: "bg-violet-100 text-violet-700 border-violet-200" },
  default: { label: "更新", cls: "bg-zinc-100 text-zinc-600 border-zinc-200" },
}

function getStatusBadge(entry: AuditLogEntry) {
  return STATUS_BADGE[getEntryKey(entry)] ?? STATUS_BADGE.default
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

const DAYS_JA = ["日", "月", "火", "水", "木", "金", "土"]

function fmtDateGroup(dateKey: string): string {
  const d = new Date(dateKey + "T00:00:00")
  return `${d.getFullYear()}年${d.getMonth() + 1}月${d.getDate()}日(${DAYS_JA[d.getDay()]})`
}

function fmtTime(isoStr?: string | null): string {
  if (!isoStr) return "--:--"
  const d = new Date(isoStr)
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`
}

function fmtDateTime(isoStr?: string | null): string {
  if (!isoStr) return "—"
  const d = new Date(isoStr)
  const mm = String(d.getMonth() + 1).padStart(2, "0")
  const dd = String(d.getDate()).padStart(2, "0")
  const hh = String(d.getHours()).padStart(2, "0")
  const mi = String(d.getMinutes()).padStart(2, "0")
  const ss = String(d.getSeconds()).padStart(2, "0")
  return `${d.getFullYear()}/${mm}/${dd} ${hh}:${mi}:${ss} (JST)`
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

function BeforeAfterTable({ before, after }: { before: unknown; after: unknown }) {
  const isObj = (v: unknown): v is JsonObj =>
    typeof v === "object" && v !== null && !Array.isArray(v)

  const b = isObj(before) ? before : {}
  const a = isObj(after) ? after : {}
  const keys = [...new Set([...Object.keys(b), ...Object.keys(a)])]
  if (keys.length === 0) return null

  return (
    <table className="w-full text-xs">
      <thead>
        <tr className="border-b border-zinc-100">
          <th className="py-1.5 pr-3 text-left font-medium text-zinc-500">項目</th>
          <th className="py-1.5 pr-3 text-left font-medium text-zinc-500">変更前</th>
          <th className="py-1.5 text-left font-medium text-zinc-500">変更後</th>
        </tr>
      </thead>
      <tbody>
        {keys.map((k) => (
          <tr key={k} className="border-b border-zinc-50 last:border-0">
            <td className="py-1.5 pr-3 text-zinc-500">{k}</td>
            <td className="py-1.5 pr-3 text-zinc-400 line-through">{String(b[k] ?? "(未設定)")}</td>
            <td className="py-1.5 font-medium text-zinc-900">{String(a[k] ?? "(未設定)")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

// ─── selected entry detail panel ──────────────────────────────────────────

function EntryDetailPanel({
  entry,
  orderNo,
  onClose,
}: {
  entry: AuditLogEntry
  orderNo: string
  onClose: () => void
}) {
  const [comment, setComment] = useState("")
  const { Icon, bg, color } = getIconCfg(entry)
  const badge = getStatusBadge(entry)
  const label = getEventLabel(entry)
  const meta =
    entry.metadata && typeof entry.metadata === "object" && !Array.isArray(entry.metadata)
      ? (entry.metadata as Record<string, unknown>)
      : {}

  const metaRows: [string, string][] = [
    ["実行者", entry.actorName ?? "System"],
    ["日時", fmtDateTime(entry.createdAt)],
    ...(entry.entityId ? ([["関連先", entry.entityId]] as [string, string][]) : []),
    ["注文", orderNo],
    ...(entry.entityType ? ([["アセットタイプ", entry.entityType]] as [string, string][]) : []),
    ...(meta.ip ? ([["IPアドレス", String(meta.ip)]] as [string, string][]) : []),
  ]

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
          <p className="mt-0.5 text-xs text-zinc-400">{entry.type}</p>
        </div>
        <button
          className="flex h-6 w-6 shrink-0 items-center justify-center rounded hover:bg-zinc-100"
          onClick={onClose}
          type="button"
        >
          <X className="h-3.5 w-3.5 text-zinc-400" />
        </button>
      </div>

      {/* meta rows */}
      <div className="px-4 py-3">
        <p className="mb-2 text-xs font-semibold text-zinc-500">選択中のイベント</p>
        <dl className="space-y-1.5">
          {metaRows.map(([key, val]) => (
            <div key={key} className="flex items-start justify-between gap-3">
              <dt className="shrink-0 text-xs text-zinc-400">{key}</dt>
              <dd className="min-w-0 break-all text-right text-xs font-medium text-zinc-700">{val}</dd>
            </div>
          ))}
        </dl>
      </div>

      {/* before / after */}
      {(entry.before || entry.after) && (
        <div className="px-4 py-3">
          <p className="mb-2 text-xs font-semibold text-zinc-500">変更内容（Before / After）</p>
          <BeforeAfterTable before={entry.before} after={entry.after} />
        </div>
      )}

      {/* comment / details */}
      <div className="px-4 py-3">
        <p className="mb-2 text-xs font-semibold text-zinc-500">
          コメント / 補足情報{entry.details ? " (1件)" : " (0件)"}
        </p>
        {entry.details && (
          <div className="mb-3 rounded-lg border border-zinc-100 bg-zinc-50 p-3">
            <div className="flex items-center gap-2">
              <div className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-indigo-100 text-[10px] font-bold text-indigo-600">
                {(entry.actorName ?? "S").charAt(0)}
              </div>
              <span className="text-xs font-medium text-zinc-700">{entry.actorName ?? "System"}</span>
              <span className="text-xs text-zinc-400">{fmtDateTime(entry.createdAt)}</span>
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-zinc-600">{entry.details}</p>
          </div>
        )}
        <div className="flex items-center gap-2">
          <Input
            className="h-8 flex-1 rounded-lg border-zinc-200 text-xs"
            placeholder="コメントを追加（@メンション）"
            value={comment}
            onChange={(e) => setComment(e.target.value)}
          />
          <Button
            className="h-8 w-8 shrink-0 rounded-lg border-zinc-200 bg-white p-0 shadow-none hover:bg-zinc-50"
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
        <p className="mb-2 text-xs font-semibold text-zinc-500">クイック導線</p>
        <div className="flex flex-col gap-0.5">
          {(
            [
              {
                href: `/orders/${orderNo}`,
                Icon: LayoutDashboard,
                label: "注文ワークベンチを開く",
                sub: orderNo,
              },
              ...(entry.entityId
                ? [
                    {
                      href: `/orders/${orderNo}/studio`,
                      Icon: Eye,
                      label: "アセットを確認",
                      sub: entry.entityId.length > 18 ? `${entry.entityId.slice(0, 15)}…` : entry.entityId,
                    },
                  ]
                : []),
              {
                href: `/orders/${orderNo}/review`,
                Icon: CheckCircle,
                label: "レビュー対象を見る",
                sub: "",
              },
              {
                href: `/orders/${orderNo}/relations`,
                Icon: Link2,
                label: "関連マップを開く",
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
                <NavIcon className="h-3.5 w-3.5 text-zinc-400" />
                {label}
              </span>
              <span className="flex items-center gap-1 text-zinc-400">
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
  useRealtimeRefresh("audit_logs", `order_id=eq.${data.order.id}`)
  const [selectedId, setSelectedId] = useState<string | null>(null)
  const [search, setSearch] = useState(initialQuery)
  const [actorName, setActorName] = useState(data.filters.actorName)
  const [dateFrom, setDateFrom] = useState(data.filters.dateFrom)
  const [dateTo, setDateTo] = useState(data.filters.dateTo)
  const [showFilters, setShowFilters] = useState(false)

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
    order: data.stats.orderEvents,
  }

  const selectedEntry = useMemo(
    () => entries.find((e) => e.id === selectedId) ?? null,
    [entries, selectedId],
  )

  const STATS = [
    { label: "今日のアクティビティ", value: data.stats.totalEvents },
    { label: "レビュー関連", value: data.stats.reviewEvents },
    { label: "アップロード", value: data.stats.assetEvents },
    { label: "メタデータ更新", value: data.stats.tagEvents },
    { label: "関連変更", value: data.stats.linkEvents },
  ]

  const hasMore = data.total > data.page * data.pageSize

  return (
    <div className="flex flex-col gap-4">
      {/* ── filter bar ─────────────────────────────────────────── */}
      <div className="ops-panel overflow-hidden">
        <div className="flex flex-wrap items-center gap-2 px-4 py-3">
          <div className="relative min-w-0 flex-1">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
            <Input
              className="h-9 rounded-lg border-zinc-200 pl-9 text-sm focus:border-indigo-400 focus:ring-1 focus:ring-indigo-300"
              placeholder="キーワードで検索（例：画像、レビュー、ユーザー名）"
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
            フィルター
          </Button>
          <Button
            className="h-9 gap-1.5 rounded-lg border-zinc-200 bg-white text-sm text-zinc-600 shadow-none hover:bg-zinc-50"
            size="sm"
            type="button"
            variant="outline"
          >
            <Bookmark className="h-3.5 w-3.5" />
            フィルターを保存
          </Button>
        </div>

        {/* advanced filters */}
        {showFilters && (
          <div className="flex flex-wrap items-center gap-4 border-t border-zinc-100 bg-zinc-50/60 px-4 py-3">
            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">期間</span>
              <div className="flex items-center gap-1.5 rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-600">
                <Calendar className="h-3.5 w-3.5 text-zinc-400" />
                <input
                  className="w-28 bg-transparent outline-none"
                  onChange={(e) => setDateFrom(e.target.value)}
                  type="date"
                  value={dateFrom}
                />
                <span>〜</span>
                <input
                  className="w-28 bg-transparent outline-none"
                  onChange={(e) => setDateTo(e.target.value)}
                  type="date"
                  value={dateTo}
                />
              </div>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">ユーザー</span>
              <input
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                onChange={(e) => setActorName(e.target.value)}
                placeholder="ユーザー名"
                value={actorName}
              />
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">イベント種別</span>
              <select
                className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-300"
                onChange={(e) =>
                  router.push(makeActivityHref(orderNo, data.filters, { entryType: e.target.value as TabKey, page: 1 }))
                }
                value={tab}
              >
                {(Object.keys(TAB_LABELS) as TabKey[]).map((key) => (
                  <option key={key} value={key}>
                    {TAB_LABELS[key]}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex items-center gap-1.5">
              <span className="text-xs font-medium text-zinc-500">アセット/タグ</span>
              <select className="rounded-lg border border-zinc-200 bg-white px-2.5 py-1.5 text-xs text-zinc-600 focus:outline-none focus:ring-1 focus:ring-indigo-300">
                <option>すべて</option>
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
                リセット
              </button>
              <button className="text-xs font-medium text-indigo-600 hover:text-indigo-700" type="button">
                保存済みフィルター ▾
              </button>
              <button
                className="rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-indigo-700"
                onClick={() =>
                  router.push(makeActivityHref(orderNo, data.filters, {
                    query: search.trim(),
                    actorName: actorName.trim(),
                    dateFrom,
                    dateTo,
                    page: 1,
                  }))
                }
                type="button"
              >
                適用
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── stats cards ────────────────────────────────────────── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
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
          {(Object.keys(TAB_LABELS) as TabKey[]).map((key) => (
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
              {TAB_LABELS[key]}
              <span
                className={[
                  "rounded-full px-1.5 py-0.5 text-xs tabular-nums",
                  tab === key ? "bg-indigo-100 text-indigo-600" : "bg-zinc-100 text-zinc-400",
                ].join(" ")}
              >
                {tabCounts[key]}
              </span>
            </Link>
          ))}
        </div>

        {/* body: timeline + detail panel */}
        <div className="grid xl:grid-cols-[minmax(0,1fr)_22rem]">
          {/* timeline */}
          <div className="min-h-0 divide-y divide-zinc-50 border-r border-zinc-100">
            {grouped.length === 0 && (
              <p className="px-4 py-12 text-center text-sm text-zinc-400">
                該当するアクティビティがありません。
              </p>
            )}

            {grouped.map(([dateKey, dayEntries]) => (
              <div key={dateKey}>
                <div className="sticky top-0 z-10 flex items-center justify-between bg-zinc-50/90 px-4 py-2 backdrop-blur-sm">
                  <span className="text-xs font-semibold text-zinc-500">
                    {fmtDateGroup(dateKey)}
                  </span>
                  <span className="text-xs text-zinc-400">{dayEntries.length}件</span>
                </div>

                {dayEntries.map((entry) => {
                  const { Icon, bg, color } = getIconCfg(entry)
                  const badge = getStatusBadge(entry)
                  const label = getEventLabel(entry)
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
                      <span className="mt-0.5 w-10 shrink-0 text-right text-xs tabular-nums text-zinc-400">
                        {fmtTime(entry.createdAt)}
                      </span>

                      <div
                        className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-full ${bg}`}
                      >
                        <Icon className={`h-3.5 w-3.5 ${color}`} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <p
                          className={`text-sm font-medium ${isSelected ? "text-indigo-900" : "text-zinc-800"}`}
                        >
                          {label}
                        </p>
                        {entry.details && (
                          <p className="mt-0.5 truncate text-xs text-zinc-400">{entry.details}</p>
                        )}
                      </div>

                      <div className="hidden shrink-0 text-right sm:block">
                        <p className="text-xs font-medium text-zinc-700">
                          {entry.actorName ?? "System"}
                        </p>
                        {entry.entityType && (
                          <p className="text-xs text-zinc-400">{entry.entityType}</p>
                        )}
                      </div>

                      {entry.entityId && (
                        <span className="hidden shrink-0 max-w-[7rem] truncate rounded border border-zinc-100 bg-white px-1.5 py-0.5 text-xs text-zinc-500 md:block">
                          {entry.entityId}
                        </span>
                      )}

                      <span
                        className={`shrink-0 rounded-full border px-2 py-0.5 text-xs font-medium ${badge.cls}`}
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
                  さらに読み込む（過去のログを表示）
                  <ChevronRight className="h-4 w-4" />
                </Link>
              </div>
            )}
          </div>

          {/* detail panel */}
          <div className="xl:sticky xl:top-4 xl:max-h-[calc(100vh-8rem)] xl:self-start xl:overflow-y-auto">
            {selectedEntry ? (
              <EntryDetailPanel
                entry={selectedEntry}
                orderNo={orderNo}
                onClose={() => setSelectedId(null)}
              />
            ) : (
              <div className="flex flex-col items-center justify-center gap-3 px-6 py-16 text-center">
                <div className="flex h-12 w-12 items-center justify-center rounded-full bg-zinc-100">
                  <Eye className="h-5 w-5 text-zinc-400" />
                </div>
                <p className="text-sm font-medium text-zinc-500">イベントを選択</p>
                <p className="text-xs text-zinc-400">
                  タイムラインのイベントをクリックすると詳細が表示されます
                </p>
              </div>
            )}
          </div>
        </div>

        {/* footer legend + audit */}
        <div className="border-t border-zinc-100 px-4 pb-4 pt-3">
          <div className="flex flex-wrap items-start gap-6">
            <div>
              <p className="mb-2 text-xs font-semibold text-zinc-500">イベント種別の凡例</p>
              <div className="flex flex-wrap gap-3">
                {(
                  [
                    { label: "アップロード", Icon: Upload, color: "text-green-600" },
                    { label: "レビュー", Icon: CheckCircle, color: "text-green-600" },
                    { label: "メタデータ", Icon: FileText, color: "text-blue-600" },
                    { label: "関連変更", Icon: Link2, color: "text-purple-600" },
                    { label: "コメント", Icon: MessageSquare, color: "text-teal-600" },
                    { label: "監査確認", Icon: Shield, color: "text-violet-600" },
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
              <p className="mb-2 text-xs font-semibold text-zinc-500">ステータスの凡例</p>
              <div className="flex flex-wrap gap-1.5">
                {(
                  [
                    { label: "成功", cls: "bg-green-100 text-green-700" },
                    { label: "承認", cls: "bg-green-100 text-green-700" },
                    { label: "変更", cls: "bg-blue-100 text-blue-700" },
                    { label: "更新", cls: "bg-blue-100 text-blue-700" },
                    { label: "要対応", cls: "bg-amber-100 text-amber-700" },
                    { label: "監査", cls: "bg-violet-100 text-violet-700" },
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
                監査ログをエクスポート
              </Button>
              <Button
                className="h-8 gap-1.5 rounded-lg border-zinc-200 bg-white text-xs text-zinc-600 shadow-none hover:bg-zinc-50"
                size="sm"
                type="button"
                variant="outline"
              >
                <Calendar className="h-3.5 w-3.5" />
                保持期間を設定
              </Button>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
