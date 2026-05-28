"use client"

import { useCallback, useEffect, useMemo, useRef, useState } from "react"
import Uppy, { type UppyFile } from "@uppy/core"
import { ArrowDown, CheckCircle2, FileImage, ImagePlus, Loader2, Trash2, UploadCloud, XCircle } from "lucide-react"

import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import type { AuditLogEntry, ImageAsset, Order } from "@/lib/types"

interface UploadMeta extends Record<string, unknown> {
  orderId: string
  assetRole: ImageAsset["assetRole"]
  tags: string
  note: string
}

interface AssetUploadResponse extends Record<string, unknown> {
  success: boolean
  error?: string
  asset?: ImageAsset
  auditLogEntry?: AuditLogEntry
  assetStatus?: Order["assetStatus"]
}

interface UploadQueueItem {
  id: string
  name: string
  progress: number
  size: number | null
  status: "queued" | "uploading" | "complete" | "error"
  type: string | null
  error?: string
  previewUrl?: string
}

interface AssetUploadDialogProps {
  orderId: string
  onUploaded: (payload: {
    asset: ImageAsset
    auditLogEntry: AuditLogEntry
    assetStatus: Order["assetStatus"]
  }) => void
}

const assetRoleOptions: ImageAsset["assetRole"][] = ["hero", "detail", "lifestyle", "reference"]

function formatBytes(size: number | null) {
  if (!size) return "Unknown size"

  const units = ["B", "KB", "MB", "GB"]
  let value = size
  let unitIndex = 0

  while (value >= 1024 && unitIndex < units.length - 1) {
    value /= 1024
    unitIndex += 1
  }

  return `${value.toFixed(value >= 10 || unitIndex === 0 ? 0 : 1)} ${units[unitIndex]}`
}

function toQueueItem(
  file: UppyFile<UploadMeta, AssetUploadResponse>,
  previewUrl?: string,
): UploadQueueItem {
  return {
    id: file.id,
    name: file.name ?? "Untitled image",
    progress: file.progress?.percentage ?? 0,
    size: file.size ?? null,
    status: file.progress?.uploadComplete ? "complete" : file.progress?.uploadStarted ? "uploading" : "queued",
    type: file.type ?? null,
    previewUrl,
  }
}

