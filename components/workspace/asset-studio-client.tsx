"use client"

import Image from "next/image"
import Link from "next/link"
import { useMemo, useRef, useState, useTransition } from "react"
import {
  AlertTriangle,
  Check,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Download,
  ImageIcon,
  Info,
  RotateCcw,
  Save,
  Send,
  Star,
  Upload,
  X,
} from "lucide-react"

import { AssetUploadDialog } from "@/components/assets/asset-upload-dialog"
import { SavedViewControls } from "@/components/workspace/saved-view-controls"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { useRealtimeRefresh } from "@/hooks/use-realtime-refresh"
import { batchUpdateImageAssets, exportAssetStudioCsv, setHeroImage, updateImageAssetMeta } from "@/lib/actions"
import type { Messages } from "@/lib/i18n/messages"
import { cn } from "@/lib/utils"
import type { AssetRole, AssetStudioData, AuditLogEntry, ImageAsset, Order } from "@/lib/types"

type FilterKey = "all" | "hero" | "pending" | "rejected"
type DetailTab = "detail" | "meta" | "history"

function fmtBytes(bytes?: number | null): string {
  if (!bytes) return "—"
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${bytes} B`
}

function fmtDate(d?: string | null): string {
  if (!d) return "—"
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return "—"
  return `${dt.getFullYear()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getDate()).padStart(2, "0")} ${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`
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

// ── Detail panel (right column) ─────────────────────────────────

interface DetailPanelProps {
  asset: ImageAsset
  auditLogs: AuditLogEntry[]
  allAssets: ImageAsset[]
  orderNo: string
  studio: Messages["workspace"]["studio"]
  onNavigate: (id: string) => void
  onUpdated: (payload: { asset: ImageAsset; assetStatus: Order["assetStatus"]; auditLogEntry: AuditLogEntry }) => void
}

function AssetDetailPanel({ asset, auditLogs, allAssets, orderNo, studio, onNavigate, onUpdated }: DetailPanelProps) {
  const { toast } = useToast()
  const [tab, setTab] = useState<DetailTab>("detail")
  const [isPending, startTransition] = useTransition()
  const [role, setRole] = useState<AssetRole>(asset.assetRole)
  const [tags, setTags] = useState<string[]>(asset.tags)
  const [tagInput, setTagInput] = useState("")
  const [note, setNote] = useState(asset.note)
  const tagInputRef = useRef<HTMLInputElement>(null)

  const idx = allAssets.findIndex((a) => a.id === asset.id)
  const prev = idx > 0 ? allAssets[idx - 1] : null
  const next = idx < allAssets.length - 1 ? allAssets[idx + 1] : null
  const isDirty =
    role !== asset.assetRole ||
    note !== asset.note ||
    tags.join("") !== asset.tags.join("")

  const detail = studio.detail
  const roleLabels = detail.roles
  const reviewBadgeMap = detail.reviewBadge
  const reviewBadge = (() => {
    const status = asset.reviewStatus
    const baseCls = {
      pending: "bg-amber-50 text-amber-700",
      approved: "bg-emerald-50 text-emerald-700",
      needs_update: "bg-amber-50 text-amber-700",
      rejected: "bg-rose-50 text-rose-700",
    } as const
    return { label: reviewBadgeMap[status] ?? reviewBadgeMap.pending, cls: baseCls[status] ?? baseCls.pending }
  })()

  const addTag = () => {
    const t = tagInput.trim()
    if (t && !tags.includes(t) && tags.length < 12) {
      setTags([...tags, t])
      setTagInput("")
    }
  }

  const handleSave = () => {
    if (!isDirty || isPending) return
    startTransition(async () => {
      const result = await updateImageAssetMeta(asset.id, { assetRole: role, note: note.trim(), tags })
      if (!result.success || !result.asset || !result.assetStatus || !result.auditLogEntry) {
        toast({ title: studio.toasts.saveFailed, description: result.error, variant: "destructive" })
        return
      }
      onUpdated({ asset: result.asset, assetStatus: result.assetStatus, auditLogEntry: result.auditLogEntry })
      toast({ title: studio.toasts.saveSuccess, description: studio.toasts.saveSuccessDescription(result.asset.filename) })
    })
  }

  const handleSetHero = () => {
    if (isPending || asset.isHero) return
    startTransition(async () => {
      const result = await setHeroImage(asset.id)
      if (!result.success || !result.asset || !result.assetStatus || !result.auditLogEntry) {
        toast({ title: studio.toasts.heroFailed, description: result.error, variant: "destructive" })
        return
      }
      onUpdated({ asset: result.asset, assetStatus: result.assetStatus, auditLogEntry: result.auditLogEntry })
      toast({ title: studio.toasts.heroSuccess, description: result.asset.filename })
    })
  }

  return (
    <div className="ops-panel overflow-hidden">
      {/* Preview */}
      <div className="relative aspect-[4/3] overflow-hidden bg-zinc-100">
        <Image
          alt={asset.filename}
          className="object-contain"
          fill
          sizes="352px"
          src={asset.url || "/placeholder.svg"}
          unoptimized
        />
        {prev && (
          <button
            className="absolute left-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white transition hover:bg-black/60"
            onClick={() => onNavigate(prev.id)}
            type="button"
          >
            <ChevronLeft className="h-4 w-4" />
          </button>
        )}
        {next && (
          <button
            className="absolute right-2 top-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full bg-black/40 text-white transition hover:bg-black/60"
            onClick={() => onNavigate(next.id)}
            type="button"
          >
            <ChevronRight className="h-4 w-4" />
          </button>
        )}
        {allAssets.length > 1 && (
          <div className="absolute bottom-2 right-2 rounded-full bg-black/50 px-2 py-0.5 text-[10px] text-white">
            {idx + 1} / {allAssets.length}
          </div>
        )}
      </div>

      {/* File info row */}
      <div className="flex items-start justify-between gap-3 border-b border-zinc-100 px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-zinc-900">{asset.filename}</p>
          <p className="mt-0.5 text-[11px] text-zinc-400">
            {(asset.mimeType ?? "image/jpeg").split("/")[1]?.toUpperCase()} · {fmtBytes(asset.fileSizeBytes)} ·{" "}
            {fmtDate(asset.uploadedAt || asset.uploadDate)}
          </p>
        </div>
        <span className={cn("shrink-0 rounded-full px-2 py-0.5 text-[10px] font-semibold", reviewBadge.cls)}>
          {reviewBadge.label}
        </span>
      </div>

      {/* Tabs */}
      <div className="flex border-b border-zinc-100">
        {(["detail", "meta", "history"] as const).map((t) => {
          return (
            <button
              key={t}
              className={cn(
                "px-4 py-2.5 text-sm font-medium transition-colors",
                tab === t ? "border-b-2 border-indigo-600 text-indigo-700" : "text-zinc-500 hover:text-zinc-700",
              )}
              onClick={() => setTab(t)}
              type="button"
            >
              {detail.tabs[t]}
            </button>
          )
        })}
      </div>

      {/* Tab content */}
      <div className="space-y-4 p-4">
        {tab === "detail" && (
          <>
            {/* Asset role */}
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{detail.assetRoleLabel}</p>
              <div className="flex flex-wrap gap-2">
                {(["hero", "detail", "lifestyle", "reference"] as const).map((r) => (
                  <button
                    key={r}
                    className={cn(
                      "rounded-full px-3 py-1 text-sm font-medium transition",
                      role === r ? "bg-indigo-600 text-white" : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200",
                    )}
                    disabled={isPending}
                    onClick={() => setRole(r)}
                    type="button"
                  >
                    {roleLabels[r]}
                  </button>
                ))}
              </div>
            </div>

            {/* Tags */}
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{detail.tagsLabel}</p>
              <div
                className="flex min-h-9 cursor-text flex-wrap gap-1.5 rounded-lg border border-zinc-200 bg-zinc-50 p-2 focus-within:border-indigo-400 focus-within:ring-1 focus-within:ring-indigo-100"
                onClick={() => tagInputRef.current?.focus()}
              >
                {tags.map((tag) => (
                  <span
                    key={tag}
                    className="inline-flex items-center gap-1 rounded-full bg-zinc-200 px-2 py-0.5 text-xs text-zinc-700"
                  >
                    {tag}
                    <button
                      className="text-zinc-400 hover:text-zinc-600"
                      onClick={(e) => {
                        e.stopPropagation()
                        setTags(tags.filter((t) => t !== tag))
                      }}
                      type="button"
                    >
                      <X className="h-2.5 w-2.5" />
                    </button>
                  </span>
                ))}
                <input
                  ref={tagInputRef}
                  className="min-w-[100px] flex-1 bg-transparent text-xs outline-none placeholder:text-zinc-400"
                  disabled={isPending}
                  onChange={(e) => setTagInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" || e.key === ",") {
                      e.preventDefault()
                      addTag()
                    }
                    if (e.key === "Backspace" && !tagInput && tags.length) {
                      setTags(tags.slice(0, -1))
                    }
                  }}
                  placeholder={tags.length === 0 ? detail.tagInputPlaceholder : ""}
                  value={tagInput}
                />
              </div>
            </div>

            {/* Memo */}
            <div>
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{detail.memoLabel}</p>
              <Textarea
                className="min-h-[72px] resize-none rounded-lg border-zinc-200 text-sm"
                disabled={isPending}
                maxLength={500}
                onChange={(e) => setNote(e.target.value)}
                placeholder={detail.memoPlaceholder}
                value={note}
              />
            </div>

            {/* Hero section */}
            <div className="rounded-lg border border-zinc-200 p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{detail.heroSectionTitle}</p>
              {asset.isHero ? (
                <p className="flex items-center gap-1.5 text-sm font-medium text-emerald-700">
                  <Star className="h-3.5 w-3.5 fill-current" />
                  {detail.heroActive}
                </p>
              ) : (
                <Button
                  className="h-8 w-full rounded-lg border-amber-200 bg-amber-50 px-3 text-sm text-amber-700 shadow-none hover:bg-amber-100"
                  disabled={isPending}
                  onClick={handleSetHero}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Star className="h-3.5 w-3.5" />
                  {detail.heroSet}
                </Button>
              )}
            </div>

            {/* Review actions */}
            <div className="rounded-lg border border-zinc-200 p-3">
              <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{detail.reviewActionsTitle}</p>
              <Button
                asChild
                className="h-8 w-full justify-start rounded-lg border-zinc-200 bg-white px-3 text-sm text-zinc-700 shadow-none hover:bg-zinc-50"
                size="sm"
                variant="outline"
              >
                <Link href={`/orders/${orderNo}/review`}>
                  <ClipboardCheck className="h-3.5 w-3.5 text-zinc-400" />
                  {detail.gotoReviewQueue}
                </Link>
              </Button>
            </div>

            {/* Save / Reset */}
            <div className="flex gap-2">
              <Button
                className="flex-1 rounded-lg bg-indigo-600 px-3 text-sm text-white hover:bg-indigo-700"
                disabled={!isDirty || isPending}
                onClick={handleSave}
                size="sm"
                type="button"
              >
                <Save className="h-3.5 w-3.5" />
                {detail.saveMeta}
              </Button>
              <Button
                className="rounded-lg border-zinc-200 bg-white px-3 text-sm text-zinc-600 shadow-none hover:bg-zinc-50"
                disabled={!isDirty || isPending}
                onClick={() => {
                  setRole(asset.assetRole)
                  setTags(asset.tags)
                  setNote(asset.note)
                }}
                size="sm"
                type="button"
                variant="outline"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                {detail.reset}
              </Button>
            </div>
          </>
        )}

        {tab === "meta" && (
          <div className="space-y-2">
            {[
              { label: detail.metaRows.filename, value: asset.filename },
              { label: detail.metaRows.mimeType, value: asset.mimeType ?? "—" },
              { label: detail.metaRows.fileSize, value: fmtBytes(asset.fileSizeBytes) },
              {
                label: detail.metaRows.resolution,
                value: asset.width && asset.height ? `${asset.width} × ${asset.height} px` : "—",
              },
              { label: detail.metaRows.uploadedAt, value: fmtDate(asset.uploadedAt || asset.uploadDate) },
              { label: detail.metaRows.uploadedBy, value: asset.uploadedBy ?? "—" },
              { label: detail.metaRows.reviewedAt, value: fmtDate(asset.reviewedAt) },
              { label: detail.metaRows.reviewedBy, value: asset.reviewedBy ?? "—" },
            ].map(({ label, value }) => (
              <div key={label} className="flex items-start justify-between gap-4 py-1 text-sm">
                <span className="shrink-0 text-zinc-400">{label}</span>
                <span className="break-all text-right text-xs font-medium text-zinc-800">{value}</span>
              </div>
            ))}
          </div>
        )}

        {tab === "history" && (
          <div className="space-y-3">
            {auditLogs.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-8 text-center">
                <Info className="mb-3 h-8 w-8 text-zinc-200" />
                <p className="text-sm text-zinc-500">{detail.historyEmpty}</p>
              </div>
            ) : (
              <div className="max-h-64 space-y-2 overflow-y-auto pr-1">
                {auditLogs.map((entry) => (
                  <div key={entry.id} className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2">
                    <div className="flex items-center justify-between gap-3">
                      <p className="truncate text-xs font-semibold text-zinc-800">
                        {entry.eventName ?? entry.type}
                      </p>
                      <span className="shrink-0 text-[10px] text-zinc-400">{entry.timestamp}</span>
                    </div>
                    {entry.details && <p className="mt-1 text-xs leading-5 text-zinc-500">{entry.details}</p>}
                  </div>
                ))}
              </div>
            )}
            <Button
              asChild
              className="h-8 w-full rounded-lg border-zinc-200 bg-white text-xs text-zinc-600 shadow-none hover:bg-zinc-50"
              size="sm"
              variant="outline"
            >
              <Link href={`/orders/${orderNo}/activity?entryType=asset`}>{detail.openLog}</Link>
            </Button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Main client component ────────────────────────────────────────

interface AssetStudioClientProps {
  data: AssetStudioData
}

export function AssetStudioClient({ data }: AssetStudioClientProps) {
  useRealtimeRefresh("image_assets", `order_id=eq.${data.order.id}`)
  const { toast } = useToast()
  const { messages } = useLocale()
  const studio = messages.workspace.studio
  const detailRoles = studio.detail.roles
  const detailBadges = studio.detail.reviewBadge
  const [assets, setAssets] = useState<ImageAsset[]>(data.assets)
  const [assetAuditLogs, setAssetAuditLogs] = useState<AuditLogEntry[]>(data.assetAuditLogs)
  const [selectedId, setSelectedId] = useState<string | null>(data.assets[0]?.id ?? null)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set())
  const [filter, setFilter] = useState<FilterKey>("all")
  const [batchRole, setBatchRole] = useState<AssetRole>("detail")
  const [batchTagInput, setBatchTagInput] = useState("")
  const [isBatchPending, startBatchTransition] = useTransition()

  const reviewBadgeCls = {
    pending: "bg-amber-50 text-amber-700",
    approved: "bg-emerald-50 text-emerald-700",
    needs_update: "bg-amber-50 text-amber-700",
    rejected: "bg-rose-50 text-rose-700",
  } as const

  const stats = useMemo(
    () => ({
      total: assets.length,
      hero: assets.filter((a) => a.isHero).length,
      pending: assets.filter((a) => a.reviewStatus === "pending").length,
      needsUpdate: assets.filter((a) => a.reviewStatus === "needs_update").length,
      rejected: assets.filter((a) => a.reviewStatus === "rejected").length,
    }),
    [assets],
  )

  const alertCount = stats.needsUpdate + (stats.total > 0 && stats.hero === 0 ? 1 : 0)

  const filteredAssets = useMemo(() => {
    switch (filter) {
      case "hero":
        return assets.filter((a) => a.isHero)
      case "pending":
        return assets.filter((a) => a.reviewStatus === "pending")
      case "rejected":
        return assets.filter((a) => a.reviewStatus === "rejected")
      default:
        return assets
    }
  }, [assets, filter])

  const selectedAsset = selectedId ? (assets.find((a) => a.id === selectedId) ?? null) : null
  const selectedAssetLogs = selectedAsset
    ? assetAuditLogs.filter((entry) => entry.entityId === selectedAsset.id)
    : []

  const handleUploaded = ({
    asset,
  }: {
    asset: ImageAsset
    auditLogEntry: AuditLogEntry
    assetStatus: Order["assetStatus"]
  }) => {
    setAssets((cur) => [asset, ...cur])
    setSelectedId(asset.id)
  }

  const handleUpdated = ({
    asset,
    auditLogEntry,
  }: {
    asset: ImageAsset
    auditLogEntry: AuditLogEntry
    assetStatus: Order["assetStatus"]
  }) => {
    setAssets((cur) =>
      cur.map((a) => {
        if (a.id === asset.id) return asset
        return asset.isHero && a.isHero ? { ...a, isHero: false } : a
      }),
    )
    setSelectedId(asset.id)
    setAssetAuditLogs((cur) => [{ ...auditLogEntry, entityId: asset.id, entityType: "image_asset" }, ...cur])
  }

  const handleBatchUpdate = (mode: "role" | "addTags" | "removeTags" | "review") => {
    const assetIds = Array.from(selectedIds)
    if (assetIds.length === 0 || isBatchPending) return
    const tags = batchTagInput
      .split(/[,\s]+/)
      .map((tag) => tag.trim())
      .filter(Boolean)

    if ((mode === "addTags" || mode === "removeTags") && tags.length === 0) {
      toast({ title: studio.batch.toasts.requireTags, variant: "destructive" })
      return
    }

    startBatchTransition(async () => {
      const result = await batchUpdateImageAssets({
        assetIds,
        assetRole: mode === "role" ? batchRole : null,
        addTags: mode === "addTags" ? tags : [],
        removeTags: mode === "removeTags" ? tags : [],
        sendToReview: mode === "review",
      })

      if (!result.success) {
        toast({ title: studio.batch.toasts.failed, description: result.error, variant: "destructive" })
        return
      }

      const updatedById = new Map(result.data.assets.map((asset) => [asset.id, asset]))
      setAssets((cur) => cur.map((asset) => updatedById.get(asset.id) ?? asset))
      setSelectedIds(new Set())
      setBatchTagInput("")
      toast({
        title: studio.batch.toasts.success,
        description: studio.batch.toasts.successDescription(result.data.updatedCount),
      })
    })
  }

  const handleExport = () => {
    if (isBatchPending) return
    startBatchTransition(async () => {
      const result = await exportAssetStudioCsv(data.order.orderNo, { filter })
      if (!result.success) {
        toast({ title: studio.toasts.exportFailed, description: result.error, variant: "destructive" })
        return
      }

      downloadCsv(result.data.filename, result.data.content)
      toast({
        title: studio.toasts.exportSuccess,
        description: studio.toasts.exportRowCount(result.data.rowCount, result.data.truncated ?? false),
      })
    })
  }

  const toggleCheck = (id: string, e: React.MouseEvent) => {
    e.stopPropagation()
    setSelectedIds((cur) => {
      const next = new Set(cur)
      if (next.has(id)) next.delete(id)
      else next.add(id)
      return next
    })
  }

  const filterTabs: Array<{ key: FilterKey; label: string; count: number }> = [
    { key: "all", label: studio.filterTabs.all, count: stats.total },
    { key: "hero", label: studio.filterTabs.hero, count: stats.hero },
    { key: "pending", label: studio.filterTabs.pending, count: stats.pending },
    { key: "rejected", label: studio.filterTabs.rejected, count: stats.rejected },
  ]

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_22rem]">
      {/* ── LEFT COLUMN ── */}
      <div className="space-y-4">
        <div className="ops-panel flex flex-wrap items-center justify-between gap-2 px-4 py-3">
          <SavedViewControls
            className="min-w-0"
            currentFilters={{ filter }}
            onApply={(filters) => {
              const next = filters.filter
              if (next === "all" || next === "hero" || next === "pending" || next === "rejected") {
                setFilter(next)
              }
            }}
            orderNo={data.order.orderNo}
            savedViews={data.savedViews}
            scope="asset_studio"
          />
          <Button
            className="h-8 rounded-lg border-zinc-200 bg-white px-2.5 text-xs text-zinc-600 shadow-none hover:bg-zinc-50"
            disabled={isBatchPending}
            onClick={handleExport}
            size="sm"
            type="button"
            variant="outline"
          >
            <Download className="h-3.5 w-3.5" />
            {messages.workspace.csv.label}
          </Button>
        </div>

        {/* Stats bar */}
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="ops-panel p-3">
            <p className="ops-kicker text-[10px]">{studio.stats.totalAssets}</p>
            <p className="mt-1 text-2xl font-semibold text-zinc-900">{stats.total}</p>
            <p className="text-[11px] text-zinc-400">{studio.stats.filesUnit}</p>
          </div>
          <div className="ops-panel p-3">
            <p className="ops-kicker text-[10px]">{studio.stats.heroAssigned}</p>
            <p className="mt-1 text-2xl font-semibold text-zinc-900">{stats.hero} / 1</p>
            <p className="text-[11px] text-zinc-400">{studio.stats.heroNote}</p>
          </div>
          <div className="ops-panel p-3">
            <p className="ops-kicker text-[10px]">{studio.stats.pending}</p>
            <p className={cn("mt-1 text-2xl font-semibold", stats.pending > 0 ? "text-amber-600" : "text-zinc-900")}>
              {stats.pending}
            </p>
            <p className="text-[11px] text-zinc-400">{studio.stats.items}</p>
          </div>
          <div className="ops-panel p-3">
            <p className="ops-kicker text-[10px]">{studio.stats.rejected}</p>
            <p className={cn("mt-1 text-2xl font-semibold", stats.rejected > 0 ? "text-rose-600" : "text-zinc-900")}>
              {stats.rejected}
            </p>
            <p className="text-[11px] text-zinc-400">{studio.stats.items}</p>
          </div>
          <div className={cn("ops-panel p-3", alertCount > 0 && "border-amber-200 bg-amber-50")}>
            <p className="ops-kicker text-[10px]">{studio.stats.alerts}</p>
            <p
              className={cn(
                "mt-1 flex items-center gap-1 text-2xl font-semibold",
                alertCount > 0 ? "text-amber-700" : "text-zinc-900",
              )}
            >
              {alertCount > 0 && <AlertTriangle className="h-5 w-5" />}
              {alertCount}
            </p>
            <p className={cn("text-[11px]", alertCount > 0 ? "text-amber-600" : "text-zinc-400")}>{studio.stats.requiresAttention}</p>
          </div>
        </div>

        {/* Grid panel */}
        <div className="ops-panel overflow-hidden">
          {/* Filter tabs + upload button */}
          <div className="flex items-center border-b border-zinc-100">
            <div className="flex flex-1 items-end">
              {filterTabs.map(({ key, label, count }) => (
                <button
                  key={key}
                  className={cn(
                    "-mb-px px-4 py-2.5 text-sm font-medium transition-colors",
                    filter === key
                      ? "border-b-2 border-indigo-600 text-indigo-700"
                      : "text-zinc-500 hover:text-zinc-700",
                  )}
                  onClick={() => setFilter(key)}
                  type="button"
                >
                  {label}
                  <span
                    className={cn(
                      "ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                      filter === key ? "bg-indigo-100 text-indigo-700" : "bg-zinc-100 text-zinc-500",
                    )}
                  >
                    {count}
                  </span>
                </button>
              ))}
            </div>
            <div className="shrink-0 px-3">
              <AssetUploadDialog orderId={data.order.id} onUploaded={handleUploaded} />
            </div>
          </div>

          {/* Batch action bar */}
          {selectedIds.size > 0 && (
            <div className="flex flex-wrap items-center gap-2 border-b border-indigo-100 bg-indigo-50 px-4 py-2">
              <span className="text-sm font-medium text-indigo-700">{studio.batch.selectedCount(selectedIds.size)}</span>
              <button
                className="flex items-center gap-1 rounded-md px-2 py-1 text-xs text-indigo-600 hover:bg-indigo-100"
                disabled={isBatchPending}
                onClick={() => setSelectedIds(new Set())}
                type="button"
              >
                <X className="h-3 w-3" />
                {studio.batch.clear}
              </button>
              <div className="ml-auto flex flex-wrap items-center gap-1.5">
                <select
                  className="h-8 rounded-lg border border-indigo-100 bg-white px-2 text-xs text-zinc-600 outline-none focus:ring-1 focus:ring-indigo-300"
                  disabled={isBatchPending}
                  onChange={(event) => setBatchRole(event.target.value as AssetRole)}
                  value={batchRole}
                >
                  <option value="detail">{studio.batch.roleOptions.detail}</option>
                  <option value="lifestyle">{studio.batch.roleOptions.lifestyle}</option>
                  <option value="reference">{studio.batch.roleOptions.reference}</option>
                </select>
                <Button
                  className="h-8 rounded-lg bg-white px-2.5 text-xs text-indigo-700 shadow-none"
                  disabled={isBatchPending}
                  onClick={() => handleBatchUpdate("role")}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {studio.batch.setRole}
                </Button>
                <input
                  className="h-8 w-36 rounded-lg border border-indigo-100 bg-white px-2 text-xs text-zinc-600 outline-none focus:ring-1 focus:ring-indigo-300"
                  disabled={isBatchPending}
                  onChange={(event) => setBatchTagInput(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") handleBatchUpdate("addTags")
                  }}
                  placeholder={studio.batch.tagPlaceholder}
                  value={batchTagInput}
                />
                <Button
                  className="h-8 rounded-lg bg-white px-2.5 text-xs text-indigo-700 shadow-none"
                  disabled={isBatchPending}
                  onClick={() => handleBatchUpdate("addTags")}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {studio.batch.addTags}
                </Button>
                <Button
                  className="h-8 rounded-lg bg-white px-2.5 text-xs text-zinc-600 shadow-none"
                  disabled={isBatchPending}
                  onClick={() => handleBatchUpdate("removeTags")}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  {studio.batch.removeTags}
                </Button>
                <Button
                  className="h-8 rounded-lg bg-indigo-600 px-2.5 text-xs text-white shadow-none hover:bg-indigo-700"
                  disabled={isBatchPending}
                  onClick={() => handleBatchUpdate("review")}
                  size="sm"
                  type="button"
                >
                  <Send className="h-3.5 w-3.5" />
                  {studio.batch.sendToReview}
                </Button>
              </div>
            </div>
          )}

          {/* Asset grid */}
          <div className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-3">
            {filteredAssets.map((asset) => {
              const reviewBadgeLabel = detailBadges[asset.reviewStatus] ?? detailBadges.pending
              const reviewBadgeCl = reviewBadgeCls[asset.reviewStatus] ?? reviewBadgeCls.pending
              const isSelected = selectedId === asset.id
              const isChecked = selectedIds.has(asset.id)

              return (
                <div
                  key={asset.id}
                  className={cn(
                    "group relative cursor-pointer overflow-hidden rounded-xl border bg-white transition",
                    isSelected
                      ? "border-indigo-400 shadow-[0_0_0_2px_rgba(99,102,241,0.18)]"
                      : "border-zinc-200 hover:border-zinc-300",
                  )}
                  onClick={() => setSelectedId(asset.id)}
                >
                  {/* Checkbox */}
                  <button
                    className={cn(
                      "absolute left-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded border-2 bg-white transition",
                      isChecked
                        ? "border-indigo-600 bg-indigo-600"
                        : "border-zinc-300 opacity-0 group-hover:opacity-100",
                    )}
                    onClick={(e) => toggleCheck(asset.id, e)}
                    type="button"
                  >
                    {isChecked && <Check className="h-3 w-3 text-white" />}
                  </button>

                  {/* Hero star */}
                  {asset.isHero && (
                    <div className="absolute right-2 top-2 z-10 flex h-5 w-5 items-center justify-center rounded-full bg-amber-400 text-white">
                      <Star className="h-3 w-3 fill-current" />
                    </div>
                  )}

                  {/* Thumbnail */}
                  <div className="aspect-square overflow-hidden bg-zinc-100">
                    <Image
                      alt={asset.filename}
                      className="h-full w-full object-cover transition group-hover:scale-105"
                      height={160}
                      src={asset.url || "/placeholder.svg"}
                      unoptimized
                      width={160}
                    />
                  </div>

                  {/* Card info */}
                  <div className="p-2">
                    <p className="truncate text-xs font-medium text-zinc-800">{asset.filename}</p>
                    <div className="mt-1 flex flex-wrap gap-1">
                      <span className="rounded-full bg-zinc-100 px-1.5 py-0.5 text-[10px] text-zinc-600">
                        {detailRoles[asset.assetRole]}
                      </span>
                      <span className={cn("rounded-full px-1.5 py-0.5 text-[10px]", reviewBadgeCl)}>
                        {reviewBadgeLabel}
                      </span>
                    </div>
                    {asset.fileSizeBytes && (
                      <p className="mt-0.5 text-[10px] text-zinc-400">{fmtBytes(asset.fileSizeBytes)}</p>
                    )}
                  </div>
                </div>
              )
            })}

            {/* Upload dropzone */}
            <div className="flex aspect-square flex-col items-center justify-center rounded-xl border-2 border-dashed border-zinc-200 bg-zinc-50 p-3 text-center transition hover:border-zinc-300">
              <Upload className="mb-2 h-5 w-5 text-zinc-300" />
              <p className="text-[11px] leading-tight text-zinc-400">{studio.grid.dropzone}</p>
              <p className="mt-1 text-[10px] text-zinc-300">{studio.grid.dropzoneHint}</p>
            </div>

            {/* Empty filter state */}
            {filteredAssets.length === 0 && filter !== "all" && (
              <div className="col-span-full flex flex-col items-center justify-center py-12 text-center">
                <ImageIcon className="mb-2 h-8 w-8 text-zinc-200" />
                <p className="text-sm text-zinc-400">{studio.grid.empty}</p>
              </div>
            )}
          </div>

          {/* Footer hint */}
          <div className="flex items-center gap-2 border-t border-zinc-100 bg-zinc-50 px-4 py-2.5">
            <Info className="h-3.5 w-3.5 shrink-0 text-zinc-400" />
            <p className="text-xs text-zinc-500">{studio.heroRecommendation}</p>
          </div>
        </div>
      </div>

      {/* ── RIGHT PANEL ── */}
      <aside className="xl:sticky xl:top-4 xl:self-start">
        {selectedAsset ? (
          <AssetDetailPanel
            key={selectedAsset.id}
            allAssets={filteredAssets}
            asset={selectedAsset}
            auditLogs={selectedAssetLogs}
            orderNo={data.order.orderNo}
            studio={studio}
            onNavigate={setSelectedId}
            onUpdated={handleUpdated}
          />
        ) : (
          <div className="ops-panel flex min-h-80 flex-col items-center justify-center gap-3 p-8 text-center">
            <ImageIcon className="h-10 w-10 text-zinc-200" />
            <p className="text-sm font-medium text-zinc-700">{studio.emptyDetail.title}</p>
            <p className="text-xs leading-5 text-zinc-400">{studio.emptyDetail.helper}</p>
          </div>
        )}
      </aside>
    </div>
  )
}
