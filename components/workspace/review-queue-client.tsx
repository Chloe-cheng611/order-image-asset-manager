"use client"

import Image from "next/image"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useState, useTransition } from "react"
import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  CirclePause,
  Plus,
  RotateCcw,
  Search,
  Trash2,
  XCircle,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { useRealtimeRefresh } from "@/hooks/use-realtime-refresh"
import {
  createRejectionReasonTemplate,
  deactivateRejectionReasonTemplate,
  saveReviewDraft,
  submitAssetReview,
} from "@/lib/actions"
import { canReview, ROLE_LABELS as PROFILE_ROLE_LABELS } from "@/lib/permissions"
import { cn } from "@/lib/utils"
import type { AssetReviewJudgment, ImageAsset, ProfileRole, RejectionReason, ReviewDraft, ReviewQueueData } from "@/lib/types"

// ── constants ────────────────────────────────────────────────────

type ListFilter = "all" | "pending" | "needs_update" | "approved" | "rejected"

const ROLE_LABELS: Record<string, string> = {
  hero: "メイン画像",
  detail: "詳細画像",
  lifestyle: "利用シーン",
  reference: "参考画像",
}

const REVIEW_BADGE: Record<ImageAsset["reviewStatus"], { label: string; cls: string }> = {
  pending: { label: "レビュー待ち", cls: "bg-amber-50 text-amber-700" },
  approved: { label: "承認済み", cls: "bg-emerald-50 text-emerald-700" },
  needs_update: { label: "差戻し", cls: "bg-amber-50 text-amber-700" },
  rejected: { label: "却下", cls: "bg-rose-50 text-rose-700" },
}

const JUDGMENT_META: Record<
  AssetReviewJudgment,
  { label: string; icon: typeof CheckCircle2; activeCls: string; idleCls: string }
> = {
  approved: {
    label: "承認する",
    icon: CheckCircle2,
    activeCls: "border-emerald-400 bg-emerald-500 text-white",
    idleCls: "border-zinc-200 bg-white text-zinc-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700",
  },
  needs_update: {
    label: "差戻し",
    icon: AlertTriangle,
    activeCls: "border-amber-400 bg-amber-500 text-white",
    idleCls: "border-zinc-200 bg-white text-zinc-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700",
  },
  rejected: {
    label: "却下",
    icon: XCircle,
    activeCls: "border-rose-400 bg-rose-500 text-white",
    idleCls: "border-zinc-200 bg-white text-zinc-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700",
  },
  on_hold: {
    label: "保留",
    icon: CirclePause,
    activeCls: "border-zinc-400 bg-zinc-600 text-white",
    idleCls: "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-100",
  },
}

// ── helpers ──────────────────────────────────────────────────────

function fmtRelative(d?: string | null): string {
  if (!d) return "—"
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return "—"
  const diff = Date.now() - dt.getTime()
  const minutes = Math.floor(diff / 60000)
  if (minutes < 1) return "今"
  if (minutes < 60) return `${minutes}分前`
  const hours = Math.floor(minutes / 60)
  if (hours < 24) return `${hours}時間前`
  return `${Math.floor(hours / 24)}日前`
}

function fmtDate(d?: string | null): string {
  if (!d) return "—"
  const dt = new Date(d)
  if (Number.isNaN(dt.getTime())) return "—"
  return `${dt.getFullYear()}/${String(dt.getMonth() + 1).padStart(2, "0")}/${String(dt.getDate()).padStart(2, "0")} ${String(dt.getHours()).padStart(2, "0")}:${String(dt.getMinutes()).padStart(2, "0")}`
}

