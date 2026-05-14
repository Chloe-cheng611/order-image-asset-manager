"use client"

import Image from "next/image"
import { Badge } from "@/components/ui/badge"
import { useLocale } from "@/components/providers/locale-provider"
import { Skeleton } from "@/components/ui/skeleton"
import { TruncatedTooltip } from "@/components/truncated-tooltip"
import { AssetUploadDialog } from "@/components/assets/asset-upload-dialog"
import { AssetMetaForm } from "@/components/assets/asset-meta-form"
import { AssetWorkflowControls } from "@/components/assets/asset-workflow-controls"
import { ImageIcon } from "lucide-react"
import { cn } from "@/lib/utils"
import type { AuditLogEntry, ImageAsset, Order } from "@/lib/types"

interface ImageAssetsPanelProps {
  images: ImageAsset[]
  orderId: string
  assetStatus: Order["assetStatus"]
  selectedImage: string | null
  isLoading?: boolean
  onSelectImage: (id: string) => void
  onAssetUploaded: (payload: {
    asset: ImageAsset
    auditLogEntry: AuditLogEntry
    assetStatus: Order["assetStatus"]
  }) => void
  onAssetUpdated: (payload: {
    asset: ImageAsset
    auditLogEntry: AuditLogEntry
    assetStatus: Order["assetStatus"]
  }) => void
}

const assetStatusClasses: Record<Order["assetStatus"], string> = {
  missing: "bg-rose-50 text-rose-700",
  partial: "bg-amber-50 text-amber-700",
  ready: "bg-emerald-50 text-emerald-700",
}

function ImageAssetsPanelSkeleton() {
  return (
    <section className="ops-panel overflow-hidden">
      <div className="border-b ops-divider px-4 py-4">
        <div className="space-y-3">
          <Skeleton className="ops-skeleton h-3 w-20" />
          <Skeleton className="ops-skeleton h-7 w-36" />
          <Skeleton className="ops-skeleton h-4 w-52" />
        </div>
      </div>
      <div className="space-y-4 px-4 py-4">
        <Skeleton className="ops-skeleton aspect-[4/3] w-full rounded-2xl" />
        <div className="ops-panel-muted space-y-4 p-4">
          <Skeleton className="ops-skeleton h-5 w-40" />
          <Skeleton className="ops-skeleton h-4 w-24" />
          <div className="flex gap-2">
            <Skeleton className="ops-skeleton h-7 w-16 rounded-full" />
            <Skeleton className="ops-skeleton h-7 w-20 rounded-full" />
            <Skeleton className="ops-skeleton h-7 w-14 rounded-full" />
          </div>
          <div className="space-y-2">
            <Skeleton className="ops-skeleton h-4 w-full" />
            <Skeleton className="ops-skeleton h-4 w-11/12" />
            <Skeleton className="ops-skeleton h-4 w-2/3" />
          </div>
        </div>
        <div className="grid grid-cols-3 gap-2">
          {Array.from({ length: 6 }).map((_, index) => (
            <Skeleton key={index} className="ops-skeleton aspect-square w-full rounded-xl" />
          ))}
        </div>
      </div>
    </section>
  )
}

