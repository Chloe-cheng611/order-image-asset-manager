"use client"

import { Button } from "@/components/ui/button"
import { X, Package } from "lucide-react"
import type { Link, ImageAsset } from "@/lib/types"

interface LinkItemProps {
  link: Link
  onRemove: (id: string) => void
  displayAsImage: boolean
  imageAssets: ImageAsset[]
}

export function LinkItem({ link, onRemove, displayAsImage, imageAssets }: LinkItemProps) {
  const linkedImage =
    displayAsImage && link.imageAssetId ? imageAssets.find((img) => img.id === link.imageAssetId) : null

  return (
    <div className="group flex items-center gap-2 p-2 rounded-md border border-border bg-card hover:bg-accent/50 transition-colors cursor-pointer">
      {linkedImage ? (
        <>
          <img
            src={linkedImage.url || "/placeholder.svg"}
            alt={linkedImage.filename}
            className="h-8 w-8 rounded object-cover flex-shrink-0"
          />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-foreground truncate">{linkedImage.filename}</div>
            <div className="text-xs text-muted-foreground">{link.orderNo}</div>
          </div>
        </>
      ) : (
        <>
          <Package className="h-3 w-3 text-muted-foreground flex-shrink-0" />
          <div className="flex-1 min-w-0">
            <div className="text-xs font-medium text-foreground">{link.orderNo}</div>
            <div className="text-xs text-muted-foreground truncate">{link.title}</div>
          </div>
        </>
      )}
      <Button
        variant="ghost"
        size="sm"
        className="h-6 w-6 p-0 opacity-0 group-hover:opacity-100 transition-opacity"
        onClick={(e) => {
          e.stopPropagation()
          onRemove(link.id)
        }}
      >
        <X className="h-3 w-3" />
      </Button>
    </div>
  )
}
