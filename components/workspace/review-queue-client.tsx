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
import { useLocale } from "@/components/providers/locale-provider"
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
import type {
  AssetReviewJudgment,
  ImageAsset,
  ProfileRole,
  RejectionReason,
  ReviewDraft,
  ReviewQueueData,
} from "@/lib/types"

// ── constants ────────────────────────────────────────────────────

type ListFilter = "all" | "pending" | "needs_update" | "approved" | "rejected"

const JUDGMENT_ICON: Record<AssetReviewJudgment, typeof CheckCircle2> = {
  approved: CheckCircle2,
  needs_update: AlertTriangle,
  rejected: XCircle,
  on_hold: CirclePause,
}

const JUDGMENT_CLS: Record<AssetReviewJudgment, { activeCls: string; idleCls: string }> = {
  approved: {
    activeCls: "border-emerald-400 bg-emerald-500 text-white",
    idleCls:
      "border-zinc-200 bg-white text-zinc-700 hover:border-emerald-300 hover:bg-emerald-50 hover:text-emerald-700",
  },
  needs_update: {
    activeCls: "border-amber-400 bg-amber-500 text-white",
    idleCls:
      "border-zinc-200 bg-white text-zinc-700 hover:border-amber-300 hover:bg-amber-50 hover:text-amber-700",
  },
  rejected: {
    activeCls: "border-rose-400 bg-rose-500 text-white",
    idleCls:
      "border-zinc-200 bg-white text-zinc-700 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700",
  },
  on_hold: {
    activeCls: "border-zinc-400 bg-zinc-600 text-white",
    idleCls: "border-zinc-200 bg-white text-zinc-700 hover:border-zinc-400 hover:bg-zinc-100",
  },
}

const REVIEW_BADGE_CLS: Record<ImageAsset["reviewStatus"], string> = {
  pending: "bg-amber-50 text-amber-700",
  approved: "bg-emerald-50 text-emerald-700",
  needs_update: "bg-amber-50 text-amber-700",
  rejected: "bg-rose-50 text-rose-700",
}

