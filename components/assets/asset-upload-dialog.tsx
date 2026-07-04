"use client"

import { useState, type ReactNode } from "react"
import dynamic from "next/dynamic"
import { ImagePlus, Loader2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { useLocale } from "@/components/providers/locale-provider"
import type { AuditLogEntry, ImageAsset, Order } from "@/lib/types"

export interface AssetUploadedPayload {
  asset: ImageAsset
  auditLogEntry: AuditLogEntry
  assetStatus: Order["assetStatus"]
}

// Uppy and the upload form are heavy, so they live in a separate chunk that
// only loads once the dialog is actually opened. Read-only visits never pay for it.
const AssetUploadDialogBody = dynamic(
  () => import("@/components/assets/asset-upload-dialog-body").then((module) => module.AssetUploadDialogBody),
  {
    ssr: false,
    loading: () => (
      <div className="flex min-h-64 flex-1 items-center justify-center px-5 py-5">
        <Loader2 aria-hidden="true" className="h-5 w-5 animate-spin text-slate-400" />
      </div>
    ),
  },
)

interface AssetUploadDialogProps {
  orderId: string
  onUploaded: (payload: AssetUploadedPayload) => void
  /** Optional custom trigger element (must accept a ref — e.g. a button). Falls back to the default upload button. */
  trigger?: ReactNode
}

export function AssetUploadDialog({ orderId, onUploaded, trigger }: AssetUploadDialogProps) {
  const { messages } = useLocale()
  const assetMessages = messages.dashboard.panels.assets
  const [open, setOpen] = useState(false)

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        {trigger ?? (
          <Button className="ops-focus-ring h-9 rounded-lg bg-indigo-600 px-3 text-white hover:bg-indigo-700" size="sm">
            <ImagePlus className="h-4 w-4" />
            {assetMessages.upload}
          </Button>
        )}
      </DialogTrigger>
      <DialogContent className="flex max-h-[88vh] max-w-3xl flex-col overflow-hidden rounded-[1.75rem] border-slate-200 bg-white p-0 shadow-2xl">
        <DialogHeader className="shrink-0 border-b border-slate-200 bg-gradient-to-br from-slate-50 to-white px-5 py-5">
          <DialogTitle className="text-xl font-semibold tracking-tight text-slate-950">
            {assetMessages.uploadTitle}
          </DialogTitle>
          <DialogDescription className="text-sm leading-6 text-slate-500">
            {assetMessages.uploadDescription}
          </DialogDescription>
        </DialogHeader>
        <AssetUploadDialogBody orderId={orderId} onUploaded={onUploaded} onClose={() => setOpen(false)} />
      </DialogContent>
    </Dialog>
  )
}
