"use client"

import { useMemo, useState } from "react"
import { useLocale } from "@/components/providers/locale-provider"
import { Input } from "@/components/ui/input"
import { BookOpen, ChevronDown, ChevronRight, GitBranch, Package, Plus } from "lucide-react"
import { TruncatedTooltip } from "@/components/truncated-tooltip"
import { fuzzySearch } from "@/lib/utils"
import { LinkItem } from "@/components/link-item"
import type { ImageAsset, Link } from "@/lib/types"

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
  totalCount: number
  isFiltered?: boolean
}

const columnMeta = {
  same: {
    icon: Package,
    dot: "bg-emerald-500",
    badge: "bg-emerald-50 text-emerald-700",
  },
  relations: {
    icon: GitBranch,
    dot: "bg-indigo-500",
    badge: "bg-indigo-50 text-indigo-700",
  },
  references: {
    icon: BookOpen,
    dot: "bg-amber-500",
    badge: "bg-amber-50 text-amber-700",
  },
} as const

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
  totalCount,
  isFiltered = false,
}: LinkColumnProps) {
  const { messages } = useLocale()
  const [addLinkValue, setAddLinkValue] = useState("")
  const [showDropdown, setShowDropdown] = useState(false)

  const filteredOrders = useMemo(() => {
    if (!addLinkValue.trim()) return []

    return availableOrders
      .filter((order) => fuzzySearch(addLinkValue, order.orderNo) || fuzzySearch(addLinkValue, order.title))
      .slice(0, 5)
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

  const meta = columnMeta[type]
  const Icon = meta.icon

  const handleSelectOrder = (order: { orderNo: string; title: string }) => {
    onAddLink(order.orderNo, order.title, type)
    setAddLinkValue("")
    setShowDropdown(false)
  }

  return (
    <section className="flex h-full flex-col px-5 py-4">
      <div className="space-y-3">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0 space-y-1">
            <div className="flex items-center gap-1.5">
              <span className={`h-2 w-2 rounded-full ${meta.dot}`} />
              <h3 className="text-[13px] font-semibold text-zinc-700">{title}</h3>
            </div>
            <p className="text-[11.5px] leading-4 text-zinc-500">{description}</p>
          </div>
          <span className="shrink-0 text-[11px] text-zinc-500">
            {isFiltered ? `${links.length}/${totalCount}` : totalCount}
          </span>
        </div>

        <div className="relative">
          <Input
            className="ops-input ops-focus-ring h-8 rounded-lg pl-3 pr-9 text-[13px]"
            onBlur={() => setTimeout(() => setShowDropdown(false), 150)}
            onChange={(event) => {
              setAddLinkValue(event.target.value)
              setShowDropdown(true)
            }}
            onFocus={() => setShowDropdown(true)}
            placeholder={messages.dashboard.connections.addPlaceholder(title)}
            value={addLinkValue}
          />
          <div className="pointer-events-none absolute right-2 top-1/2 flex h-5 w-5 -translate-y-1/2 items-center justify-center rounded-md bg-zinc-100 text-zinc-500">
            <Plus className="h-3 w-3" />
          </div>

          {showDropdown && filteredOrders.length > 0 ? (
            <div className="ops-panel absolute inset-x-0 top-full z-20 mt-2 overflow-hidden rounded-xl p-2">
              {filteredOrders.map((order) => (
                <button
                  key={order.id}
                  className="ops-focus-ring w-full rounded-lg px-3 py-2.5 text-left transition-colors hover:bg-slate-50"
                  onClick={() => handleSelectOrder(order)}
                  type="button"
                >
                  <div className="text-sm font-semibold text-slate-900">{order.orderNo}</div>
                  <TruncatedTooltip className="mt-1 text-xs text-slate-500" text={order.title} />
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </div>

      <div className="ops-soft-scroll mt-4 space-y-3 overflow-y-auto pr-1">
        {Object.entries(groupedLinks).map(([group, groupLinks]) => {
          const isUngrouped = group === "ungrouped"
          const isExpanded = expandedGroups.has(group) || isUngrouped

          return (
            <div key={group} className="space-y-2">
              {!isUngrouped ? (
                <button
                  className="ops-focus-ring flex w-full items-center justify-between gap-2 rounded-lg px-2.5 py-1.5 text-left transition-colors hover:bg-zinc-50"
                  onClick={() => onToggleGroup(group)}
                  type="button"
                  aria-expanded={isExpanded}
                >
                  <div className="flex items-center gap-1.5">
                    {isExpanded ? <ChevronDown className="h-3.5 w-3.5 text-zinc-500" /> : <ChevronRight className="h-3.5 w-3.5 text-zinc-500" />}
                    <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-500">{group}</span>
                  </div>
                  <span className="text-[11px] text-zinc-300">{groupLinks.length}</span>
                </button>
              ) : null}

              {isExpanded ? (
                <div className="space-y-2">
                  {groupLinks.map((link) => (
                    <LinkItem
                      key={link.id}
                      displayAsImage={displayAsImage}
                      imageAssets={imageAssets}
                      link={link}
                      onRemove={(id) => onRemoveLink(id, type)}
                    />
                  ))}
                </div>
              ) : null}
            </div>
          )
        })}

        {links.length === 0 ? (
          <div className="flex flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-zinc-200 px-4 py-8 text-center">
            <Icon className="h-5 w-5 text-zinc-300" />
            <p className="text-[13px] text-zinc-500">
              {isFiltered ? messages.dashboard.connections.noMatches(title) : messages.dashboard.connections.noLinks(title)}
            </p>
          </div>
        ) : null}
      </div>
    </section>
  )
}
