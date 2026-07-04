"use client"

import { useTransition } from "react"
import { Download } from "lucide-react"

import { SavedViewControls } from "@/components/workspace/saved-view-controls"
import { Button } from "@/components/ui/button"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { exportOrderListCsv } from "@/lib/actions"
import type { JsonValue, Order, SavedView } from "@/lib/types"

interface OrderListToolbarActionsProps {
  savedViews: SavedView[]
  currentFilters: {
    q?: string
    status?: string
    reviewStatus?: Order["reviewStatus"] | "all"
    assetStatus?: Order["assetStatus"] | "all"
  }
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob([content], { type: "text/csv;charset=utf-8" })
  const url = URL.createObjectURL(blob)
  const link = document.createElement("a")
  link.href = url
  link.download = filename
  link.click()
  URL.revokeObjectURL(url)
}

export function OrderListToolbarActions({ savedViews, currentFilters }: OrderListToolbarActionsProps) {
  const { messages } = useLocale()
  const csv = messages.workspace.csv
  const { toast } = useToast()
  const [isPending, startTransition] = useTransition()

  const handleExport = () => {
    if (isPending) return
    startTransition(async () => {
      const result = await exportOrderListCsv({
        query: currentFilters.q,
        status: currentFilters.status,
        reviewStatus: currentFilters.reviewStatus,
        assetStatus: currentFilters.assetStatus,
      })

      if (!result.success) {
        toast({ title: csv.failed, description: result.error, variant: "destructive" })
        return
      }

      downloadCsv(result.data.filename, result.data.content)
      toast({
        title: csv.success,
        description: `${csv.rowCount(result.data.rowCount)}${result.data.truncated ? csv.limitSuffix : ""}`,
      })
    })
  }

  return (
    <div className="flex w-full flex-wrap items-center justify-end gap-2 xl:w-auto">
      <SavedViewControls
        basePath="/orders"
        className="w-full min-w-0 sm:w-auto"
        currentFilters={currentFilters as Record<string, JsonValue | undefined>}
        savedViews={savedViews}
        scope="order_list"
      />
      <Button
        className="h-8 rounded-lg border-zinc-200 bg-white px-2.5 text-xs text-zinc-600 shadow-none hover:bg-zinc-50"
        disabled={isPending}
        onClick={handleExport}
        size="sm"
        type="button"
        variant="outline"
      >
        <Download className="h-3.5 w-3.5" />
        {csv.label}
      </Button>
    </div>
  )
}
