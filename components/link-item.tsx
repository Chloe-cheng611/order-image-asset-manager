"use client"

import Image from "next/image"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { useLocale } from "@/components/providers/locale-provider"
import { ArrowUpRight, ImageIcon, Package, X } from "lucide-react"
import { TruncatedTooltip } from "@/components/truncated-tooltip"
import type { ImageAsset, Link } from "@/lib/types"

interface LinkItemProps {
  link: Link
  onRemove: (id: string) => void
  displayAsImage: boolean
  imageAssets: ImageAsset[]
}

export function LinkItem({ link, onRemove, displayAsImage, imageAssets }: LinkItemProps) {
  const { messages } = useLocale()
  const linkedImage =
    displayAsImage && link.imageAssetId ? imageAssets.find((image) => image.id === link.imageAssetId) : null

  return (
    <article className="ops-hover-card group rounded-2xl border border-slate-200 bg-white px-3 py-3 shadow-[0_6px_16px_rgba(15,23,42,0.04)] transition-colors hover:border-slate-300 hover:bg-slate-50">
      <div className="flex items-start gap-3">
        {linkedImage ? (
          <div className="relative h-11 w-11 shrink-0 overflow-hidden rounded-xl">
            <Image
              alt={linkedImage.filename}
              className="object-cover"
              fill
              sizes="44px"
              src={linkedImage.url || "/placeholder.svg"}
              unoptimized
            />
          </div>
        ) : (
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-500">
            <Package className="h-4.5 w-4.5" />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <TruncatedTooltip
                className="text-sm font-semibold tracking-tight text-slate-950"
                text={link.orderNo}
              />
              <TruncatedTooltip
                className="mt-1 text-sm leading-5 text-slate-500"
                text={linkedImage ? linkedImage.filename : link.title}
              />
            </div>

            <div className="flex items-center gap-1">
              <span className="hidden rounded-lg bg-slate-100 p-2 text-slate-400 sm:inline-flex">
                <ArrowUpRight className="h-3.5 w-3.5" />
              </span>
              <Button
                className="ops-focus-ring h-8 w-8 rounded-lg opacity-0 transition-opacity group-hover:opacity-100 group-focus-within:opacity-100"
                onClick={(event) => {
                  event.stopPropagation()
                  onRemove(link.id)
                }}
                size="icon-sm"
                variant="ghost"
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </div>
          </div>

          <div className="mt-3 flex flex-wrap gap-2">
            <Badge className="rounded-full border-0 bg-slate-100 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-slate-600">
              {messages.labels.linkItem.linkedOrder}
            </Badge>
            {linkedImage ? (
              <Badge className="rounded-full border-0 bg-indigo-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-indigo-700">
                <ImageIcon className="h-3 w-3" />
                {messages.labels.linkItem.assetLabel}
              </Badge>
            ) : null}
            {link.imageAssetId && !linkedImage ? (
              <Badge className="rounded-full border-0 bg-indigo-50 px-2.5 py-1 text-[10px] uppercase tracking-[0.14em] text-indigo-700">
                {messages.labels.linkItem.assetConnected}
              </Badge>
            ) : null}
          </div>
        </div>
      </div>
    </article>
  )
}
