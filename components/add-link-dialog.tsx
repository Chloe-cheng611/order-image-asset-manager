"use client"

import { useMemo, useState, useRef, useEffect } from "react"
import { Search, Layers, GitBranch, ExternalLink, Sparkles, Link2, type LucideIcon } from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useLocale } from "@/components/providers/locale-provider"
import { cn } from "@/lib/utils"
import type { LinkType } from "@/lib/types"

interface GroupConfig {
  key: LinkType
  label: string
  icon: LucideIcon
  borderCls: string
  bgCls: string
  textCls: string
}

interface Order {
  id: string
  orderNo: string
  title: string
}

interface AddLinkDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  onConfirm: (orderNo: string) => void
  linkType: LinkType | null
  availableOrders: Order[]
  excludeOrderIds: string[]
  centerOrderNo: string
  isPending?: boolean
}

const LINK_TYPE_CONFIGS: Record<LinkType, { icon: LucideIcon; borderCls: string; bgCls: string; textCls: string }> = {
  same: {
    icon: Layers,
    borderCls: "border-emerald-300",
    bgCls: "bg-emerald-50",
    textCls: "text-emerald-700",
  },
  relations: {
    icon: GitBranch,
    borderCls: "border-blue-300",
    bgCls: "bg-blue-50",
    textCls: "text-blue-700",
  },
  references: {
    icon: ExternalLink,
    borderCls: "border-orange-300",
    bgCls: "bg-orange-50",
    textCls: "text-orange-700",
  },
}

export function AddLinkDialog({
  open,
  onOpenChange,
  onConfirm,
  linkType,
  availableOrders,
  excludeOrderIds,
  centerOrderNo,
  isPending = false,
}: AddLinkDialogProps) {
  const { messages } = useLocale()
  const relation = messages.workspace.relationMap
  const [search, setSearch] = useState("")
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)

  const config = linkType ? LINK_TYPE_CONFIGS[linkType] : null
  const groupLabel = linkType
    ? relation.groupLabels[linkType as keyof typeof relation.groupLabels] ?? linkType
    : ""

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase()
    if (!q || q.length < 1) return []
    return availableOrders
      .filter(
        (o) =>
          o.orderNo !== centerOrderNo &&
          !excludeOrderIds.includes(o.id) &&
          (o.orderNo.toLowerCase().includes(q) || o.title.toLowerCase().includes(q))
      )
      .slice(0, 8)
  }, [availableOrders, search, centerOrderNo, excludeOrderIds])

  // Reset form state each time the dialog opens (syncing with the `open` prop).
  useEffect(() => {
    if (open) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSearch("")
      setSelectedOrder(null)
      // Focus input after a short delay for the animation
      setTimeout(() => inputRef.current?.focus(), 100)
    }
  }, [open])

  const handleConfirm = () => {
    if (selectedOrder) {
      onConfirm(selectedOrder.orderNo)
      setSearch("")
      setSelectedOrder(null)
    }
  }

  const handleSelectOrder = (order: Order) => {
    setSelectedOrder(order)
    setSearch(order.orderNo)
  }

  const Icon = config?.icon ?? GitBranch

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <div className="flex items-center gap-3">
            {config && (
              <div className={cn("flex h-10 w-10 shrink-0 items-center justify-center rounded-lg", config.bgCls, config.textCls)}>
                <Icon className="h-5 w-5" />
              </div>
            )}
            <div>
              <DialogTitle>{relation.addLink.dialogTitle(groupLabel)}</DialogTitle>
              <DialogDescription className="mt-1">
                {relation.addLink.dialogDescription}
              </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        <div className="space-y-3 py-2">
          <div className="relative">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={inputRef}
              className="pl-9"
              placeholder={relation.addLink.placeholder}
              value={search}
              onChange={(e) => {
                setSearch(e.target.value)
                setSelectedOrder(null)
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && selectedOrder) {
                  handleConfirm()
                }
              }}
            />
          </div>

          <div className={cn(
            "min-h-[200px] max-h-[280px] overflow-y-auto rounded-lg border",
            config?.borderCls ?? "border-zinc-200"
          )}>
            {search.trim().length === 0 ? (
              <div className="flex h-[200px] items-center justify-center text-sm text-muted-foreground">
                {relation.addLink.searching}
              </div>
            ) : filteredOrders.length === 0 ? (
              <div className="flex h-[200px] items-center justify-center text-sm text-muted-foreground">
                {relation.addLink.noResults}
              </div>
            ) : (
              <div className="divide-y divide-zinc-100">
                {filteredOrders.map((order) => {
                  const isSelected = selectedOrder?.id === order.id
                  return (
                    <button
                      key={order.id}
                      type="button"
                      className={cn(
                        "w-full px-3 py-3 text-left transition-colors hover:bg-zinc-50",
                        isSelected && config && cn(config.bgCls, "hover:" + config.bgCls)
                      )}
                      onClick={() => handleSelectOrder(order)}
                    >
                      <div className="flex items-center gap-3">
                        <div className={cn(
                          "flex h-8 w-8 shrink-0 items-center justify-center rounded-lg",
                          isSelected && config ? cn(config.bgCls, config.textCls) : "bg-zinc-100 text-zinc-500"
                        )}>
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-mono text-xs font-semibold text-zinc-500">
                            {order.orderNo}
                          </p>
                          <p className="mt-0.5 truncate text-sm font-medium text-zinc-900">
                            {order.title}
                          </p>
                        </div>
                        {isSelected && (
                          <div className={cn(
                            "flex h-5 w-5 items-center justify-center rounded-full",
                            config?.bgCls ?? "bg-emerald-50",
                            config?.textCls ?? "text-emerald-700"
                          )}>
                            <svg className="h-3 w-3" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M5 13l4 4L19 7" />
                            </svg>
                          </div>
                        )}
                      </div>
                    </button>
                  )
                })}
              </div>
            )}
          </div>

          {selectedOrder && (
            <div className={cn(
              "flex items-center gap-2 rounded-lg border px-3 py-2",
              config?.borderCls ?? "border-zinc-200",
              config?.bgCls ?? "bg-zinc-50"
            )}>
              <Icon className={cn("h-4 w-4", config?.textCls ?? "text-zinc-600")} />
              <span className="text-sm font-medium">
                <span className="font-mono text-xs text-muted-foreground">{selectedOrder.orderNo}</span>
                {" — "}
                <span>{selectedOrder.title}</span>
              </span>
            </div>
          )}
        </div>

        <DialogFooter className="gap-2 sm:gap-0">
          <Button
            type="button"
            variant="outline"
            onClick={() => onOpenChange(false)}
          >
            {messages.common.cancel}
          </Button>
          <Button
            type="button"
            disabled={!selectedOrder || isPending}
            onClick={handleConfirm}
            className={cn(
              config && "bg-indigo-600 hover:bg-indigo-700"
            )}
          >
            {relation.addLink.button}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