function fmtBytes(bytes?: number | null): string {
  if (!bytes) return "—"
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(0)} KB`
  return `${bytes} B`
}

function makeReviewHref(
  orderNo: string,
  current: ReviewQueueData["filters"],
  next: Partial<ReviewQueueData["filters"]> & { page?: number },
) {
  const query = new URLSearchParams()
  const merged = { ...current, ...next }

  if (merged.query) query.set("q", merged.query)
  if (merged.status && merged.status !== "all") query.set("status", merged.status)
  if (merged.assetRole && merged.assetRole !== "all") query.set("assetRole", merged.assetRole)
  if (next.page && next.page > 1) query.set("page", String(next.page))

  const suffix = query.toString()
  return suffix ? `/orders/${orderNo}/review?${suffix}` : `/orders/${orderNo}/review`
}

// ── main component ───────────────────────────────────────────────

interface ReviewQueueClientProps {
  data: ReviewQueueData
  userRole: ProfileRole
}

export function ReviewQueueClient({ data, userRole }: ReviewQueueClientProps) {
  const router = useRouter()
  const { toast } = useToast()
  const [assets, setAssets] = useState<ImageAsset[]>(data.assets)
  const [rejectionReasons, setRejectionReasons] = useState<RejectionReason[]>(data.rejectionReasons)
  const [reviewDrafts, setReviewDrafts] = useState<ReviewDraft[]>(data.reviewDrafts)
  useRealtimeRefresh("image_assets", `order_id=eq.${data.order.id}`)
  const [selectedId, setSelectedId] = useState<string | null>(data.assets[0]?.id ?? null)
  const [search, setSearch] = useState(data.filters.query)
  const [pendingJudgment, setPendingJudgment] = useState<AssetReviewJudgment | null>(null)
  const [reasonId, setReasonId] = useState("")
  const [commentText, setCommentText] = useState("")
  const [templateName, setTemplateName] = useState("")
  const [templateSeverity, setTemplateSeverity] = useState<RejectionReason["severity"]>("major")
  const [isPending, startTransition] = useTransition()

  // ── computed ──
  const stats = data.stats
  const listFilter = data.filters.status as ListFilter
  const roleFilter = data.filters.assetRole

  const alertCount = stats.needsUpdate + stats.rejected

  const totalPages = Math.max(1, Math.ceil(data.total / data.pageSize))
  const pagedAssets = assets

  const selectedAsset = selectedId ? (assets.find((a) => a.id === selectedId) ?? null) : null
  const selectedDraft = selectedId ? reviewDrafts.find((draft) => draft.assetId === selectedId) ?? null : null
  const selectedReason = reasonId ? rejectionReasons.find((reason) => reason.id === reasonId) ?? null : null
  const selectedIdx = assets.findIndex((a) => a.id === selectedId)
  const prevAsset = selectedIdx > 0 ? assets[selectedIdx - 1] : null
  const nextAsset = selectedIdx < assets.length - 1 ? assets[selectedIdx + 1] : null

  const progress = useMemo(() => {
    return {
      total: data.progress.total,
      done: data.progress.done,
      pct: data.progress.total ? Math.round((data.progress.done / data.progress.total) * 100) : 0,
      byRole: data.progress.byRole
        .map((counts) => ({
          role: counts.assetRole,
          total: counts.total,
          done: counts.done,
          pct: counts.total ? Math.round((counts.done / counts.total) * 100) : 0,
        }))
        .sort((a, b) => b.total - a.total),
    }
  }, [data.progress])

  const canAct = canReview(userRole)
  const needsReason = pendingJudgment === "needs_update" || pendingJudgment === "rejected"
  const canSubmit =
    canAct &&
    pendingJudgment !== null &&
    selectedAsset !== null &&
    !isPending &&
    (!needsReason || Boolean(reasonId) || Boolean(commentText.trim()))

  useEffect(() => {
    if (!selectedDraft) {
      setPendingJudgment(null)
      setReasonId("")
      setCommentText("")
      return
    }

    setPendingJudgment(selectedDraft.judgment ?? null)
    setReasonId(selectedDraft.reasonId ?? "")
    setCommentText(selectedDraft.commentText ?? selectedDraft.reasonText ?? "")
  }, [selectedDraft])

  // ── handlers ──
  const resetFilters = () => {
    setSearch("")
    router.push(`/orders/${data.order.orderNo}/review`)
  }

  const handleSelectFilter = (filter: ListFilter) => {
    router.push(makeReviewHref(data.order.orderNo, data.filters, { status: filter, page: 1 }))
  }

  const handleExecute = () => {
    if (!selectedAsset || !pendingJudgment || isPending) return
    const judgment = pendingJudgment

    if ((judgment === "needs_update" || judgment === "rejected") && !reasonId && !commentText.trim()) {
      toast({
        title: "理由が必要です",
        description: "差戻し・却下には理由テンプレートの選択またはコメントの入力が必要です。",
        variant: "destructive",
      })
      return
    }

    startTransition(async () => {
      const result = await submitAssetReview({
        assetId: selectedAsset.id,
        judgment,
        reasonId: reasonId || null,
        commentText: commentText.trim() || null,
      })

      if (!result.success) {
        toast({ title: "レビューの送信に失敗しました", description: result.error, variant: "destructive" })
        return
      }

      setAssets((cur) => cur.map((a) => (a.id === result.data.asset.id ? result.data.asset : a)))

      // auto-advance to next pending
      const nextPending = assets.find((a) => a.id !== selectedAsset.id && a.reviewStatus === "pending")
      if (nextPending) setSelectedId(nextPending.id)

      setPendingJudgment(null)
      setReasonId("")
      setCommentText("")
      setReviewDrafts((cur) => cur.filter((draft) => draft.assetId !== selectedAsset.id))

      toast({
        title: "判定を記録しました",
        description: `${result.data.asset.filename} → ${JUDGMENT_META[judgment].label}`,
      })
      router.refresh()
    })
  }

  const handleSaveDraft = () => {
    if (!selectedAsset || isPending || !canAct) return
    startTransition(async () => {
      const result = await saveReviewDraft({
        assetId: selectedAsset.id,
        judgment: pendingJudgment,
        reasonId: reasonId || null,
        commentText: commentText.trim() || null,
      })

      if (!result.success) {
        toast({ title: "下書きを保存できませんでした", description: result.error, variant: "destructive" })
        return
      }

      const draft: ReviewDraft = {
        id: result.data.draftId,
        assetId: selectedAsset.id,
        orderId: data.order.id,
        reviewerId: "",
        judgment: pendingJudgment,
        reasonId: reasonId || null,
        reasonText: null,
        commentText: commentText.trim() || null,
        updatedAt: new Date().toISOString(),
      }
      setReviewDrafts((cur) => [draft, ...cur.filter((item) => item.assetId !== selectedAsset.id)])
      toast({ title: "下書きを保存しました", description: selectedAsset.filename })
    })
  }

  const handleCreateTemplate = () => {
    if (!templateName.trim() || isPending || !canAct) return
    startTransition(async () => {
      const result = await createRejectionReasonTemplate({
        labelJa: templateName.trim(),
        severity: templateSeverity,
      })

      if (!result.success) {
        toast({ title: "テンプレートを作成できませんでした", description: result.error, variant: "destructive" })
        return
      }

      setRejectionReasons((cur) => [...cur, result.data.reason].sort((a, b) => a.displayOrder - b.displayOrder))
      setReasonId(result.data.reason.id)
      setTemplateName("")
      toast({ title: "テンプレートを追加しました", description: result.data.reason.labelJa })
    })
  }

  const handleDeactivateTemplate = () => {
    if (!selectedReason || selectedReason.isSystem || isPending || !canAct) return
    startTransition(async () => {
      const result = await deactivateRejectionReasonTemplate(selectedReason.id)
      if (!result.success) {
        toast({ title: "テンプレートを削除できませんでした", description: result.error, variant: "destructive" })
        return
      }
      setRejectionReasons((cur) => cur.filter((reason) => reason.id !== selectedReason.id))
      setReasonId("")
      toast({ title: "テンプレートを削除しました" })
    })
  }

  // ── filter tabs ──
  const filterTabs: Array<{ key: ListFilter; label: string; count: number }> = [
    { key: "all", label: "すべて", count: stats.total },
    { key: "pending", label: "レビュー待ち", count: stats.pending },
    { key: "needs_update", label: "差戻し", count: stats.needsUpdate },
    { key: "approved", label: "承認済み", count: stats.approved },
    { key: "rejected", label: "却下", count: stats.rejected },
  ]

  return (
    <div className="space-y-4">
      {/* ── Search / filter bar ── */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <Input
            className="h-9 rounded-lg border-zinc-200 pl-8 text-sm"
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                router.push(makeReviewHref(data.order.orderNo, data.filters, { query: search.trim(), page: 1 }))
              }
            }}
            placeholder="ファイル名・タグで検索"
            value={search}
          />
        </div>

        <Select
          onValueChange={(v) => handleSelectFilter(v as ListFilter)}
          value={listFilter}
        >
          <SelectTrigger className="h-9 w-[160px] rounded-lg border-zinc-200 text-sm">
            <SelectValue placeholder="ステータス" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">ステータス: すべて</SelectItem>
            <SelectItem value="pending">レビュー待ち</SelectItem>
            <SelectItem value="needs_update">差戻し</SelectItem>
            <SelectItem value="approved">承認済み</SelectItem>
            <SelectItem value="rejected">却下</SelectItem>
          </SelectContent>
        </Select>

        <Select
          onValueChange={(v) =>
            router.push(makeReviewHref(data.order.orderNo, data.filters, { assetRole: v as ReviewQueueData["filters"]["assetRole"], page: 1 }))
          }
          value={roleFilter}
        >
          <SelectTrigger className="h-9 w-[180px] rounded-lg border-zinc-200 text-sm">
            <SelectValue placeholder="アセットタイプ" />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">アセットタイプ: すべて</SelectItem>
            {Object.entries(ROLE_LABELS).map(([key, label]) => (
              <SelectItem key={key} value={key}>
                {label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          className="ml-auto h-9 rounded-lg border-zinc-200 bg-white px-3 text-sm text-zinc-600 shadow-none hover:bg-zinc-50"
          onClick={resetFilters}
          size="sm"
          variant="outline"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          リセット
        </Button>
        <Button
          className="h-9 rounded-lg bg-indigo-600 px-3 text-sm text-white shadow-none hover:bg-indigo-700"
          onClick={() => router.push(makeReviewHref(data.order.orderNo, data.filters, { query: search.trim(), page: 1 }))}
          size="sm"
          type="button"
        >
          <Search className="h-3.5 w-3.5" />
          検索
        </Button>
      </div>

      {/* ── Status summary ── */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {[
          { label: "レビュー待ち", value: stats.pending, valueCls: stats.pending > 0 ? "text-amber-600" : "text-zinc-900" },
          { label: "差戻し", value: stats.needsUpdate, valueCls: stats.needsUpdate > 0 ? "text-amber-600" : "text-zinc-900" },
          { label: "承認済み", value: stats.approved, valueCls: "text-emerald-600" },
          { label: "却下", value: stats.rejected, valueCls: stats.rejected > 0 ? "text-rose-600" : "text-zinc-900" },
          {
            label: "警告",
            value: alertCount,
            valueCls: alertCount > 0 ? "text-amber-700" : "text-zinc-900",
            warn: alertCount > 0,
          },
        ].map(({ label, value, valueCls, warn }) => (
          <div key={label} className={cn("ops-panel p-3", warn && "border-amber-200 bg-amber-50")}>
            <p className="ops-kicker text-[10px]">{label}</p>
            <div className="mt-1 flex items-center gap-1">
              {warn && value > 0 && <AlertTriangle className="h-4 w-4 text-amber-500" />}
              <p className={cn("text-2xl font-semibold", valueCls)}>{value}</p>
            </div>
            <p className={cn("text-[11px]", warn && value > 0 ? "text-amber-600" : "text-zinc-400")}>アイテム</p>
          </div>
        ))}
      </div>

      {/* ── 3-column layout ── */}
      <div className="grid gap-4 xl:grid-cols-[22rem_minmax(0,1fr)_20rem]">
        {/* LEFT: asset list */}
        <section
          className="ops-panel flex flex-col overflow-hidden"
          style={{ maxHeight: "calc(100vh - 26rem)" }}
        >
          {/* Filter tabs */}
          <div className="flex shrink-0 border-b border-zinc-100">
            {filterTabs.map(({ key, label, count }) => (
              <Link
                key={key}
                className={cn(
                  "px-3 py-2.5 text-xs font-medium transition-colors",
                  listFilter === key
                    ? "border-b-2 border-indigo-600 text-indigo-700"
                    : "text-zinc-500 hover:text-zinc-700",
                )}
                href={makeReviewHref(data.order.orderNo, data.filters, { status: key, page: 1 })}
              >
                {label}
                <span
                  className={cn(
                    "ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold",
                    listFilter === key ? "bg-indigo-100 text-indigo-700" : "bg-zinc-100 text-zinc-500",
                  )}
                >
                  {count}
                </span>
              </Link>
            ))}
          </div>

          {/* Sort row */}
          <div className="shrink-0 border-b border-zinc-100 px-4 py-2">
            <p className="text-[11px] text-zinc-400">並べ替え: 更新日時（新しい順）</p>
          </div>

          {/* Asset rows */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {pagedAssets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm text-zinc-400">該当するアセットはありません。</p>
              </div>
            ) : (
              <div className="divide-y divide-zinc-50">
                {pagedAssets.map((asset) => {
                  const badge = REVIEW_BADGE[asset.reviewStatus] ?? REVIEW_BADGE.pending
                  return (
                    <button
                      key={asset.id}
                      className={cn(
                        "flex w-full gap-3 px-3 py-3 text-left transition",
                        selectedId === asset.id ? "bg-indigo-50" : "hover:bg-zinc-50",
                      )}
                      onClick={() => setSelectedId(asset.id)}
                      type="button"
                    >
                      <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-lg bg-zinc-100">
                        <Image
                          alt={asset.filename}
                          className="object-cover"
                          fill
                          sizes="64px"
                          src={asset.url || "/placeholder.svg"}
                          unoptimized
                        />
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start gap-2">
                          <p className="min-w-0 truncate text-xs font-semibold text-zinc-900">{asset.filename}</p>
                          <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold", badge.cls)}>
                            {badge.label}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-zinc-500">
                          {ROLE_LABELS[asset.assetRole] ?? asset.assetRole}
                        </p>
                        <p className="mt-0.5 text-[10px] text-zinc-400">
                          {asset.uploadedBy ?? "—"} · 更新: {fmtRelative(asset.uploadedAt || asset.uploadDate)}
                        </p>
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {/* Pagination */}
          {data.total > data.pageSize && (
            <div className="flex shrink-0 items-center justify-between border-t border-zinc-100 px-4 py-2">
              <p className="text-[11px] text-zinc-400">
                {data.total}件中 {(data.page - 1) * data.pageSize + 1}–
                {Math.min(data.page * data.pageSize, data.total)}件
              </p>
              <div className="flex items-center gap-1">
                <Link
                  aria-disabled={data.page === 1}
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded border border-zinc-200 text-zinc-500 hover:bg-zinc-50",
                    data.page === 1 && "pointer-events-none opacity-40",
                  )}
                  href={makeReviewHref(data.order.orderNo, data.filters, { page: Math.max(1, data.page - 1) })}
                >
                  <ChevronLeft className="h-3.5 w-3.5" />
                </Link>
                {Array.from({ length: Math.min(5, totalPages) }, (_, i) => i + 1).map((p) => (
                  <Link
                    key={p}
                    className={cn(
                      "flex h-6 w-6 items-center justify-center rounded border text-[11px]",
                      p === data.page
                        ? "border-indigo-600 bg-indigo-600 text-white"
                        : "border-zinc-200 text-zinc-600 hover:bg-zinc-50",
                    )}
                    href={makeReviewHref(data.order.orderNo, data.filters, { page: p })}
                  >
                    {p}
                  </Link>
                ))}
                <Link
                  aria-disabled={data.page === totalPages}
                  className={cn(
                    "flex h-6 w-6 items-center justify-center rounded border border-zinc-200 text-zinc-500 hover:bg-zinc-50",
                    data.page === totalPages && "pointer-events-none opacity-40",
                  )}
                  href={makeReviewHref(data.order.orderNo, data.filters, { page: Math.min(totalPages, data.page + 1) })}
                >
                  <ChevronRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            </div>
          )}
        </section>

        {/* CENTER: preview */}
        <section className="ops-panel overflow-hidden">
          {selectedAsset ? (
            <>
              {/* Image preview */}
              <div className="relative aspect-[16/10] overflow-hidden bg-zinc-100">
                <Image
                  alt={selectedAsset.filename}
                  className="object-contain"
                  fill
                  sizes="(min-width: 1280px) 700px, 100vw"
                  src={selectedAsset.url || "/placeholder.svg"}
                  unoptimized
                />
                {prevAsset && (
                  <button
                    className="absolute left-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white transition hover:bg-black/60"
                    onClick={() => setSelectedId(prevAsset.id)}
                    type="button"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}
                {nextAsset && (
                  <button
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-8 w-8 items-center justify-center rounded-full bg-black/40 text-white transition hover:bg-black/60"
                    onClick={() => setSelectedId(nextAsset.id)}
                    type="button"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                )}
                {assets.length > 1 && (
                  <div className="absolute bottom-2 left-1/2 -translate-x-1/2 rounded-full bg-black/50 px-3 py-0.5 text-[11px] text-white">
                    {selectedIdx + 1} / {assets.length}
                  </div>
                )}
              </div>

              {/* Details */}
              <div className="space-y-4 p-4">
                <div>
                  <h2 className="text-sm font-semibold text-zinc-900">{selectedAsset.filename}</h2>
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    {[
                      { label: "アセット種別", value: ROLE_LABELS[selectedAsset.assetRole] ?? selectedAsset.assetRole },
                      {
                        label: "ファイル種別",
                        value: (selectedAsset.mimeType ?? "image/jpeg").split("/")[1]?.toUpperCase(),
                      },
                      { label: "ファイルサイズ", value: fmtBytes(selectedAsset.fileSizeBytes) },
                      {
                        label: "解像度",
                        value:
                          selectedAsset.width && selectedAsset.height
                            ? `${selectedAsset.width} × ${selectedAsset.height} px`
                            : "—",
                      },
                      { label: "アップロード日時", value: fmtDate(selectedAsset.uploadedAt || selectedAsset.uploadDate) },
                      { label: "アップロード者", value: selectedAsset.uploadedBy ?? "—" },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <p className="text-zinc-400">{label}</p>
                        <p className="font-medium text-zinc-800">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tags */}
                {selectedAsset.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedAsset.tags.map((tag) => (
                      <span key={tag} className="rounded-full bg-zinc-100 px-2 py-0.5 text-xs text-zinc-600">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Note */}
                {selectedAsset.note && (
                  <p className="rounded-lg bg-zinc-50 px-3 py-2.5 text-sm leading-6 text-zinc-600">
                    {selectedAsset.note}
                  </p>
                )}

                {/* Latest review */}
                {selectedAsset.latestReview?.commentText && (
                  <div className="rounded-lg border border-zinc-100 bg-zinc-50 p-3">
                    <p className="mb-1 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">最新コメント</p>
                    <p className="text-sm leading-5 text-zinc-700">{selectedAsset.latestReview.commentText}</p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex min-h-80 items-center justify-center text-sm text-zinc-400">
              左のリストからアセットを選択してください。
            </div>
          )}
        </section>

        {/* RIGHT: review actions */}
        <aside className="ops-panel h-fit space-y-4 p-4 xl:sticky xl:top-4">
          <div>
            <p className="ops-kicker">レビューアクション</p>
            <p className="mt-1 text-xs text-zinc-500">判定を選択して理由を入力後、実行してください。</p>
          </div>
          {!canAct && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-700">
              ロール（{PROFILE_ROLE_LABELS[userRole]}）はレビューを実行できません。reviewer / manager / admin のみが判定を行えます。
            </div>
          )}

          {/* Judgment buttons */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">判定</p>
            <div className="space-y-2">
              {(Object.entries(JUDGMENT_META) as Array<[AssetReviewJudgment, (typeof JUDGMENT_META)[AssetReviewJudgment]]>).map(
                ([key, meta]) => {
                  const Icon = meta.icon
                  const isActive = pendingJudgment === key
                  return (
                    <button
                      key={key}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-lg border px-4 py-3 text-sm font-medium transition",
                        isActive ? meta.activeCls : meta.idleCls,
                      )}
                      disabled={!selectedAsset || isPending || !canAct}
                      onClick={() => setPendingJudgment(isActive ? null : key)}
                      type="button"
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {meta.label}
                    </button>
                  )
                },
              )}
            </div>
          </div>

          {/* Comment */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
              コメント / 差戻し理由
            </p>
            <Textarea
              className="min-h-[72px] resize-none rounded-lg border-zinc-200 text-sm"
              disabled={isPending}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder="コメントを入力（任意）"
              value={commentText}
            />
          </div>

          {/* Rejection reason */}
          <div>
            <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">
              差戻し理由
              {needsReason && <span className="ml-1 text-rose-500">（必須）</span>}
            </p>
            <Select onValueChange={(v) => setReasonId(v === "none" ? "" : v)} value={reasonId || "none"}>
              <SelectTrigger className="h-9 rounded-lg border-zinc-200 text-sm">
                <SelectValue placeholder="理由を選択してください" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">理由を選択してください</SelectItem>
                {data.rejectionReasons.map((reason) => (
                  <SelectItem key={reason.id} value={reason.id}>
                    {reason.labelJa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {/* Execute */}
          <div className="space-y-2">
            <Button
              className="h-10 w-full rounded-lg bg-indigo-600 text-sm font-semibold text-white hover:bg-indigo-700 disabled:opacity-50"
              disabled={!canSubmit}
              onClick={handleExecute}
              type="button"
            >
              判定を実行
            </Button>
            <button
              className="w-full text-center text-xs text-zinc-400 hover:text-zinc-600"
              onClick={() => toast({ title: "下書きを保存しました" })}
              type="button"
            >
              下書き保存
            </button>
          </div>
        </aside>
      </div>

      {/* ── Bottom: progress ── */}
      <div className="ops-panel overflow-hidden">
        <div className="border-b border-zinc-100 px-4 py-3">
          <p className="text-sm font-semibold text-zinc-800">レビュー進捗（注文全体）</p>
        </div>
        <div className="grid gap-6 p-4 xl:grid-cols-[16rem_1fr]">
          {/* Overall */}
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="text-zinc-600">全体の進捗</span>
              <span className="font-semibold text-zinc-900">{progress.pct}%</span>
            </div>
            <Progress className="h-2" value={progress.pct} />
            <p className="mt-1.5 text-[11px] text-zinc-400">
              {progress.total}件中 {progress.done}件 ({progress.pct}%) が完了
            </p>
          </div>

          {/* By role */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3 xl:grid-cols-5">
            {progress.byRole.map(({ role, total, done, pct }) => (
              <div key={role}>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-zinc-600">{ROLE_LABELS[role] ?? role}</span>
                  <span className="font-medium text-zinc-800">
                    {done} / {total}
                  </span>
                </div>
                <Progress className="h-1.5" value={pct} />
                <p className="mt-0.5 text-[10px] text-zinc-400">{pct}%</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
