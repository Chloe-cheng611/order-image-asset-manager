"use client"

import { useState, useMemo } from "react"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ChevronDown, ChevronRight, Plus } from "lucide-react"
import { cn } from "@/lib/utils"
import { fuzzySearch } from "@/lib/utils"
import { LinkItem } from "@/components/link-item"
import type { Link, ImageAsset } from "@/lib/types"

interface LinkColumnProps {
  title: string
  description: string
  links: Link[]
  type: "same" | "relations" | "references"
  onAddLink: (orderNo: string, title: string, type: "same" | "relations" | "references") => void
  onRemoveLink: (id: string, type: "same" | "relations" | "references") => void
  expandedGroups: Set<string>
  onToggleGroup: (group: string) => void
  availableOrders: { id: string; orderNo: string; title: string }[]
  displayAsImage: boolean
  imageAssets: ImageAsset[]
}

export function LinkColumn({
  title,
  description,
  links,
  type,
  onAddLink,
  onRemoveLink,
  expandedGroups,
  onToggleGroup,
  availableOrders,
  displayAsImage,
  imageAssets,
}: LinkColumnProps) {
  const [addLinkValue, setAddLinkValue] = useState("")
  const [showDropdown, setShowDropdown] = useState(false)

  const filteredOrders = useMemo(() => {
    if (!addLinkValue.trim()) return []

    return availableOrders
      .filter((order) => fuzzySearch(addLinkValue, order.orderNo) || fuzzySearch(addLinkValue, order.title))
      .slice(0, 5) // Limit to 5 results
  }, [addLinkValue, availableOrders])

  const groupedLinks = links.reduce(
    (acc, link) => {
      const group = link.group || "ungrouped"
      if (!acc[group]) acc[group] = []
      acc[group].push(link)
      return acc
    },
    {} as Record<string, Link[]>,
  )

  const getTypeColor = () => {
    switch (type) {
      case "same":
        return "border-l-blue-500"
      case "relations":
        return "border-l-green-500"
      case "references":
        return "border-l-purple-500"
      default:
        return "border-l-primary"
    }
  }

  const handleSelectOrder = (order: { orderNo: string; title: string }) => {
    onAddLink(order.orderNo, order.title, type)
    setAddLinkValue("")
    setShowDropdown(false)
  }

  return (
    <Card className={cn("flex flex-col h-full border-l-2", getTypeColor())}>
      <CardHeader className="pb-3">
        <div className="flex items-center justify-between">
          <CardTitle className="text-base font-semibold">{title}</CardTitle>
          <Badge variant="secondary" className="text-xs">
            {links.length}
          </Badge>
        </div>
        <CardDescription className="text-xs">{description}</CardDescription>
      </CardHeader>
      <CardContent className="flex-1 space-y-3 overflow-hidden flex flex-col">
        {/* Add Link Input with Typeahead */}
        <div className="relative">
          <Input
            placeholder="Type to add link..."
            value={addLinkValue}
            onChange={(e) => {
              setAddLinkValue(e.target.value)
              setShowDropdown(true)
            }}
            onFocus={() => setShowDropdown(true)}
            onBlur={() => setTimeout(() => setShowDropdown(false), 200)}
            className="text-sm h-8"
          />

          {/* Typeahead Dropdown */}
          {showDropdown && filteredOrders.length > 0 && (
            <div className="absolute top-full left-0 right-0 mt-1 bg-popover border border-border rounded-md shadow-lg z-10 max-h-48 overflow-auto">
              {filteredOrders.map((order) => (
                <button
                  key={order.id}
                  onClick={() => handleSelectOrder(order)}
                  className="w-full px-3 py-2 text-left hover:bg-accent transition-colors text-sm"
                >
                  <div className="font-medium text-foreground">{order.orderNo}</div>
                  <div className="text-xs text-muted-foreground truncate">{order.title}</div>
                </button>
              ))}
            </div>
          )}
        </div>

        {/* Links List */}
        <div className="flex-1 overflow-auto space-y-3">
          {Object.entries(groupedLinks).map(([group, groupLinks]) => (
            <div key={group} className="space-y-1">
              {/* Group Header */}
              {group !== "ungrouped" && (
                <button
                  onClick={() => onToggleGroup(group)}
                  className="flex items-center gap-1 w-full text-xs font-medium text-muted-foreground hover:text-foreground transition-colors py-1"
                >
                  {expandedGroups.has(group) ? (
                    <ChevronDown className="h-3 w-3" />
                  ) : (
                    <ChevronRight className="h-3 w-3" />
                  )}
                  <span className="capitalize">{group}</span>
                  <span className="text-muted-foreground/60">({groupLinks.length})</span>
                </button>
              )}

              {/* Group Links */}
              {(expandedGroups.has(group) || group === "ungrouped") && (
                <div className="space-y-1">
                  {groupLinks.map((link) => (
                    <LinkItem
                      key={link.id}
                      link={link}
                      onRemove={(id) => onRemoveLink(id, type)}
                      displayAsImage={displayAsImage}
                      imageAssets={imageAssets}
                    />
                  ))}
                </div>
              )}
            </div>
          ))}

          {links.length === 0 && (
            <div className="text-center py-12 text-sm text-muted-foreground">
              <div className="inline-flex items-center justify-center w-12 h-12 rounded-full bg-muted/50 mb-3">
                <Plus className="h-5 w-5" />
              </div>
              <p className="font-medium mb-1">No links yet</p>
              <p className="text-xs">Type in the input above to add your first link</p>
            </div>
          )}
        </div>
      </CardContent>
    </Card>
  )
}
