"use client"

import { useState } from "react"

import { ImageAssetsPanel } from "@/components/image-assets-panel"
import type { AssetStudioData, AuditLogEntry, ImageAsset, Order } from "@/lib/types"

interface AssetStudioClientProps {
  data: AssetStudioData
}

export function AssetStudioClient({ data }: AssetStudioClientProps) {
  const [assets, setAssets] = useState(data.assets)
  const [assetStatus, setAssetStatus] = useState<Order["assetStatus"]>(data.order.assetStatus)
  const [selectedImage, setSelectedImage] = useState<string | null>(data.assets[0]?.id ?? null)

  const handleUploaded = ({
    asset,
    assetStatus: nextAssetStatus,
  }: {
    asset: ImageAsset
    auditLogEntry: AuditLogEntry
    assetStatus: Order["assetStatus"]
  }) => {
    setAssets((currentAssets) => [asset, ...currentAssets])
    setSelectedImage(asset.id)
    setAssetStatus(nextAssetStatus)
  }

  const handleUpdated = ({
    asset,
    assetStatus: nextAssetStatus,
  }: {
    asset: ImageAsset
    auditLogEntry: AuditLogEntry
    assetStatus: Order["assetStatus"]
  }) => {
    setAssets((currentAssets) =>
      currentAssets.map((currentAsset) => {
        if (currentAsset.id === asset.id) return asset
        return asset.isHero && currentAsset.isHero ? { ...currentAsset, isHero: false } : currentAsset
      }),
    )
    setSelectedImage(asset.id)
    setAssetStatus(nextAssetStatus)
  }

  const stats = {
    total: assets.length,
    heroCount: assets.filter((asset) => asset.isHero).length,
    pending: assets.filter((asset) => asset.reviewStatus === "pending").length,
    approved: assets.filter((asset) => asset.reviewStatus === "approved").length,
    needsUpdate: assets.filter((asset) => asset.reviewStatus === "needs_update").length,
    rejected: assets.filter((asset) => asset.reviewStatus === "rejected").length,
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_28rem]">
      <section className="grid gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {[
          ["Total", stats.total],
          ["Hero", stats.heroCount],
          ["Pending", stats.pending],
          ["Approved", stats.approved],
          ["Needs update", stats.needsUpdate],
          ["Rejected", stats.rejected],
        ].map(([label, value]) => (
          <div key={label} className="ops-panel p-4">
            <p className="ops-kicker">{label}</p>
            <p className="mt-2 text-2xl font-semibold text-zinc-950">{value}</p>
          </div>
        ))}
      </section>

      <div className="xl:col-span-2">
        <ImageAssetsPanel
          assetStatus={assetStatus}
          images={assets}
          onAssetUploaded={handleUploaded}
          onAssetUpdated={handleUpdated}
          onSelectImage={setSelectedImage}
          orderId={data.order.id}
          selectedImage={selectedImage}
        />
      </div>
    </div>
  )
}
