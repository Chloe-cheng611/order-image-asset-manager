"use client"

import { useState, useTransition } from "react"
import { Bookmark, Trash2 } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { deleteSavedView, saveSavedView } from "@/lib/actions"
import type { JsonValue, SavedView, SavedViewScope } from "@/lib/types"

interface SavedViewControlsProps {
  scope: SavedViewScope
  savedViews: SavedView[]
  currentFilters: Record<string, JsonValue | undefined>
  basePath?: string
  orderNo?: string
  onApply?: (filters: Record<string, JsonValue | undefined>) => void
  className?: string
}

function hrefFromFilters(basePath: string, filters: Record<string, JsonValue | undefined>) {
  const query = new URLSearchParams()

  for (const [key, value] of Object.entries(filters)) {
    if (value === undefined || value === null || value === "" || value === "all") continue
    query.set(key, String(value))
  }

  const suffix = query.toString()
  return suffix ? `${basePath}?${suffix}` : basePath
}

export function SavedViewControls({
  scope,
  savedViews,
  currentFilters,
  basePath,
  orderNo,
  onApply,
  className,
}: SavedViewControlsProps) {
  const { messages } = useLocale()
  const savedView = messages.workspace.savedView
  const { toast } = useToast()
  const [views, setViews] = useState(savedViews)
  const [name, setName] = useState("")
  const [selectedId, setSelectedId] = useState(savedViews[0]?.id ?? "")
  const [isPending, startTransition] = useTransition()
  const selectedView = views.find((view) => view.id === selectedId) ?? null

  const handleSave = () => {
    const nextName = name.trim()
    if (!nextName || isPending) return

    startTransition(async () => {
      const result = await saveSavedView({ scope, name: nextName, filters: currentFilters, orderNo })
      if (!result.success) {
        toast({ title: savedView.toasts.saveFailed, description: result.error, variant: "destructive" })
        return
      }

      setViews((cur) => {
        const withoutCurrent = cur.filter((view) => view.id !== result.data.savedView.id)
        return [result.data.savedView, ...withoutCurrent]
      })
      setSelectedId(result.data.savedView.id)
      setName("")
      toast({ title: savedView.toasts.saveSuccess, description: result.data.savedView.name })
    })
  }

  const handleApply = () => {
    if (!selectedView) return
    if (onApply) {
      onApply(selectedView.filters)
      return
    }
    if (basePath) {
      window.location.assign(hrefFromFilters(basePath, selectedView.filters))
    }
  }

  const handleDelete = () => {
    if (!selectedView || isPending) return
    startTransition(async () => {
      const result = await deleteSavedView(selectedView.id)
      if (!result.success) {
        toast({ title: savedView.toasts.deleteFailed, description: result.error, variant: "destructive" })
        return
      }
      setViews((cur) => cur.filter((view) => view.id !== selectedView.id))
      setSelectedId("")
      toast({ title: savedView.toasts.deleteSuccess })
    })
  }

  return (
    <div className={className}>
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <Bookmark className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <Input
            className="h-8 w-40 rounded-lg border-zinc-200 pl-8 text-xs"
            disabled={isPending}
            maxLength={80}
            onChange={(event) => setName(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === "Enter") handleSave()
            }}
            placeholder={savedView.namePlaceholder}
            value={name}
          />
        </div>
        <Button
          className="h-8 rounded-lg bg-white px-2.5 text-xs text-zinc-600 shadow-none"
          disabled={!name.trim() || isPending}
          onClick={handleSave}
          size="sm"
          type="button"
          variant="outline"
        >
          {savedView.save}
        </Button>
        <select
          className="h-8 max-w-44 rounded-lg border border-zinc-200 bg-white px-2 text-xs text-zinc-600 outline-none focus:ring-1 focus:ring-indigo-300"
          disabled={views.length === 0 || isPending}
          onChange={(event) => setSelectedId(event.target.value)}
          value={selectedId}
        >
          <option value="">{savedView.savedViewsOption}</option>
          {views.map((view) => (
            <option key={view.id} value={view.id}>
              {view.name}
            </option>
          ))}
        </select>
        <Button
          className="h-8 rounded-lg bg-white px-2.5 text-xs text-zinc-600 shadow-none"
          disabled={!selectedView || isPending}
          onClick={handleApply}
          size="sm"
          type="button"
          variant="outline"
        >
          {savedView.apply}
        </Button>
        <Button
          className="h-8 w-8 rounded-lg border-zinc-200 bg-white p-0 text-zinc-400 shadow-none hover:text-rose-600"
          disabled={!selectedView || isPending}
          onClick={handleDelete}
          size="sm"
          title={savedView.deleteTitle}
          type="button"
          variant="outline"
        >
          <Trash2 className="h-3.5 w-3.5" />
        </Button>
      </div>
    </div>
  )
}
