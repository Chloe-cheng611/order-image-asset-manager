"use client"

import { useMemo, useState, useTransition, type FormEvent } from "react"
import { RotateCcw, Save } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { useLocale } from "@/components/providers/locale-provider"
import { updateImageAssetMeta } from "@/lib/actions"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import type { AuditLogEntry, ImageAsset, Order } from "@/lib/types"

interface AssetMetaFormProps {
  asset: ImageAsset
  onSaved: (payload: {
    asset: ImageAsset
    assetStatus: Order["assetStatus"]
    auditLogEntry: AuditLogEntry
  }) => void
}

const assetRoleOptions: ImageAsset["assetRole"][] = ["hero", "detail", "lifestyle", "reference"]

function parseTags(value: string) {
  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 12)
}

export function AssetMetaForm({ asset, onSaved }: AssetMetaFormProps) {
  const { messages } = useLocale()
  const { toast } = useToast()
  const assetMessages = messages.dashboard.panels.assets
  const [isPending, startTransition] = useTransition()
  const [assetRole, setAssetRole] = useState<ImageAsset["assetRole"]>(asset.assetRole)
  const [tagsText, setTagsText] = useState(asset.tags.join(", "))
  const [note, setNote] = useState(asset.note)

  const normalizedTags = useMemo(() => parseTags(tagsText), [tagsText])
  const normalizedNote = note.trim()
  const isDirty =
    assetRole !== asset.assetRole ||
    normalizedNote !== asset.note ||
    normalizedTags.join("\u0000") !== asset.tags.join("\u0000")

  const resetForm = () => {
    setAssetRole(asset.assetRole)
    setTagsText(asset.tags.join(", "))
    setNote(asset.note)
  }

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()

    if (!isDirty || isPending) return

    startTransition(async () => {
      const result = await updateImageAssetMeta(asset.id, {
        assetRole,
        note: normalizedNote,
        tags: normalizedTags,
      })

      if (!result.success || !result.asset || !result.assetStatus || !result.auditLogEntry) {
        toast({
          title: assetMessages.metaSaveFailed,
          description: result.error || messages.dashboard.toasts.error,
          variant: "destructive",
        })
        return
      }

      onSaved({
        asset: result.asset,
        assetStatus: result.assetStatus,
        auditLogEntry: result.auditLogEntry,
      })
      toast({
        title: assetMessages.metaSaved,
        description: assetMessages.metaSavedDescription(result.asset.filename),
      })
    })
  }

  return (
    <form className="space-y-4 rounded-2xl border border-slate-200 bg-white p-4" onSubmit={handleSubmit}>
      <div className="space-y-1">
        <p className="ops-kicker">{assetMessages.metaTitle}</p>
        <p className="text-sm leading-6 text-slate-500">{assetMessages.metaDescription}</p>
      </div>

      <div className="space-y-2">
        <Label className="ops-kicker text-[0.68rem]">{assetMessages.assetRole}</Label>
        <div className="grid grid-cols-2 gap-2">
          {assetRoleOptions.map((role) => (
            <button
              key={role}
              aria-pressed={assetRole === role}
              className={cn(
                "ops-focus-ring rounded-xl border px-3 py-2 text-left text-sm font-medium transition-all",
                assetRole === role
                  ? "border-indigo-600 bg-indigo-600 text-white shadow-sm"
                  : "border-slate-200 bg-white text-slate-600 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-sm",
                (isPending || asset.isHero) && "cursor-not-allowed opacity-60 hover:translate-y-0 hover:shadow-none",
              )}
              disabled={isPending || asset.isHero}
              onClick={() => setAssetRole(role)}
              type="button"
            >
              {assetMessages.roleLabels[role]}
            </button>
          ))}
        </div>
        <p className="text-xs leading-5 text-slate-400">{assetMessages.roleHelp}</p>
      </div>

      <div className="space-y-2">
        <Label className="ops-kicker text-[0.68rem]" htmlFor={`asset-tags-${asset.id}`}>
          {assetMessages.tags}
        </Label>
        <Input
          className="ops-input ops-focus-ring h-10 rounded-xl px-3 text-sm"
          disabled={isPending}
          id={`asset-tags-${asset.id}`}
          onChange={(event) => setTagsText(event.target.value)}
          placeholder={assetMessages.uploadTagsPlaceholder}
          value={tagsText}
        />
        <p className="text-xs leading-5 text-slate-400">{assetMessages.tagsHelp}</p>
      </div>

      <div className="space-y-2">
        <Label className="ops-kicker text-[0.68rem]" htmlFor={`asset-note-${asset.id}`}>
          {assetMessages.note}
        </Label>
        <Textarea
          className="ops-input ops-focus-ring min-h-24 resize-none rounded-xl px-3 py-3 text-sm"
          disabled={isPending}
          id={`asset-note-${asset.id}`}
          maxLength={500}
          onChange={(event) => setNote(event.target.value)}
          placeholder={assetMessages.uploadNotePlaceholder}
          value={note}
        />
      </div>

      <div className="flex flex-wrap gap-2">
        <Button
          className="ops-focus-ring rounded-xl bg-indigo-600 px-4 text-white hover:bg-indigo-700"
          disabled={!isDirty || isPending}
          size="sm"
          type="submit"
        >
          <Save className="h-3.5 w-3.5" />
          {assetMessages.saveMeta}
        </Button>
        <Button
          className="ops-focus-ring rounded-xl border-slate-200 bg-white px-4 text-slate-700 shadow-none hover:bg-slate-50"
          disabled={!isDirty || isPending}
          onClick={resetForm}
          size="sm"
          type="button"
          variant="outline"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {assetMessages.resetMeta}
        </Button>
      </div>
    </form>
  )
}