export function AssetUploadDialog({ orderId, onUploaded }: AssetUploadDialogProps) {
  const { messages } = useLocale()
  const { toast } = useToast()
  const assetMessages = messages.dashboard.panels.assets
  const [open, setOpen] = useState(false)
  const [assetRole, setAssetRole] = useState<ImageAsset["assetRole"]>("reference")
  const [tags, setTags] = useState("")
  const [note, setNote] = useState("")
  const [isDragging, setIsDragging] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [queue, setQueue] = useState<UploadQueueItem[]>([])
  const fileInputRef = useRef<HTMLInputElement>(null)
  const previewUrlsRef = useRef<Map<string, string>>(new Map())

  const uppy = useMemo(() => {
    return new Uppy<UploadMeta, AssetUploadResponse>({
      autoProceed: false,
      allowMultipleUploadBatches: true,
      restrictions: {
        allowedFileTypes: ["image/*"],
        maxFileSize: 10 * 1024 * 1024,
      },
    })
  }, [])

  useEffect(() => {
    uppy.setMeta({
      orderId,
      assetRole,
      tags,
      note,
    })
  }, [assetRole, note, orderId, tags, uppy])

  const syncQueue = useCallback(() => {
    const files = uppy.getFiles()
    const liveIds = new Set(files.map((file) => file.id))

    for (const [id, url] of previewUrlsRef.current.entries()) {
      if (!liveIds.has(id)) {
        URL.revokeObjectURL(url)
        previewUrlsRef.current.delete(id)
      }
    }

    setQueue(
      files.map((file) => {
        let previewUrl = previewUrlsRef.current.get(file.id)
        if (!previewUrl && file.data instanceof Blob && file.type?.startsWith("image/")) {
          previewUrl = URL.createObjectURL(file.data)
          previewUrlsRef.current.set(file.id, previewUrl)
        }
        return toQueueItem(file, previewUrl)
      }),
    )
  }, [uppy])

  useEffect(() => {
    const handleRestrictionFailed = (_file: UppyFile<UploadMeta, AssetUploadResponse> | undefined, error: Error) => {
      toast({
        title: assetMessages.uploadFailed,
        description: error.message,
        variant: "destructive",
      })
    }

    uppy.on("file-added", syncQueue)
    uppy.on("file-removed", syncQueue)
    uppy.on("restriction-failed", handleRestrictionFailed)

    return () => {
      uppy.off("file-added", syncQueue)
      uppy.off("file-removed", syncQueue)
      uppy.off("restriction-failed", handleRestrictionFailed)
    }
  }, [assetMessages.uploadFailed, syncQueue, toast, uppy])

  useEffect(() => {
    const urlsRef = previewUrlsRef
    return () => {
      for (const url of urlsRef.current.values()) {
        URL.revokeObjectURL(url)
      }
      urlsRef.current.clear()
      uppy.destroy()
    }
  }, [uppy])

  const addFiles = (files: FileList | File[]) => {
    Array.from(files).forEach((file) => {
      try {
        uppy.addFile({
          data: file,
          name: file.name,
          type: file.type,
        })
      } catch (error) {
        toast({
          title: assetMessages.uploadFailed,
          description: error instanceof Error ? error.message : assetMessages.uploadFailed,
          variant: "destructive",
        })
      }
    })
  }

  const handleUpload = async () => {
    if (!queue.length || isUploading) return

    const filesToUpload = uppy
      .getFiles()
      .filter((file) => queue.some((item) => item.id === file.id && item.status !== "complete" && item.status !== "uploading"))

    if (!filesToUpload.length) return

    setIsUploading(true)
    let successCount = 0

    try {
      for (const file of filesToUpload) {
        setQueue((currentQueue) =>
          currentQueue.map((item) =>
            item.id === file.id ? { ...item, status: "uploading", progress: 10, error: undefined } : item,
          ),
        )

        if (!(file.data instanceof Blob)) {
          const errorMessage = assetMessages.uploadFailed

          setQueue((currentQueue) =>
            currentQueue.map((item) =>
              item.id === file.id ? { ...item, status: "error", progress: 100, error: errorMessage } : item,
            ),
          )
          toast({
            title: assetMessages.uploadFailed,
            description: errorMessage,
            variant: "destructive",
          })
          continue
        }

        const formData = new FormData()
        formData.append("orderId", orderId)
        formData.append("assetRole", assetRole)
        formData.append("tags", tags)
        formData.append("note", note)
        formData.append("file", file.data, file.name ?? "image")

        const response = await fetch("/api/assets/upload", {
          method: "POST",
          body: formData,
          credentials: "same-origin",
        })
        const body = (await response.json().catch(() => null)) as AssetUploadResponse | null

        if (!response.ok || !body?.success || !body.asset || !body.auditLogEntry) {
          const errorMessage = body?.error || `${assetMessages.uploadFailed} (${response.status})`

          setQueue((currentQueue) =>
            currentQueue.map((item) =>
              item.id === file.id ? { ...item, status: "error", progress: 100, error: errorMessage } : item,
            ),
          )
          toast({
            title: assetMessages.uploadFailed,
            description: errorMessage,
            variant: "destructive",
          })
          continue
        }

        setQueue((currentQueue) =>
          currentQueue.map((item) =>
            item.id === file.id ? { ...item, status: "complete", progress: 100, error: undefined } : item,
          ),
        )
        onUploaded({
          asset: body.asset,
          auditLogEntry: body.auditLogEntry,
          assetStatus: body.assetStatus ?? "partial",
        })
        successCount += 1
      }
    } finally {
      setIsUploading(false)
      if (successCount > 0) {
        toast({
          title: assetMessages.uploadComplete,
          description: assetMessages.uploadBatchSuccess(successCount),
        })
      }
    }
  }

  const handleClearCompleted = () => {
    const completedIds = new Set(queue.filter((item) => item.status === "complete").map((item) => item.id))

    uppy.getFiles().forEach((file) => {
      if (completedIds.has(file.id)) {
        uppy.removeFile(file.id)
      }
    })
  }

  const queuedCount = queue.filter((item) => item.status !== "complete").length
  const completedCount = queue.filter((item) => item.status === "complete").length

  return (
    <Dialog open={open} onOpenChange={setOpen}>
      <DialogTrigger asChild>
        <Button className="ops-focus-ring h-9 rounded-lg bg-indigo-600 px-3 text-white hover:bg-indigo-700" size="sm">
          <ImagePlus className="h-4 w-4" />
          {assetMessages.upload}
        </Button>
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

        <div className="min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-3">
              <Label className="ops-kicker text-[0.68rem]">{assetMessages.assetRole}</Label>
              <span className="text-xs text-slate-400">{assetMessages.maxFileHint}</span>
            </div>

            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {assetRoleOptions.map((role) => {
                const isSelected = assetRole === role

                return (
                  <button
                    key={role}
                    aria-pressed={isSelected}
                    className={cn(
                      "ops-focus-ring rounded-2xl border px-3 py-3 text-left text-sm font-medium transition-all",
                      isSelected
                        ? "border-indigo-600 bg-indigo-600 text-white shadow-md"
                        : "border-slate-200 bg-white text-slate-700 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm",
                    )}
                    onClick={() => setAssetRole(role)}
                    type="button"
                  >
                    {assetMessages.roleLabels[role]}
                  </button>
                )
              })}
            </div>
          </div>

          <div className="grid gap-3 md:grid-cols-2">
            <div className="space-y-2">
              <Label className="ops-kicker text-[0.68rem]" htmlFor="asset-tags">
                {assetMessages.uploadTags}
              </Label>
              <Input
                id="asset-tags"
                className="ops-input ops-focus-ring h-10 rounded-xl px-3 text-sm"
                onChange={(event) => setTags(event.target.value)}
                placeholder={assetMessages.uploadTagsPlaceholder}
                value={tags}
              />
            </div>

            <div className="space-y-2">
              <Label className="ops-kicker text-[0.68rem]" htmlFor="asset-note">
                {assetMessages.uploadNote}
              </Label>
              <Textarea
                id="asset-note"
                className="ops-input ops-focus-ring min-h-20 resize-none rounded-xl px-3 py-3 text-sm"
                onChange={(event) => setNote(event.target.value)}
                placeholder={assetMessages.uploadNotePlaceholder}
                value={note}
              />
            </div>
          </div>

          <button
            className={cn(
              "ops-focus-ring flex min-h-56 w-full flex-col items-center justify-center rounded-[1.5rem] border border-dashed px-6 py-8 text-center transition-all",
              isDragging
                ? "border-indigo-500 bg-indigo-50"
                : "border-slate-300 bg-slate-50 hover:-translate-y-0.5 hover:border-slate-400 hover:bg-white hover:shadow-md",
            )}
            onClick={() => fileInputRef.current?.click()}
            onDragLeave={(event) => {
              event.preventDefault()
              setIsDragging(false)
            }}
            onDragOver={(event) => {
              event.preventDefault()
              setIsDragging(true)
            }}
            onDrop={(event) => {
              event.preventDefault()
              setIsDragging(false)
              addFiles(event.dataTransfer.files)
            }}
            type="button"
          >
            <input
              ref={fileInputRef}
              accept="image/*"
              className="sr-only"
              multiple
              onChange={(event) => {
                if (event.currentTarget.files) {
                  addFiles(event.currentTarget.files)
                }
                event.currentTarget.value = ""
              }}
              type="file"
            />
            <span className="flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-slate-700 shadow-sm">
              <UploadCloud className="h-6 w-6" />
            </span>
            <span className="mt-4 text-base font-semibold text-slate-950">{assetMessages.dropzoneTitle}</span>
            <span className="mt-2 max-w-md text-sm leading-6 text-slate-500">{assetMessages.dropzoneDescription}</span>
          </button>

          {queue.length ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3">
                <div>
                  <p className="ops-kicker">{assetMessages.uploadQueue}</p>
                  <p className="mt-1 text-xs text-slate-500">
                    {completedCount ? assetMessages.uploadQueueSummary(completedCount, queue.length) : assetMessages.uploadQueueReady(queuedCount)}
                  </p>
                </div>
                {completedCount ? (
                  <Button
                    className="ops-focus-ring rounded-xl border-slate-200 bg-white px-3 text-slate-600 shadow-none hover:bg-slate-50"
                    onClick={handleClearCompleted}
                    size="sm"
                    type="button"
                    variant="outline"
                  >
                    {assetMessages.clearCompleted}
                  </Button>
                ) : null}
              </div>

              {queuedCount > 0 && !isUploading ? (
                <div className="flex items-center gap-2.5 rounded-xl border border-indigo-200 bg-indigo-50/70 px-3 py-2.5 text-xs font-medium text-indigo-700">
                  <ArrowDown className="h-4 w-4 shrink-0 animate-bounce text-indigo-600" />
                  <span>{assetMessages.uploadReadyHint}</span>
                </div>
              ) : null}

              <div className="space-y-2">
                {queue.map((item) => (
                  <article
                    key={item.id}
                    className={cn(
                      "rounded-2xl border bg-white p-3 transition-colors",
                      item.status === "complete"
                        ? "border-emerald-200 bg-emerald-50/40"
                        : item.status === "error"
                          ? "border-rose-200 bg-rose-50/40"
                          : "border-slate-200",
                    )}
                  >
                    <div className="flex items-start gap-3">
                      <div className="relative flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-slate-100 text-slate-500">
                        {item.previewUrl ? (
                          <img
                            alt=""
                            src={item.previewUrl}
                            className={cn(
                              "h-full w-full object-cover",
                              item.status === "uploading" && "opacity-70",
                            )}
                          />
                        ) : (
                          <FileImage className="h-5 w-5" />
                        )}
                        {item.status === "uploading" ? (
                          <div className="absolute inset-0 flex items-center justify-center bg-black/15">
                            <Loader2 className="h-4 w-4 animate-spin text-white" />
                          </div>
                        ) : null}
                      </div>
                      <div className="min-w-0 flex-1">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="truncate text-sm font-semibold text-slate-950">{item.name}</p>
                            <div className="mt-1 flex items-center gap-2 text-xs text-slate-500">
                              <span>{formatBytes(item.size)}</span>
                              {item.status === "complete" ? (
                                <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-emerald-700">
                                  <CheckCircle2 className="h-3 w-3" />
                                  {assetMessages.uploadedBadge}
                                </span>
                              ) : null}
                            </div>
                          </div>
                          <div className="flex items-center gap-2">
                            {item.status === "complete" ? (
                              <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                            ) : item.status === "error" ? (
                              <XCircle className="h-4 w-4 text-rose-600" />
                            ) : item.status === "uploading" ? (
                              <Loader2 className="h-4 w-4 animate-spin text-slate-500" />
                            ) : (
                              <button
                                aria-label={`Remove ${item.name}`}
                                className="ops-focus-ring rounded-lg p-1.5 text-slate-400 transition hover:bg-slate-100 hover:text-slate-700"
                                onClick={() => uppy.removeFile(item.id)}
                                type="button"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            )}
                          </div>
                        </div>
                        <div className="mt-3 h-2 overflow-hidden rounded-full bg-slate-100">
                          <div
                            className={cn(
                              "h-full rounded-full transition-all",
                              item.status === "error"
                                ? "bg-rose-400"
                                : item.status === "complete"
                                  ? "bg-emerald-500"
                                  : "bg-indigo-600",
                            )}
                            style={{ width: `${item.progress}%` }}
                          />
                        </div>
                        {item.error ? <p className="mt-2 text-xs leading-5 text-rose-600">{item.error}</p> : null}
                      </div>
                    </div>
                  </article>
                ))}
              </div>
            </div>
          ) : null}
        </div>

        <div className="shrink-0 border-t border-slate-200 bg-white px-5 py-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs text-slate-500">{assetMessages.uploadFooter}</p>
            <div className="flex gap-2">
              <Button
                className="ops-focus-ring rounded-xl border-slate-200 bg-white px-4 text-slate-700 shadow-none hover:bg-slate-50"
                onClick={() => setOpen(false)}
                type="button"
                variant="outline"
              >
                {messages.common.cancel}
              </Button>
              <div className="relative">
                {queuedCount > 0 && !isUploading ? (
                  <span
                    aria-hidden="true"
                    className="absolute -inset-1 -z-10 animate-pulse rounded-2xl bg-indigo-500/30 blur-md"
                  />
                ) : null}
                <Button
                  className={cn(
                    "ops-focus-ring rounded-xl bg-indigo-600 px-4 text-white hover:bg-indigo-700",
                    queuedCount > 0 && !isUploading && "shadow-lg shadow-indigo-500/40 ring-2 ring-indigo-300/60",
                  )}
                  disabled={!queue.length || queuedCount === 0 || isUploading}
                  onClick={handleUpload}
                  type="button"
                >
                  {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <UploadCloud className="h-4 w-4" />}
                  {assetMessages.uploadButton}
                </Button>
              </div>
            </div>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
