"use client"

import Image from "next/image"
import { useMemo, useState, useTransition } from "react"
import { AlertTriangle, CheckCircle2, CirclePause, XCircle } from "lucide-react"

import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Textarea } from "@/components/ui/textarea"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import { submitAssetReview } from "@/lib/actions"
import type { AssetReviewJudgment, ReviewQueueData } from "@/lib/types"

interface ReviewQueueClientProps {
  data: ReviewQueueData
}

const judgmentMeta: Record<AssetReviewJudgment, {
  label: string
  icon: typeof CheckCircle2
  className: string
}> = {
  approved: {
    label: "Approve",
    icon: CheckCircle2,
    className: "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-100",
  },
  needs_update: {
    label: "Needs update",
    icon: AlertTriangle,
    className: "border-amber-200 bg-amber-50 text-amber-700 hover:bg-amber-100",
  },
  rejected: {
    label: "Reject",
    icon: XCircle,
    className: "border-rose-200 bg-rose-50 text-rose-700 hover:bg-rose-100",
  },
  on_hold: {
    label: "Hold",
    icon: CirclePause,
    className: "border-zinc-200 bg-zinc-50 text-zinc-600 hover:bg-zinc-100",
  },
}

export function ReviewQueueClient({ data }: ReviewQueueClientProps) {
  const { toast } = useToast()
  const [assets, setAssets] = useState(data.assets)
  const [selectedAssetId, setSelectedAssetId] = useState(data.assets[0]?.id ?? null)
  const [reasonId, setReasonId] = useState<string>("")
  const [commentText, setCommentText] = useState("")
  const [isPending, startTransition] = useTransition()
  const selectedAsset = useMemo(
    () => assets.find((asset) => asset.id === selectedAssetId) ?? assets[0] ?? null,
    [assets, selectedAssetId],
  )
  const done = assets.filter((asset) => asset.reviewStatus !== "pending").length

  const handleReview = (judgment: AssetReviewJudgment) => {
    if (!selectedAsset || isPending) return

    if ((judgment === "needs_update" || judgment === "rejected") && !reasonId && !commentText.trim()) {
      toast({
        title: "Reason required",
        description: "Choose a template reason or write a short note before sending this decision.",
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
        toast({ title: "Review failed", description: result.error, variant: "destructive" })
        return
      }

      setAssets((currentAssets) =>
        currentAssets.map((asset) => (asset.id === result.data.asset.id ? result.data.asset : asset)),
      )
      setReasonId("")
      setCommentText("")
      toast({
        title: "Review saved",
        description: `${result.data.asset.filename} was marked ${judgment.replace("_", " ")}.`,
      })
    })
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[24rem_minmax(0,1fr)_22rem]">
      <section className="ops-panel overflow-hidden">
        <div className="border-b border-zinc-100 px-4 py-3">
          <p className="ops-kicker">Queue</p>
          <h2 className="mt-1 text-sm font-semibold text-zinc-800">{done}/{assets.length} reviewed</h2>
        </div>
        <div className="ops-soft-scroll max-h-[calc(100vh-15rem)] space-y-2 overflow-y-auto p-3">
          {assets.map((asset) => (
            <button
              key={asset.id}
              className={cn(
                "ops-focus-ring flex w-full gap-3 rounded-lg border p-2 text-left transition",
                selectedAsset?.id === asset.id ? "border-indigo-300 bg-indigo-50" : "border-zinc-200 bg-white hover:bg-zinc-50",
              )}
              onClick={() => setSelectedAssetId(asset.id)}
              type="button"
            >
              <span className="relative h-16 w-20 shrink-0 overflow-hidden rounded-md bg-zinc-100">
                <Image alt={asset.filename} className="object-cover" fill sizes="80px" src={asset.url || "/placeholder.svg"} unoptimized />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold text-zinc-900">{asset.filename}</span>
                <span className="mt-1 block text-xs text-zinc-500">{asset.assetRole}</span>
                <Badge className="mt-2 rounded-full border-0 bg-zinc-100 px-2 py-0.5 text-[10px] text-zinc-600">
                  {asset.reviewStatus.replace("_", " ")}
                </Badge>
              </span>
            </button>
          ))}
        </div>
      </section>

      <section className="ops-panel overflow-hidden">
        {selectedAsset ? (
          <>
            <div className="relative aspect-[16/10] bg-zinc-100">
              <Image alt={selectedAsset.filename} className="object-contain" fill sizes="(min-width: 1280px) 720px, 100vw" src={selectedAsset.url || "/placeholder.svg"} unoptimized />
            </div>
            <div className="space-y-3 p-4">
              <div>
                <h2 className="text-base font-semibold text-zinc-950">{selectedAsset.filename}</h2>
                <p className="mt-1 text-sm text-zinc-500">
                  {selectedAsset.assetRole} · {selectedAsset.uploadDate}
                </p>
              </div>
              <div className="flex flex-wrap gap-2">
                {selectedAsset.tags.map((tag) => (
                  <Badge key={tag} className="rounded-full border-0 bg-indigo-50 text-indigo-700">{tag}</Badge>
                ))}
              </div>
              {selectedAsset.note ? <p className="rounded-lg bg-zinc-50 p-3 text-sm leading-6 text-zinc-600">{selectedAsset.note}</p> : null}
            </div>
          </>
        ) : (
          <div className="flex min-h-80 items-center justify-center text-sm text-zinc-400">No assets in this queue.</div>
        )}
      </section>

      <aside className="ops-panel h-fit space-y-4 p-4">
        <div>
          <p className="ops-kicker">Reviewer Action</p>
          <h2 className="mt-1 text-sm font-semibold text-zinc-800">Decision and reason</h2>
        </div>

        <div className="space-y-2">
          <Select value={reasonId || "none"} onValueChange={(value) => setReasonId(value === "none" ? "" : value)}>
            <SelectTrigger className="ops-focus-ring rounded-lg border-zinc-200 bg-white">
              <SelectValue placeholder="Reason template" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="none">No template</SelectItem>
              {data.rejectionReasons.map((reason) => (
                <SelectItem key={reason.id} value={reason.id}>{reason.labelJa}</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Textarea
            className="ops-input ops-focus-ring min-h-28 rounded-lg"
            onChange={(event) => setCommentText(event.target.value)}
            placeholder="Optional review comment"
            value={commentText}
          />
        </div>

        <div className="grid gap-2">
          {(Object.keys(judgmentMeta) as AssetReviewJudgment[]).map((judgment) => {
            const meta = judgmentMeta[judgment]
            const Icon = meta.icon

            return (
              <Button
                key={judgment}
                className={cn("ops-focus-ring justify-start rounded-lg shadow-none", meta.className)}
                disabled={!selectedAsset || isPending}
                onClick={() => handleReview(judgment)}
                type="button"
                variant="outline"
              >
                <Icon className="h-4 w-4" />
                {meta.label}
              </Button>
            )
          })}
        </div>
      </aside>
    </div>
  )
}
