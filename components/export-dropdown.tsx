"use client"

import { Download, FileJson, FileSpreadsheet } from "lucide-react"
import { useLocale } from "@/components/providers/locale-provider"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { useToast } from "@/hooks/use-toast"
import type { Link } from "@/lib/types"
import { cn } from "@/lib/utils"

interface ExportDropdownProps {
  sameLinks: Link[]
  relationLinks: Link[]
  referenceLinks: Link[]
  className?: string
}

export function ExportDropdown({ sameLinks, relationLinks, referenceLinks, className }: ExportDropdownProps) {
  const { toast } = useToast()
  const { messages } = useLocale()

  const exportAsJSON = () => {
    const data = {
      exportDate: new Date().toISOString(),
      same: sameLinks,
      relations: relationLinks,
      references: referenceLinks,
    }

    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `order-links-${new Date().toISOString().split("T")[0]}.json`
    link.click()
    URL.revokeObjectURL(url)

    toast({
      title: messages.dashboard.export.jsonSuccessTitle,
      description: messages.dashboard.export.exportSuccessDescription,
    })
  }

  const exportAsCSV = () => {
    const rows: string[][] = [messages.dashboard.export.csvHeaders]

    sameLinks.forEach((link) => {
      rows.push([messages.labels.columns.same, link.orderNo, link.title, link.group || "", link.imageAssetId || ""])
    })

    relationLinks.forEach((link) => {
      rows.push([messages.labels.columns.relations, link.orderNo, link.title, link.group || "", link.imageAssetId || ""])
    })

    referenceLinks.forEach((link) => {
      rows.push([messages.labels.columns.references, link.orderNo, link.title, link.group || "", link.imageAssetId || ""])
    })

    const csvContent = rows.map((row) => row.map((cell) => `"${cell}"`).join(",")).join("\n")

    const blob = new Blob([csvContent], { type: "text/csv" })
    const url = URL.createObjectURL(blob)
    const link = document.createElement("a")
    link.href = url
    link.download = `order-links-${new Date().toISOString().split("T")[0]}.csv`
    link.click()
    URL.revokeObjectURL(url)

    toast({
      title: messages.dashboard.export.csvSuccessTitle,
      description: messages.dashboard.export.exportSuccessDescription,
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className={cn("ops-focus-ring gap-2 bg-transparent", className)}>
          <Download className="h-4 w-4" />
          {messages.dashboard.export.label}
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>{messages.dashboard.export.formatTitle}</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={exportAsJSON} className="gap-2">
          <FileJson className="h-4 w-4" />
          {messages.dashboard.export.json}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={exportAsCSV} className="gap-2">
          <FileSpreadsheet className="h-4 w-4" />
          {messages.dashboard.export.csv}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