// ── helpers ──────────────────────────────────────────────────────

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
  const { messages } = useLocale()
  const review = messages.workspace.review
  const roleLabels = review.roleLabels
  const reviewBadge = review.reviewBadge
  const judgmentMeta = review.judgment
  const [renderedAt] = useState(() => Date.now())

  function fmtRelative(d?: string | null): string {
    if (!d) return "—"
    const dt = new Date(d)
    if (Number.isNaN(dt.getTime())) return "—"
    const diff = renderedAt - dt.getTime()
    const minutes = Math.floor(diff / 60000)
    if (minutes < 1) return review.relativeTime.now
    if (minutes < 60) return review.relativeTime.minutes(minutes)
    const hours = Math.floor(minutes / 60)
    if (hours < 24) return review.relativeTime.hours(hours)
    return review.relativeTime.days(Math.floor(hours / 24))
  }

  const initialSelectedId = data.assets[0]?.id ?? null
  const initialDraft = initialSelectedId
    ? data.reviewDrafts.find((draft) => draft.assetId === initialSelectedId) ?? null
    : null
  const [assets, setAssets] = useState<ImageAsset[]>(data.assets)
  const [rejectionReasons, setRejectionReasons] = useState<RejectionReason[]>(data.rejectionReasons)
  const [reviewDrafts, setReviewDrafts] = useState<ReviewDraft[]>(data.reviewDrafts)
  useRealtimeRefresh("image_assets", `order_id=eq.${data.order.id}`)
  const [selectedId, setSelectedId] = useState<string | null>(initialSelectedId)
  const [search, setSearch] = useState(data.filters.query)
  const [pendingJudgment, setPendingJudgment] = useState<AssetReviewJudgment | null>(initialDraft?.judgment ?? null)
  const [reasonId, setReasonId] = useState(initialDraft?.reasonId ?? "")
  const [commentText, setCommentText] = useState(initialDraft?.commentText ?? initialDraft?.reasonText ?? "")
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

  // ── handlers ──
  const handleSelectAsset = (assetId: string | null) => {
    setSelectedId(assetId)
    const draft = assetId ? reviewDrafts.find((item) => item.assetId === assetId) ?? null : null
    setPendingJudgment(draft?.judgment ?? null)
    setReasonId(draft?.reasonId ?? "")
    setCommentText(draft?.commentText ?? draft?.reasonText ?? "")
  }

  // Keyboard review walk: J → next asset, K → previous asset.
  useEffect(() => {
    const handler = (event: KeyboardEvent) => {
      if (event.metaKey || event.ctrlKey || event.altKey) return
      const target = event.target as HTMLElement | null
      if (target && (target.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(target.tagName))) return
      const key = event.key.toLowerCase()
      if (key === "j" && nextAsset) {
        event.preventDefault()
        handleSelectAsset(nextAsset.id)
      } else if (key === "k" && prevAsset) {
        event.preventDefault()
        handleSelectAsset(prevAsset.id)
      }
    }
    window.addEventListener("keydown", handler)
    return () => window.removeEventListener("keydown", handler)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prevAsset?.id, nextAsset?.id, reviewDrafts])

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
        title: review.toasts.reasonRequired,
        description: review.toasts.reasonRequiredDescription,
        variant: "destructive",
      })
      return
    }

    startTransition(async () => {
      const result = await submitAssetReview({
        assetId: selectedAsset.id,
        judgment,
        reasonId: reasonId || null,
        reasonText: reasonId ? null : commentText.trim() || null,
        commentText: commentText.trim() || null,
      })

      if (!result.success) {
        toast({ title: review.toasts.submitFailed, description: result.error, variant: "destructive" })
        return
      }

      setAssets((cur) => cur.map((a) => (a.id === result.data.asset.id ? result.data.asset : a)))

      // auto-advance to next pending
      const nextPending = assets.find((a) => a.id !== selectedAsset.id && a.reviewStatus === "pending")
      if (nextPending) handleSelectAsset(nextPending.id)

      setPendingJudgment(null)
      setReasonId("")
      setCommentText("")
      setReviewDrafts((cur) => cur.filter((draft) => draft.assetId !== selectedAsset.id))

      toast({
        title: review.toasts.submitted,
        description: review.toasts.submittedDescription(result.data.asset.filename, judgmentMeta[judgment]),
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
        toast({ title: review.toasts.draftSaveFailed, description: result.error, variant: "destructive" })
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
      toast({ title: review.toasts.draftSaved, description: selectedAsset.filename })
    })
  }

  const handleCreateTemplate = () => {
    const labelJa = templateName.trim()
    if (!labelJa || isPending || !canAct) return

    startTransition(async () => {
      const result = await createRejectionReasonTemplate({
        labelJa,
        severity: templateSeverity,
      })

      if (!result.success) {
        toast({ title: review.toasts.templateCreateFailed, description: result.error, variant: "destructive" })
        return
      }

      setRejectionReasons((cur) => [...cur, result.data.reason].sort((a, b) => a.displayOrder - b.displayOrder))
      setReasonId(result.data.reason.id)
      setTemplateName("")
      toast({ title: review.toasts.templateCreated, description: result.data.reason.labelJa })
    })
  }

  const handleDeleteTemplate = () => {
    if (!selectedReason || selectedReason.isSystem || isPending || !canAct) return

    startTransition(async () => {
      const result = await deactivateRejectionReasonTemplate(selectedReason.id)
      if (!result.success) {
        toast({ title: review.toasts.templateDeleteFailed, description: result.error, variant: "destructive" })
        return
      }

      setRejectionReasons((cur) => cur.filter((reason) => reason.id !== selectedReason.id))
      setReasonId("")
      toast({ title: review.toasts.templateDeleted })
    })
  }

  // ── filter tabs ──
  const filterTabs: Array<{ key: ListFilter; label: string; count: number }> = [
    { key: "all", label: review.filterTabs.all, count: stats.total },
    { key: "pending", label: review.filterTabs.pending, count: stats.pending },
    { key: "needs_update", label: review.filterTabs.needs_update, count: stats.needsUpdate },
    { key: "approved", label: review.filterTabs.approved, count: stats.approved },
    { key: "rejected", label: review.filterTabs.rejected, count: stats.rejected },
  ]

  return (
    <div className="space-y-4">
      {/* ── Search / filter bar ── */}
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-[200px] flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-4)]" />
          <Input
            className="h-9 rounded-md border-[var(--hairline-strong)] pl-8 text-sm"
            onChange={(e) => setSearch(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                router.push(makeReviewHref(data.order.orderNo, data.filters, { query: search.trim(), page: 1 }))
              }
            }}
            placeholder={review.searchPlaceholder}
            value={search}
          />
        </div>

        <Select onValueChange={(v) => handleSelectFilter(v as ListFilter)} value={listFilter}>
          <SelectTrigger className="h-9 w-[160px] rounded-md border-[var(--hairline-strong)] text-sm">
            <SelectValue placeholder={review.statusSelect.placeholder} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{review.statusSelect.all}</SelectItem>
            <SelectItem value="pending">{review.filterTabs.pending}</SelectItem>
            <SelectItem value="needs_update">{review.filterTabs.needs_update}</SelectItem>
            <SelectItem value="approved">{review.filterTabs.approved}</SelectItem>
            <SelectItem value="rejected">{review.filterTabs.rejected}</SelectItem>
          </SelectContent>
        </Select>

        <Select
          onValueChange={(v) =>
            router.push(
              makeReviewHref(data.order.orderNo, data.filters, {
                assetRole: v as ReviewQueueData["filters"]["assetRole"],
                page: 1,
              }),
            )
          }
          value={roleFilter}
        >
          <SelectTrigger className="h-9 w-[180px] rounded-md border-[var(--hairline-strong)] text-sm">
            <SelectValue placeholder={review.roleSelect.placeholder} />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="all">{review.roleSelect.all}</SelectItem>
            {(Object.keys(roleLabels) as Array<keyof typeof roleLabels>).map((key) => (
              <SelectItem key={key} value={key}>
                {roleLabels[key]}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>

        <Button
          className="ml-auto h-9 rounded-md border-[var(--hairline-strong)] bg-white px-3 text-sm text-[var(--ink-3)] shadow-none hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
          onClick={resetFilters}
          size="sm"
          variant="outline"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {review.reset}
        </Button>
        <Button
          className="h-9 rounded-md bg-[var(--ink-1)] px-3 text-sm text-white shadow-none hover:bg-black"
          onClick={() => router.push(makeReviewHref(data.order.orderNo, data.filters, { query: search.trim(), page: 1 }))}
          size="sm"
          type="button"
        >
          <Search className="h-3.5 w-3.5" />
          {review.search}
        </Button>
      </div>

      {/* ── Status summary ── */}
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-3 lg:grid-cols-5">
        {[
          { label: review.summaryCards.pending, value: stats.pending, valueCls: stats.pending > 0 ? "text-amber-700" : "text-[var(--ink-1)]" },
          { label: review.summaryCards.needsUpdate, value: stats.needsUpdate, valueCls: stats.needsUpdate > 0 ? "text-amber-700" : "text-[var(--ink-1)]" },
          { label: review.summaryCards.approved, value: stats.approved, valueCls: "text-emerald-700" },
          { label: review.summaryCards.rejected, value: stats.rejected, valueCls: stats.rejected > 0 ? "text-rose-600" : "text-[var(--ink-1)]" },
          {
            label: review.summaryCards.alerts,
            value: alertCount,
            valueCls: alertCount > 0 ? "text-amber-700" : "text-[var(--ink-1)]",
            warn: alertCount > 0,
          },
        ].map(({ label, value, valueCls, warn }) => (
          <div key={label} className={cn("ops-panel px-3.5 py-3", warn && "border-amber-200 bg-amber-50/60")}>
            <p className={cn("ops-kicker", warn && "text-amber-700")}>{label}</p>
            <div className="mt-2 flex items-center gap-1">
              {warn && value > 0 && <AlertTriangle className="h-4 w-4 text-amber-600" strokeWidth={2} />}
              <p className={cn("text-2xl font-semibold tracking-tight tabular-nums", valueCls)}>{value}</p>
            </div>
            <p className={cn("text-[11px]", warn && value > 0 ? "text-amber-700/80" : "text-[var(--ink-4)]")}>{review.summaryCards.itemsSuffix}</p>
          </div>
        ))}
      </div>

      {/* ── 3-column layout (desktop) / preview → queue → verdict (mobile) ── */}
      <div className="grid grid-cols-[minmax(0,1fr)] gap-4 xl:grid-cols-[22rem_minmax(0,1fr)_20rem]">
        {/* LEFT: asset list */}
        <section className="order-2 ops-panel flex max-h-[60dvh] flex-col overflow-hidden xl:order-none xl:max-h-[calc(100vh-26rem)]">
          {/* Filter tabs */}
          <div className="flex shrink-0 overflow-x-auto border-b border-[var(--soft-divider)] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
            {filterTabs.map(({ key, label, count }) => (
              <Link
                key={key}
                className={cn(
                  "shrink-0 whitespace-nowrap px-3 py-2.5 text-xs font-medium transition-colors",
                  listFilter === key
                    ? "border-b-2 border-[var(--ink-1)] text-[var(--ink-1)]"
                    : "border-b-2 border-transparent text-[var(--ink-4)] hover:text-[var(--ink-1)]",
                )}
                href={makeReviewHref(data.order.orderNo, data.filters, { status: key, page: 1 })}
              >
                {label}
                <span
                  className={cn(
                    "ml-1 rounded-full px-1.5 py-0.5 text-[10px] font-semibold tabular-nums",
                    listFilter === key ? "bg-[var(--secondary)] text-[var(--ink-2)]" : "bg-[var(--secondary)] text-[var(--ink-4)]",
                  )}
                >
                  {count}
                </span>
              </Link>
            ))}
          </div>

          {/* Sort row */}
          <div className="shrink-0 border-b border-[var(--soft-divider)] px-4 py-2">
            <p className="text-[11px] text-[var(--ink-4)]">{review.sortLabel}</p>
          </div>

          {/* Asset rows */}
          <div className="min-h-0 flex-1 overflow-y-auto">
            {pagedAssets.length === 0 ? (
              <div className="flex flex-col items-center justify-center py-12 text-center">
                <p className="text-sm text-[var(--ink-4)]">{review.noAssets}</p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--soft-divider)]">
                {pagedAssets.map((asset) => {
                  const badgeLabel = reviewBadge[asset.reviewStatus] ?? reviewBadge.pending
                  const badgeCls = REVIEW_BADGE_CLS[asset.reviewStatus] ?? REVIEW_BADGE_CLS.pending
                  return (
                    <button
                      key={asset.id}
                      className={cn(
                        "relative flex w-full gap-3 px-3 py-3 text-left transition",
                        selectedId === asset.id
                          ? "bg-[var(--secondary)] before:absolute before:left-0 before:top-0 before:h-full before:w-0.5 before:bg-[var(--accent)]"
                          : "hover:bg-[var(--secondary)]/60",
                      )}
                      onClick={() => handleSelectAsset(asset.id)}
                      type="button"
                    >
                      <div className="relative h-14 w-16 shrink-0 overflow-hidden rounded-md bg-[var(--secondary)]">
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
                          <p className="min-w-0 truncate text-[12px] font-semibold text-[var(--ink-1)]">{asset.filename}</p>
                          <span className={cn("shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-semibold", badgeCls)}>
                            {badgeLabel}
                          </span>
                        </div>
                        <p className="mt-0.5 text-[11px] text-[var(--ink-4)]">
                          {roleLabels[asset.assetRole] ?? asset.assetRole}
                        </p>
                        <p className="mt-0.5 text-[10px] text-[var(--ink-4)]">
                          {asset.uploadedBy ?? "—"} · {review.updatedPrefix} {fmtRelative(asset.uploadedAt || asset.uploadDate)}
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
            <div className="flex shrink-0 items-center justify-between border-t border-[var(--soft-divider)] px-4 py-2">
              <p className="text-[11px] text-[var(--ink-4)] tabular-nums">
                {review.pagination(
                  data.total,
                  (data.page - 1) * data.pageSize + 1,
                  Math.min(data.page * data.pageSize, data.total),
                )}
              </p>
              <div className="flex items-center gap-1">
                <Link
                  aria-disabled={data.page === 1}
                  aria-label={review.a11y.prevPage}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded border border-[var(--hairline-strong)] text-[var(--ink-4)] hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]",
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
                      "flex h-8 w-8 items-center justify-center rounded border text-[11px] tabular-nums",
                      p === data.page
                        ? "border-[var(--ink-1)] bg-[var(--ink-1)] text-white"
                        : "border-[var(--hairline-strong)] text-[var(--ink-3)] hover:bg-[var(--secondary)]",
                    )}
                    href={makeReviewHref(data.order.orderNo, data.filters, { page: p })}
                  >
                    {p}
                  </Link>
                ))}
                <Link
                  aria-disabled={data.page === totalPages}
                  aria-label={review.a11y.nextPage}
                  className={cn(
                    "flex h-8 w-8 items-center justify-center rounded border border-[var(--hairline-strong)] text-[var(--ink-4)] hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]",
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

        {/* CENTER: preview — first on mobile so the asset under review leads the screen */}
        <section className="order-1 ops-panel overflow-hidden xl:order-none">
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
                    aria-label={review.a11y.prevImage}
                    className="absolute left-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white transition hover:bg-black/60"
                    onClick={() => handleSelectAsset(prevAsset.id)}
                    title={`${review.a11y.prevImage} · K`}
                    type="button"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                )}
                {nextAsset && (
                  <button
                    aria-label={review.a11y.nextImage}
                    className="absolute right-2 top-1/2 -translate-y-1/2 flex h-9 w-9 items-center justify-center rounded-full bg-black/40 text-white transition hover:bg-black/60"
                    onClick={() => handleSelectAsset(nextAsset.id)}
                    title={`${review.a11y.nextImage} · J`}
                    type="button"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                )}
                {assets.length > 1 && (
                  <div className="pointer-events-none absolute bottom-2 right-2 hidden items-center gap-1 rounded-full bg-black/50 px-2 py-0.5 text-[10px] text-white lg:flex" title={review.a11y.keyboardHint}>
                    <kbd className="rounded bg-white/20 px-1 font-sans">J</kbd>
                    <kbd className="rounded bg-white/20 px-1 font-sans">K</kbd>
                  </div>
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
                  <h2 className="text-[13px] font-semibold text-[var(--ink-1)]">{selectedAsset.filename}</h2>
                  <div className="mt-2 grid grid-cols-2 gap-x-4 gap-y-2 text-xs">
                    {[
                      { label: review.previewDetails.assetRole, value: roleLabels[selectedAsset.assetRole] ?? selectedAsset.assetRole },
                      {
                        label: review.previewDetails.fileType,
                        value: (selectedAsset.mimeType ?? "image/jpeg").split("/")[1]?.toUpperCase(),
                      },
                      { label: review.previewDetails.fileSize, value: fmtBytes(selectedAsset.fileSizeBytes) },
                      {
                        label: review.previewDetails.resolution,
                        value:
                          selectedAsset.width && selectedAsset.height
                            ? `${selectedAsset.width} × ${selectedAsset.height} px`
                            : "—",
                      },
                      { label: review.previewDetails.uploadedAt, value: fmtDate(selectedAsset.uploadedAt || selectedAsset.uploadDate) },
                      { label: review.previewDetails.uploadedBy, value: selectedAsset.uploadedBy ?? "—" },
                    ].map(({ label, value }) => (
                      <div key={label}>
                        <p className="text-[var(--ink-4)]">{label}</p>
                        <p className="font-medium text-[var(--ink-1)] tabular-nums">{value}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Tags */}
                {selectedAsset.tags.length > 0 && (
                  <div className="flex flex-wrap gap-1.5">
                    {selectedAsset.tags.map((tag) => (
                      <span key={tag} className="rounded-full border border-[var(--hairline)] bg-white px-2 py-0.5 text-xs text-[var(--ink-3)]">
                        {tag}
                      </span>
                    ))}
                  </div>
                )}

                {/* Note */}
                {selectedAsset.note && (
                  <p className="rounded-md border border-[var(--hairline)] bg-[var(--secondary)]/60 px-3 py-2.5 text-sm leading-6 text-[var(--ink-2)]">
                    {selectedAsset.note}
                  </p>
                )}

                {/* Latest review */}
                {selectedAsset.latestReview?.commentText && (
                  <div className="rounded-md border border-[var(--hairline)] bg-[var(--secondary)]/60 p-3">
                    <p className="ops-kicker mb-1">{review.latestComment}</p>
                    <p className="text-sm leading-5 text-[var(--ink-2)]">{selectedAsset.latestReview.commentText}</p>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="flex min-h-80 items-center justify-center text-sm text-[var(--ink-4)]">
              {review.selectAsset}
            </div>
          )}
        </section>

        {/* RIGHT: review actions */}
        <aside className="order-3 ops-panel h-fit space-y-4 p-4 xl:order-none xl:sticky xl:top-4">
          <div>
            <p className="ops-kicker">{review.actionsPanel.kicker}</p>
            <p className="mt-1 text-xs text-[var(--ink-4)]">{review.actionsPanel.description}</p>
          </div>
          {!canAct && (
            <div className="rounded-md border border-amber-200 bg-amber-50/60 px-3 py-2 text-xs text-amber-700">
              {review.insufficientRole(PROFILE_ROLE_LABELS[userRole])}
            </div>
          )}

          {/* Judgment buttons */}
          <div>
            <p className="ops-kicker mb-2">{review.actionsPanel.judgmentLabel}</p>
            <div className="space-y-2">
              {(Object.keys(judgmentMeta) as AssetReviewJudgment[]).map((key) => {
                const Icon = JUDGMENT_ICON[key]
                const cls = JUDGMENT_CLS[key]
                const isActive = pendingJudgment === key
                return (
                  <button
                    key={key}
                    className={cn(
                      "flex min-h-11 w-full items-center gap-3 rounded-md border px-4 py-2.5 text-[13px] font-medium transition",
                      isActive ? cls.activeCls : cls.idleCls,
                    )}
                    disabled={!selectedAsset || isPending || !canAct}
                    onClick={() => setPendingJudgment(isActive ? null : key)}
                    type="button"
                  >
                    <Icon className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                    {judgmentMeta[key]}
                  </button>
                )
              })}
            </div>
          </div>

          {/* Comment */}
          <div>
            <p className="ops-kicker mb-2">
              {review.actionsPanel.commentLabel}
            </p>
            <Textarea
              className="min-h-[72px] resize-none rounded-md border-[var(--hairline-strong)] text-sm focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent-ring)]"
              disabled={isPending}
              onChange={(e) => setCommentText(e.target.value)}
              placeholder={review.actionsPanel.commentPlaceholder}
              value={commentText}
            />
          </div>

          {/* Rejection reason */}
          <div>
            <p className="ops-kicker mb-2">
              {review.actionsPanel.reasonLabel}
              {needsReason && <span className="ml-1 normal-case tracking-normal text-rose-500">{review.actionsPanel.reasonRequired}</span>}
            </p>
            <Select onValueChange={(v) => setReasonId(v === "none" ? "" : v)} value={reasonId || "none"}>
              <SelectTrigger className="h-9 rounded-md border-[var(--hairline-strong)] text-sm">
                <SelectValue placeholder={review.actionsPanel.reasonPlaceholder} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="none">{review.actionsPanel.reasonNone}</SelectItem>
                {rejectionReasons.map((reason) => (
                  <SelectItem key={reason.id} value={reason.id}>
                    {reason.labelJa}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="mt-2 rounded-md border border-[var(--hairline)] bg-[var(--secondary)]/60 p-2">
              <div className="mb-2 flex items-center justify-between gap-2">
                <p className="ops-kicker">
                  {review.actionsPanel.templateManager}
                </p>
                <Button
                  className="h-7 rounded-md border-[var(--hairline-strong)] bg-white px-2 text-[11px] text-[var(--ink-4)] shadow-none hover:text-rose-600"
                  disabled={!selectedReason || selectedReason.isSystem || isPending || !canAct}
                  onClick={handleDeleteTemplate}
                  size="sm"
                  title={review.actionsPanel.deleteTemplate}
                  type="button"
                  variant="outline"
                >
                  <Trash2 className="h-3 w-3" />
                  {review.actionsPanel.deleteTemplate}
                </Button>
              </div>
              <div className="flex gap-1.5">
                <Input
                  className="h-8 min-w-0 flex-1 rounded-md border-[var(--hairline-strong)] bg-white text-xs"
                  disabled={isPending || !canAct}
                  maxLength={80}
                  onChange={(event) => setTemplateName(event.target.value)}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") handleCreateTemplate()
                  }}
                  placeholder={review.actionsPanel.templatePlaceholder}
                  value={templateName}
                />
                <Select
                  disabled={isPending || !canAct}
                  onValueChange={(value) => setTemplateSeverity(value as RejectionReason["severity"])}
                  value={templateSeverity}
                >
                  <SelectTrigger className="h-8 w-[92px] rounded-md border-[var(--hairline-strong)] bg-white text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="minor">{review.actionsPanel.severity.minor}</SelectItem>
                    <SelectItem value="major">{review.actionsPanel.severity.major}</SelectItem>
                    <SelectItem value="blocker">{review.actionsPanel.severity.blocker}</SelectItem>
                  </SelectContent>
                </Select>
                <Button
                  className="h-8 rounded-md border-[var(--hairline-strong)] bg-white px-2 text-xs text-[var(--ink-2)] shadow-none hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
                  disabled={!templateName.trim() || isPending || !canAct}
                  onClick={handleCreateTemplate}
                  size="sm"
                  type="button"
                  variant="outline"
                >
                  <Plus className="h-3.5 w-3.5" />
                  {review.actionsPanel.addTemplate}
                </Button>
              </div>
            </div>
          </div>

          {/* Execute */}
          <div className="space-y-2">
            <Button
              className="h-10 w-full rounded-md bg-[var(--ink-1)] text-[13px] font-semibold text-white shadow-none hover:bg-black disabled:opacity-50"
              disabled={!canSubmit}
              onClick={handleExecute}
              type="button"
            >
              {review.actionsPanel.execute}
            </Button>
            <button
              className="ops-focus-ring flex min-h-11 w-full items-center justify-center rounded-md text-xs text-[var(--ink-4)] hover:bg-[var(--secondary)] hover:text-[var(--ink-2)]"
              onClick={handleSaveDraft}
              type="button"
            >
              {review.actionsPanel.saveDraft}
            </button>
          </div>
        </aside>
      </div>

      {/* ── Bottom: progress ── */}
      <div className="ops-panel overflow-hidden">
        <div className="border-b border-[var(--soft-divider)] px-4 py-3">
          <p className="text-[13px] font-semibold text-[var(--ink-1)]">{review.progressPanel.title}</p>
        </div>
        <div className="grid gap-6 p-4 xl:grid-cols-[16rem_1fr]">
          {/* Overall */}
          <div>
            <div className="mb-2 flex items-center justify-between text-sm">
              <span className="text-[var(--ink-3)]">{review.progressPanel.overall}</span>
              <span className="font-semibold text-[var(--ink-1)] tabular-nums">{progress.pct}%</span>
            </div>
            <Progress className="h-2" value={progress.pct} />
            <p className="mt-1.5 text-[11px] text-[var(--ink-4)] tabular-nums">
              {review.progressPanel.completedHelper(progress.total, progress.done, progress.pct)}
            </p>
          </div>

          {/* By role */}
          <div className="grid grid-cols-2 gap-x-8 gap-y-3 sm:grid-cols-3 xl:grid-cols-5">
            {progress.byRole.map(({ role, total, done, pct }) => (
              <div key={role}>
                <div className="mb-1 flex items-center justify-between text-[11px]">
                  <span className="text-[var(--ink-3)]">{roleLabels[role as keyof typeof roleLabels] ?? role}</span>
                  <span className="font-medium text-[var(--ink-1)] tabular-nums">
                    {done} / {total}
                  </span>
                </div>
                <Progress className="h-1.5" value={pct} />
                <p className="mt-0.5 text-[10px] text-[var(--ink-4)] tabular-nums">{pct}%</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  )
}
