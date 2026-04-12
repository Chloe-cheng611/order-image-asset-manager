"use client"

import { Download, FileJson, FileSpreadsheet } from "lucide-react"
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

interface ExportDropdownProps {
  sameLinks: Link[]
  relationLinks: Link[]
  referenceLinks: Link[]
}

export function ExportDropdown({ sameLinks, relationLinks, referenceLinks }: ExportDropdownProps) {
  const { toast } = useToast()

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
      title: "Exported as JSON",
      description: "Links data has been downloaded successfully.",
    })
  }

  const exportAsCSV = () => {
    const rows = [["Type", "Order No", "Title", "Group", "Image Asset ID"]]

    sameLinks.forEach((link) => {
      rows.push(["SAME", link.orderNo, link.title, link.group || "", link.imageAssetId || ""])
    })

    relationLinks.forEach((link) => {
      rows.push(["RELATIONS", link.orderNo, link.title, link.group || "", link.imageAssetId || ""])
    })

    referenceLinks.forEach((link) => {
      rows.push(["REFERENCES", link.orderNo, link.title, link.group || "", link.imageAssetId || ""])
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
      title: "Exported as CSV",
      description: "Links data has been downloaded successfully.",
    })
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="outline" size="sm" className="gap-2 bg-transparent">
          <Download className="h-4 w-4" />
          Export
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        <DropdownMenuLabel>Export Format</DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={exportAsJSON} className="gap-2">
          <FileJson className="h-4 w-4" />
          Export as JSON
        </DropdownMenuItem>
        <DropdownMenuItem onClick={exportAsCSV} className="gap-2">
          <FileSpreadsheet className="h-4 w-4" />
          Export as CSV
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