export function ImageAssetsPanel({
  images,
  orderId,
  assetStatus,
  selectedImage,
  isLoading = false,
  onSelectImage,
  onAssetUploaded,
  onAssetUpdated,
}: ImageAssetsPanelProps) {
  const { messages } = useLocale()
  const assetMessages = messages.dashboard.panels.assets
  const resolvedAssetStatus = assetStatusClasses[assetStatus] ? assetStatus : "partial"

  if (isLoading) {
    return <ImageAssetsPanelSkeleton />
  }

  const selectedImageData = selectedImage ? images.find((image) => image.id === selectedImage) ?? images[0] : null

  return (
    <section className="ops-panel overflow-hidden">
      <div className="border-b ops-divider px-4 py-4">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <p className="ops-kicker">{assetMessages.kicker}</p>
            <h3 className="mt-2 text-lg font-semibold tracking-tight text-slate-950">{assetMessages.title}</h3>
            <p className="mt-1 text-sm leading-6 text-slate-500">{assetMessages.description}</p>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Badge className={cn("rounded-full border-0 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em]", assetStatusClasses[resolvedAssetStatus])}>
              {assetMessages.readinessLabels[resolvedAssetStatus]}
            </Badge>
            <Badge className="rounded-full border-0 bg-indigo-50 px-2.5 py-1 text-[11px] uppercase tracking-[0.14em] text-indigo-700">
              {images.length}
            </Badge>
            <AssetUploadDialog orderId={orderId} onUploaded={onAssetUploaded} />
          </div>
        </div>
      </div>

      <div className="space-y-4 px-4 py-4">
        {selectedImageData ? (
          <>
            <div className="relative aspect-[4/3] overflow-hidden rounded-2xl border border-slate-200 bg-slate-100">
              <Image
                alt={selectedImageData.filename}
                className="editorial-image-crossfade object-cover"
                fill
                sizes="(min-width: 1024px) 360px, 100vw"
                src={selectedImageData.url || "/placeholder.svg"}
                unoptimized
              />
            </div>

            <div className="ops-panel-muted space-y-4 p-4">
              <div className="space-y-1">
                <TruncatedTooltip className="text-sm font-semibold text-slate-900" text={selectedImageData.filename} />
                <p className="text-xs uppercase tracking-[0.14em] text-slate-400">
                  {assetMessages.uploadedPrefix} {selectedImageData.uploadDate}
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                <Badge className="rounded-full border-0 bg-indigo-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-indigo-700">
                  {assetMessages.roleLabels[selectedImageData.assetRole]}
                </Badge>
                <Badge className="rounded-full border-0 bg-slate-100 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-slate-600">
                  {assetMessages.reviewStatusLabels[selectedImageData.reviewStatus]}
                </Badge>
                {selectedImageData.isHero ? (
                  <Badge className="rounded-full border-0 bg-emerald-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-emerald-700">
                    {assetMessages.roleLabels.hero}
                  </Badge>
                ) : null}
              </div>

              <AssetWorkflowControls asset={selectedImageData} onChanged={onAssetUpdated} />
              <AssetMetaForm key={selectedImageData.id} asset={selectedImageData} onSaved={onAssetUpdated} />
            </div>
          </>
        ) : images.length === 0 ? (
          <div className="flex min-h-[10rem] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-500 shadow-sm">
              <ImageIcon className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-900">{assetMessages.noImageryTitle}</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">{assetMessages.noImageryDescription}</p>
          </div>
        ) : (
          <div className="flex min-h-[10rem] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50 px-6 text-center">
            <div className="mb-3 flex h-11 w-11 items-center justify-center rounded-2xl bg-white text-slate-500 shadow-sm">
              <ImageIcon className="h-5 w-5" />
            </div>
            <p className="text-sm font-medium text-slate-900">{assetMessages.previewClearedTitle}</p>
            <p className="mt-2 text-sm leading-6 text-slate-500">{assetMessages.previewClearedDescription}</p>
          </div>
        )}

        {images.length > 0 ? (
          <div className="space-y-3">
            <div className="flex items-center justify-between">
              <p className="ops-kicker">{assetMessages.files}</p>
              <p className="text-xs text-slate-400">{assetMessages.selectToPreview}</p>
            </div>

            <div className="grid grid-cols-3 gap-2">
              {images.map((image) => (
                <button
                  key={image.id}
                  className={cn(
                    "ops-focus-ring ops-hover-card relative aspect-square overflow-hidden rounded-xl border transition-all",
                    selectedImageData?.id === image.id
                      ? "border-indigo-300 shadow-[0_0_0_3px_rgba(91,124,250,0.14)]"
                      : "border-slate-200 hover:border-slate-300",
                  )}
                  onClick={() => onSelectImage(image.id)}
                  type="button"
                >
                  <Image
                    alt={image.filename}
                    className="object-cover"
                    fill
                    sizes="96px"
                    src={image.url || "/placeholder.svg"}
                    unoptimized
                  />
                </button>
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  )
}
