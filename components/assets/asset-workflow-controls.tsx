"use client"

import { useTransition } from "react"
import { AlertTriangle, CheckCircle2, Star, XCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useLocale } from "@/components/providers/locale-provider"
import { reviewImageAsset, setHeroImage } from "@/lib/actions"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import type { AuditLogEntry, ImageAsset, Order } from "@/lib/types"

interface AssetWorkflowControlsProps {
  asset: ImageAsset
  onChanged: (payload: {
    asset: ImageAsset
    assetStatus: Order["assetStatus"]
    auditLogEntry: AuditLogEntry
  }) => void
}

type ReviewDecision = Extract<ImageAsset["reviewStatus"], "approved" | "rejected" | "needs_update">

export function AssetWorkflowControls({ asset, onChanged }: AssetWorkflowControlsProps) {
  const { messages } = useLocale()
  const { toast } = useToast()
  const assetMessages = messages.dashboard.panels.assets
  const [isPending, startTransition] = useTransition()
  const reviewOptions: Array<{
    status: ReviewDecision
    label: string
    icon: typeof CheckCircle2
    selectedClassName: string
  }> = [
    {
      status: "approved",
      label: assetMessages.approve,
      icon: CheckCircle2,
      selectedClassName: "border-emerald-200 bg-emerald-50 text-emerald-700",
    },
    {
      status: "needs_update",
      label: assetMessages.needsUpdate,
      icon: AlertTriangle,
      selectedClassName: "border-amber-200 bg-amber-50 text-amber-700",
    },
    {
      status: "rejected",
      label: assetMessages.reject,
      icon: XCircle,
      selectedClassName: "border-rose-200 bg-rose-50 text-rose-700",
    },
  ]

  const handleSetHero = () => {
    if (isPending || asset.isHero) return

    startTransition(async () => {
      const result = await setHeroImage(asset.id)

      if (!result.success || !result.asset || !result.assetStatus || !result.auditLogEntry) {
        toast({
          title: assetMessages.setHeroFailed,
          description: result.error || messages.dashboard.toasts.error,
          variant: "destructive",
        })
        return
      }

      onChanged({
        asset: result.asset,
        assetStatus: result.assetStatus,
        auditLogEntry: result.auditLogEntry,
      })
      toast({
        title: assetMessages.heroSet,
        description: assetMessages.heroSetDescription(result.asset.filename),
      })
    })
  }

  const handleReview = (reviewStatus: ReviewDecision) => {
    if (isPending || asset.reviewStatus === reviewStatus) return

    startTransition(async () => {
      const result = await reviewImageAsset(asset.id, reviewStatus)

      if (!result.success || !result.asset || !result.assetStatus || !result.auditLogEntry) {
        toast({
          title: assetMessages.reviewFailed,
          description: result.error || messages.dashboard.toasts.error,
          variant: "destructive",
        })
        return
      }

      onChanged({
        asset: result.asset,
        assetStatus: result.assetStatus,
        auditLogEntry: result.auditLogEntry,
      })
      toast({
        title: assetMessages.reviewSaved,
        description: assetMessages.reviewSavedDescription(
          result.asset.filename,
          assetMessages.reviewStatusLabels[result.asset.reviewStatus],
        ),
      })
    })
  }

  return (
    <div className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="ops-kicker">{assetMessages.workflowTitle}</p>
          <p className="text-sm leading-6 text-slate-500">{assetMessages.workflowDescription}</p>
        </div>
        {asset.isHero ? (
          <Badge className="rounded-full border-0 bg-emerald-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-emerald-700">
            <Star className="h-3 w-3" />
            {assetMessages.heroImage}
          </Badge>
        ) : null}
      </div>

      <Button
        className={cn(
          "ops-focus-ring w-full rounded-xl border-slate-200 bg-white px-4 text-slate-700 shadow-none hover:bg-slate-50",
          asset.isHero && "border-emerald-200 bg-emerald-50 text-emerald-700 hover:bg-emerald-50",
        )}
        disabled={isPending || asset.isHero}
        onClick={handleSetHero}
        type="button"
        variant="outline"
      >
        <Star className="h-3.5 w-3.5" />
        {asset.isHero ? assetMessages.heroImage : assetMessages.setHero}
      </Button>

      <div className="space-y-2">
        <p className="ops-kicker text-[0.68rem]">{assetMessages.reviewTitle}</p>
        <div className="grid gap-2 sm:grid-cols-3 xl:grid-cols-1 2xl:grid-cols-3">
          {reviewOptions.map(({ status, label, icon: Icon, selectedClassName }) => {
            const isSelected = asset.reviewStatus === status

            return (
              <Button
                key={status}
                className={cn(
                  "ops-focus-ring rounded-xl border-slate-200 bg-white px-3 text-slate-700 shadow-none hover:bg-slate-50",
                  isSelected && selectedClassName,
                )}
                disabled={isPending || isSelected}
                onClick={() => handleReview(status)}
                size="sm"
                type="button"
                variant="outline"
              >
                <Icon className="h-3.5 w-3.5" />
                {label}
              </Button>
            )
          })}
        </div>
      </div>
    </div>
  )
}
