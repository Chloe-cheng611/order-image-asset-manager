"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import { useEffect, useMemo, useRef, useState, useTransition, type CSSProperties } from "react"
import {
  Check,
  ClipboardList,
  ExternalLink,
  GitBranch,
  ImageIcon,
  Info,
  Layers,
  Link2,
  Maximize2,
  Minus,
  Package,
  Plus,
  RotateCcw,
  Search,
  Sparkles,
  X,
  ZoomIn,
  ZoomOut,
  type LucideIcon,
} from "lucide-react"

import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { RemoveLinkDialog } from "@/components/remove-link-dialog"
import { useLocale } from "@/components/providers/locale-provider"
import { useToast } from "@/hooks/use-toast"
import { useRealtimeRefresh } from "@/hooks/use-realtime-refresh"
import { addLink, removeLink, resolveCandidate } from "@/lib/actions"
import { canResolveCandidate } from "@/lib/permissions"
import type { Messages } from "@/lib/i18n/messages"
import { cn } from "@/lib/utils"
import type { Candidate, LinkType, ProfileRole, RelationEdge, RelationMapData } from "@/lib/types"

type GroupKey = LinkType | "referencedBy" | "candidates"
type RelationItemKind = "link" | "candidate"
type RelationMapMessages = Messages["workspace"]["relationMap"]

interface GroupConfig {
  key: GroupKey
  label: string
  icon: LucideIcon
  lineColor: string
  borderCls: string
  bgCls: string
  textCls: string
  badgeCls: string
  selectedCls: string
  canAdd: boolean
  canRemove: boolean
  dashed?: boolean
}

interface RelationMapItem {
  key: string
  kind: RelationItemKind
  groupKey: GroupKey
  nodeId: string
  orderNo: string
  title: string
  status?: string | null
  link?: RelationEdge
  candidate?: Candidate
}

interface PositionedItem {
  item: RelationMapItem
  cfg: GroupConfig
  x: number
  y: number
}

const CANVAS_WIDTH = 1040
const CANVAS_HEIGHT = 720
const NODE_WIDTH = 250
const NODE_HEIGHT = 66
const CENTER_WIDTH = 240
const CENTER_HEIGHT = 112
const CENTER_LEFT = 400
const CENTER_TOP = 262
const MAX_VISIBLE_PER_GROUP = 4

function buildGroupConfigs(relation: RelationMapMessages): GroupConfig[] {
  return [
    {
      key: "same",
      label: relation.groupLabels.same,
      icon: Layers,
      lineColor: "#10b981",
      borderCls: "border-emerald-300",
      bgCls: "bg-emerald-50",
      textCls: "text-emerald-700",
      badgeCls: "bg-emerald-50 text-emerald-700",
      selectedCls: "border-emerald-500 bg-emerald-50 shadow-emerald-100",
      canAdd: true,
      canRemove: true,
    },
    {
      key: "relations",
      label: relation.groupLabels.relations,
      icon: GitBranch,
      lineColor: "#2563eb",
      borderCls: "border-blue-300",
      bgCls: "bg-blue-50",
      textCls: "text-blue-700",
      badgeCls: "bg-blue-50 text-blue-700",
      selectedCls: "border-blue-500 bg-blue-50 shadow-blue-100",
      canAdd: true,
      canRemove: true,
    },
    {
      key: "references",
      label: relation.groupLabels.references,
      icon: ExternalLink,
      lineColor: "#f97316",
      borderCls: "border-orange-300",
      bgCls: "bg-orange-50",
      textCls: "text-orange-700",
      badgeCls: "bg-orange-50 text-orange-700",
      selectedCls: "border-orange-500 bg-orange-50 shadow-orange-100",
      canAdd: true,
      canRemove: true,
    },
    {
      key: "referencedBy",
      label: relation.groupLabels.referencedBy,
      icon: Link2,
      lineColor: "#7c3aed",
      borderCls: "border-violet-300",
      bgCls: "bg-violet-50",
      textCls: "text-violet-700",
      badgeCls: "bg-violet-50 text-violet-700",
      selectedCls: "border-violet-500 bg-violet-50 shadow-violet-100",
      canAdd: false,
      canRemove: false,
    },
    {
      key: "candidates",
      label: relation.groupLabels.candidates,
      icon: Sparkles,
      lineColor: "#94a3b8",
      borderCls: "border-zinc-300",
      bgCls: "bg-zinc-100",
      textCls: "text-zinc-600",
      badgeCls: "bg-zinc-100 text-zinc-600",
      selectedCls: "border-zinc-500 bg-zinc-50 shadow-zinc-100",
      canAdd: false,
      canRemove: false,
      dashed: true,
    },
  ]
}

const REVIEW_STATUS_CLS: Record<string, string> = {
  active: "bg-emerald-50 text-emerald-700",
  pending: "bg-zinc-100 text-zinc-600",
  completed: "bg-emerald-50 text-emerald-700",
  new: "bg-zinc-100 text-zinc-600",
  in_review: "bg-blue-50 text-blue-700",
  reviewed: "bg-emerald-50 text-emerald-700",
  blocked: "bg-rose-50 text-rose-700",
}

const CONFIDENCE_CLS: Record<string, string> = {
  high: "bg-emerald-50 text-emerald-700",
  medium: "bg-amber-50 text-amber-700",
  low: "bg-zinc-100 text-zinc-500",
}

function getRelatedId(link: RelationEdge, centerId: string) {
  return link.sourceId === centerId ? link.targetId : link.sourceId
}

function getCandidateRelatedId(candidate: Candidate, centerId: string) {
  if (candidate.sourceOrderId === centerId) return candidate.targetOrderId ?? candidate.id
  if (candidate.targetOrderId === centerId) return candidate.sourceOrderId ?? candidate.id
  return candidate.targetOrderId ?? candidate.sourceOrderId ?? candidate.id
}

function getItemPosition(groupKey: GroupKey, index: number, visibleCount: number) {
  if (groupKey === "same") return { x: 44, y: 78 + index * 76 }
  if (groupKey === "references") return { x: 44, y: 380 + index * 76 }
  if (groupKey === "relations") return { x: 746, y: 78 + index * 76 }
  if (groupKey === "candidates") return { x: 746, y: 380 + index * 76 }

  const columns = Math.min(2, Math.max(1, visibleCount))
  const totalWidth = columns * NODE_WIDTH + (columns - 1) * 28
  const startX = Math.round((CANVAS_WIDTH - totalWidth) / 2)

  return {
    x: startX + (index % 2) * (NODE_WIDTH + 28),
    y: 590 + Math.floor(index / 2) * 76,
  }
}

function getGroupLabelPosition(groupKey: GroupKey, visibleCount: number) {
  if (groupKey === "same") return { x: 44, y: 42, width: NODE_WIDTH }
  if (groupKey === "references") return { x: 44, y: 338, width: NODE_WIDTH }
  if (groupKey === "relations") return { x: 746, y: 42, width: NODE_WIDTH }
  if (groupKey === "candidates") return { x: 746, y: 338, width: NODE_WIDTH }

  const pos = getItemPosition("referencedBy", 0, visibleCount)
  return { x: pos.x, y: 494, width: Math.min(2, Math.max(1, visibleCount)) === 2 ? NODE_WIDTH * 2 + 28 : NODE_WIDTH }
}

function statusBadge(status: string | null | undefined, relation: RelationMapMessages) {
  if (!status) return null

  return (
    <span
      className={cn(
        "inline-flex h-5 items-center rounded-full px-2 text-[10px] font-semibold",
        REVIEW_STATUS_CLS[status] ?? "bg-zinc-100 text-zinc-600",
      )}
    >
      {relation.reviewStatus[status as keyof typeof relation.reviewStatus] ?? status}
    </span>
  )
}

function buildPath({ item, x, y }: PositionedItem) {
  const centerLeft = CENTER_LEFT
  const centerRight = CENTER_LEFT + CENTER_WIDTH
  const centerBottom = CENTER_TOP + CENTER_HEIGHT
  const centerTop = CENTER_TOP
  const targetY = y + NODE_HEIGHT / 2
  const targetXLeft = x
  const targetXRight = x + NODE_WIDTH

  if (item.groupKey === "same") {
    const sy = centerTop + 36
    return {
      start: { x: centerLeft, y: sy },
      target: { x: targetXRight, y: targetY },
      d: `M ${centerLeft} ${sy} C ${centerLeft - 120} ${sy}, ${targetXRight + 76} ${targetY}, ${targetXRight} ${targetY}`,
    }
  }

  if (item.groupKey === "references") {
    const sy = centerTop + 78
    return {
      start: { x: centerLeft, y: sy },
      target: { x: targetXRight, y: targetY },
      d: `M ${centerLeft} ${sy} C ${centerLeft - 118} ${sy}, ${targetXRight + 78} ${targetY}, ${targetXRight} ${targetY}`,
    }
  }

  if (item.groupKey === "relations") {
    const sy = centerTop + 36
    return {
      start: { x: centerRight, y: sy },
      target: { x: targetXLeft, y: targetY },
      d: `M ${centerRight} ${sy} C ${centerRight + 120} ${sy}, ${targetXLeft - 78} ${targetY}, ${targetXLeft} ${targetY}`,
    }
  }

  if (item.groupKey === "candidates") {
    const sy = centerTop + 78
    return {
      start: { x: centerRight, y: sy },
      target: { x: targetXLeft, y: targetY },
      d: `M ${centerRight} ${sy} C ${centerRight + 110} ${sy}, ${targetXLeft - 78} ${targetY}, ${targetXLeft} ${targetY}`,
    }
  }

  const sx = CENTER_LEFT + CENTER_WIDTH / 2
  const sy = centerBottom
  const tx = x + NODE_WIDTH / 2
  const ty = y

  return {
    start: { x: sx, y: sy },
    target: { x: tx, y: ty },
    d: `M ${sx} ${sy} C ${sx} ${sy + 82}, ${tx} ${ty - 86}, ${tx} ${ty}`,
  }
}

function RelationPaths({ items, relation }: { items: PositionedItem[]; relation: RelationMapMessages }) {
  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full"
      viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
    >
      {items.map((positioned) => {
        const connector = buildPath(positioned)
        const midX = (connector.start.x + connector.target.x) / 2
        const midY = (connector.start.y + connector.target.y) / 2

        return (
          <g key={positioned.item.key}>
            <path
              d={connector.d}
              fill="none"
              stroke={positioned.cfg.lineColor}
              strokeDasharray={positioned.cfg.dashed ? "7 7" : undefined}
              strokeLinecap="round"
              strokeWidth="2.25"
            />
            <circle cx={connector.start.x} cy={connector.start.y} fill="white" r="4" stroke={positioned.cfg.lineColor} strokeWidth="2" />
            <circle cx={connector.target.x} cy={connector.target.y} fill="white" r="4" stroke={positioned.cfg.lineColor} strokeWidth="2" />

            {positioned.item.kind === "candidate" && positioned.item.candidate && (
              <g>
                <rect
                  x={midX - 16}
                  y={midY - 9}
                  width={32}
                  height={16}
                  rx={6}
                  fill="white"
                  stroke={positioned.cfg.lineColor}
                  strokeWidth={1.5}
                />
                <text
                  x={midX}
                  y={midY + 4}
                  fontSize={9}
                  fill={positioned.cfg.lineColor}
                  textAnchor="middle"
                  fontWeight="600"
                >
                  {relation.confidenceLevel[positioned.item.candidate.confidence as keyof typeof relation.confidenceLevel] ?? "?"}
                </text>
              </g>
            )}
          </g>
        )
      })}
    </svg>
  )
}

function RelationNodeCard({
  item,
  cfg,
  isSelected,
  relation,
  onSelect,
}: {
  item: RelationMapItem
  cfg: GroupConfig
  isSelected: boolean
  relation: RelationMapMessages
  onSelect: () => void
}) {
  const Icon = cfg.icon
  const detailsLabel = relation.quickActions.showDetails

  return (
    <div className="relative">
      <Link
        aria-label={`${item.orderNo} — ${relation.quickActions.openWorkbench}`}
        className={cn(
          "group flex h-[66px] w-full items-center gap-2.5 rounded-lg border bg-white px-3 pr-9 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md",
          cfg.borderCls,
          isSelected && cfg.selectedCls,
        )}
        href={`/orders/${item.orderNo}`}
      >
        <span className={cn("flex h-8 w-8 shrink-0 items-center justify-center rounded-lg", cfg.bgCls, cfg.textCls)}>
          <Icon className="h-4 w-4" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-mono text-[11px] font-semibold text-zinc-500">{item.orderNo}</span>
          <span className="mt-0.5 block truncate text-xs font-semibold text-zinc-900">{item.title}</span>
          <span className="mt-1 flex items-center gap-1.5">
            {item.kind === "candidate" && item.candidate ? (
              <span
                className={cn(
                  "inline-flex h-5 items-center rounded-full px-2 text-[10px] font-semibold",
                  CONFIDENCE_CLS[item.candidate.confidence] ?? "bg-zinc-100 text-zinc-600",
                )}
              >
                {relation.candidatePrefix} {relation.confidenceLevel[item.candidate.confidence as keyof typeof relation.confidenceLevel] ?? item.candidate.confidence}
              </span>
            ) : (
              statusBadge(item.status, relation)
            )}
          </span>
        </span>
      </Link>
      <button
        aria-label={detailsLabel}
        className={cn(
          "absolute right-1.5 top-1.5 flex h-6 w-6 items-center justify-center rounded-md border transition",
          isSelected
            ? cn(cfg.borderCls, cfg.bgCls, cfg.textCls)
            : "border-zinc-200 bg-white text-zinc-400 hover:border-zinc-300 hover:text-zinc-600",
        )}
        onClick={(event) => {
          event.preventDefault()
          event.stopPropagation()
          onSelect()
        }}
        title={detailsLabel}
        type="button"
      >
        <Info className="h-3 w-3" />
      </button>
    </div>
  )
}

function CenterNode({ data, relation }: { data: RelationMapData; relation: RelationMapMessages }) {
  return (
    <div
      className="absolute flex items-center gap-3 rounded-lg border-2 border-indigo-500 bg-white px-4 py-4 text-left shadow-lg shadow-indigo-100"
      style={{ left: CENTER_LEFT, top: CENTER_TOP, width: CENTER_WIDTH, height: CENTER_HEIGHT }}
    >
      <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-lg bg-indigo-600 text-white">
        <Package className="h-5 w-5" />
      </div>
      <div className="min-w-0 flex-1">
        <p className="font-mono text-[11px] font-semibold text-indigo-600">{data.center.orderNo}</p>
        <p className="mt-1 line-clamp-2 text-sm font-semibold leading-5 text-zinc-950">{data.center.title}</p>
        <div className="mt-2">{statusBadge(data.center.status, relation)}</div>
      </div>
    </div>
  )
}

function EmptyGroup({ cfg, relation }: { cfg: GroupConfig; relation: RelationMapMessages }) {
  return (
    <div className={cn("flex h-[66px] items-center justify-center rounded-lg border border-dashed bg-white/70 text-xs", cfg.borderCls, cfg.textCls)}>
      {relation.empty.zeroItems}
    </div>
  )
}

function DetailRows({ rows }: { rows: Array<{ label: string; value: string | number | null | undefined }> }) {
  return (
    <div className="divide-y divide-zinc-50 px-4">
      {rows.map(({ label, value }) => (
        <div key={label} className="flex items-center justify-between gap-3 py-2.5 text-sm">
          <span className="text-zinc-400">{label}</span>
          <span className="truncate text-right font-medium text-zinc-800">{value ?? "—"}</span>
        </div>
      ))}
    </div>
  )
}

interface RelationMapClientProps {
  data: RelationMapData
  userRole: ProfileRole
  availableOrders: Array<{ id: string; orderNo: string; title: string }>
}

export function RelationMapClient({ data, userRole, availableOrders }: RelationMapClientProps) {
  const router = useRouter()
  const { toast } = useToast()
  const { messages } = useLocale()
  const relation = messages.workspace.relationMap

  const GROUP_CONFIGS = useMemo(() => buildGroupConfigs(relation), [relation])
  const GROUP_BY_KEY = useMemo(() => new Map<GroupKey, GroupConfig>(GROUP_CONFIGS.map((cfg) => [cfg.key, cfg])), [GROUP_CONFIGS])

  useRealtimeRefresh("order_links", `source_order_id=eq.${data.center.id}`)
  useRealtimeRefresh("order_links", `target_order_id=eq.${data.center.id}`)
  useRealtimeRefresh("candidates", `source_order_id=eq.${data.center.id}`)
  useRealtimeRefresh("candidates", `target_order_id=eq.${data.center.id}`)

  const [candidates, setCandidates] = useState<Candidate[]>(data.candidates)
  const [removedLinkIds, setRemovedLinkIds] = useState<Set<string>>(new Set())
  const [selectedItemKey, setSelectedItemKey] = useState<string | null>(null)
  const [addingToType, setAddingToType] = useState<LinkType | null>(null)
  const [newLinkOrderNo, setNewLinkOrderNo] = useState("")
  const [search, setSearch] = useState("")
  const [isPending, startTransition] = useTransition()
  const [zoom, setZoom] = useState(1)
  const [pan, setPan] = useState({ x: 0, y: 0 })
  const canvasRef = useRef<HTMLDivElement>(null)
  const containerRef = useRef<HTMLDivElement>(null)
  const [addLinkSearch, setAddLinkSearch] = useState("")
  const [showAddSuggestions, setShowAddSuggestions] = useState(false)
  const [pendingRemoveLink, setPendingRemoveLink] = useState<{
    id: string
    orderNo: string
    title: string
  } | null>(null)

  useEffect(() => {
    const el = containerRef.current
    if (!el) return
    const handler = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) return
      e.preventDefault()
      setZoom((z) => Math.min(2, Math.max(0.4, z - e.deltaY * 0.001)))
    }
    el.addEventListener("wheel", handler, { passive: false })
    return () => el.removeEventListener("wheel", handler)
  }, [])

  const centerId = data.center.id
  const canWrite = canResolveCandidate(userRole)

  const activeLinks = useMemo(
    () => data.links.filter((link) => !removedLinkIds.has(link.id)),
    [data.links, removedLinkIds],
  )

  const nodesById = useMemo(() => new Map(data.nodes.map((node) => [node.id, node])), [data.nodes])

  const sameLinks = activeLinks.filter((link) => link.linkType === "same")
  const relationLinks = activeLinks.filter((link) => link.linkType === "relations")
  const referenceLinks = activeLinks.filter(
    (link) => link.linkType === "references" && link.sourceId === centerId,
  )
  const referencedByLinks = activeLinks.filter(
    (link) => link.linkType === "references" && link.targetId === centerId,
  )

  const makeLinkItem = (link: RelationEdge, groupKey: Exclude<GroupKey, "candidates">): RelationMapItem => {
    const relatedId = getRelatedId(link, centerId)
    const node = nodesById.get(relatedId)

    return {
      key: `link:${link.id}:${groupKey}`,
      kind: "link",
      groupKey,
      nodeId: relatedId,
      orderNo: node?.orderNo ?? relatedId.slice(0, 8),
      title: node?.title ?? "Untitled order",
      status: node?.status ?? null,
      link,
    }
  }

  const makeCandidateItem = (candidate: Candidate): RelationMapItem => {
    const relatedId = getCandidateRelatedId(candidate, centerId)
    const node = relatedId ? nodesById.get(relatedId) : null

    return {
      key: `candidate:${candidate.id}`,
      kind: "candidate",
      groupKey: "candidates",
      nodeId: relatedId,
      orderNo: node?.orderNo ?? candidate.orderNo,
      title: node?.title ?? candidate.title,
      status: node?.status ?? null,
      candidate,
    }
  }

  const itemsByGroup: Record<GroupKey, RelationMapItem[]> = {
    same: sameLinks.map((link) => makeLinkItem(link, "same")),
    relations: relationLinks.map((link) => makeLinkItem(link, "relations")),
    references: referenceLinks.map((link) => makeLinkItem(link, "references")),
    referencedBy: referencedByLinks.map((link) => makeLinkItem(link, "referencedBy")),
    candidates: candidates.map(makeCandidateItem),
  }

  const normalizedSearch = search.trim().toLowerCase()
  const matchesItem = (item: RelationMapItem) => {
    if (!normalizedSearch) return true
    return (
      item.orderNo.toLowerCase().includes(normalizedSearch) ||
      item.title.toLowerCase().includes(normalizedSearch)
    )
  }

  const groups = GROUP_CONFIGS.map((cfg) => {
    const items = itemsByGroup[cfg.key]
    const filteredItems = items.filter(matchesItem)

    return {
      cfg,
      total: items.length,
      filteredItems,
      visibleItems: filteredItems.slice(0, MAX_VISIBLE_PER_GROUP),
      hiddenCount: Math.max(0, filteredItems.length - MAX_VISIBLE_PER_GROUP),
    }
  })

  const positionedItems = groups.flatMap(({ cfg, visibleItems }) =>
    visibleItems.map((item, index) => {
      const position = getItemPosition(cfg.key, index, visibleItems.length)
      return { item, cfg, x: position.x, y: position.y }
    }),
  )

  const allItems = Object.values(itemsByGroup).flat()
  const selectedItem = allItems.find((item) => item.key === selectedItemKey) ?? null
  const selectedConfig = selectedItem ? GROUP_BY_KEY.get(selectedItem.groupKey) ?? null : null

  const summaryStats = [
    { label: relation.summary.sameGroup, count: sameLinks.length, cfg: GROUP_BY_KEY.get("same") },
    { label: relation.summary.relations, count: relationLinks.length, cfg: GROUP_BY_KEY.get("relations") },
    { label: relation.summary.references, count: referenceLinks.length, cfg: GROUP_BY_KEY.get("references") },
    { label: relation.summary.referencedBy, count: referencedByLinks.length, cfg: GROUP_BY_KEY.get("referencedBy") },
    { label: relation.summary.candidates, count: candidates.length, cfg: GROUP_BY_KEY.get("candidates") },
  ]

  const handleRemoveLink = (linkId: string) => {
    startTransition(async () => {
      const result = await removeLink(linkId)
      if (!result.success) {
        toast({ title: relation.messages.removeLinkFailed, description: result.error, variant: "destructive" })
        return
      }
      setRemovedLinkIds((prev) => new Set([...prev, linkId]))
      if (selectedItem?.link?.id === linkId) setSelectedItemKey(null)
      toast({ title: relation.messages.linkRemoved })
      router.refresh()
    })
  }

  const handleAddLink = () => {
    if (!addingToType || !newLinkOrderNo.trim() || isPending) return

    const orderNo = newLinkOrderNo.trim().toUpperCase()

    startTransition(async () => {
      const result = await addLink(centerId, orderNo, addingToType)
      if (!result.success) {
        toast({ title: relation.messages.addLinkFailed, description: result.error, variant: "destructive" })
        return
      }
      toast({ title: relation.messages.linkAdded, description: relation.messages.addedDescription(orderNo) })
      setAddingToType(null)
      setNewLinkOrderNo("")
      router.refresh()
    })
  }

  const handleResolveCandidate = (
    candidate: Candidate,
    status: "accepted" | "rejected" | "dismissed",
  ) => {
    if (isPending) return

    startTransition(async () => {
      const result = await resolveCandidate(candidate.id, status)
      if (!result.success) {
        toast({ title: relation.messages.candidateProcessFailed, description: result.error, variant: "destructive" })
        return
      }

      setCandidates((prev) => prev.filter((item) => item.id !== candidate.id))
      if (selectedItem?.candidate?.id === candidate.id) setSelectedItemKey(null)

      const titles = {
        accepted: relation.messages.candidateAccepted,
        rejected: relation.messages.candidateRejected,
        dismissed: relation.messages.candidateDismissed,
      }
      toast({ title: titles[status], description: candidate.orderNo })
      if (status === "accepted") router.refresh()
    })
  }

  const selectedOrderNo = selectedItem?.orderNo ?? data.center.orderNo
  const selectedTitle = selectedItem?.title ?? data.center.title

  const addLinkSuggestions = useMemo(() => {
    const q = addLinkSearch.trim().toLowerCase()
    if (!q || q.length < 1) return []
    return availableOrders
      .filter(
        (o) =>
          o.orderNo !== data.center.orderNo &&
          !activeLinks.some((l) => getRelatedId(l, centerId) === o.id) &&
          (o.orderNo.toLowerCase().includes(q) || o.title.toLowerCase().includes(q)),
      )
      .slice(0, 6)
  }, [availableOrders, addLinkSearch, data.center.orderNo, activeLinks, centerId])

  return (
    <div className="space-y-4">
      <div className="flex flex-col gap-2 md:flex-row md:items-center">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400" />
          <Input
            className="h-9 rounded-lg border-zinc-200 pl-8 text-sm"
            onChange={(event) => setSearch(event.target.value)}
            placeholder={relation.search.placeholder}
            value={search}
          />
        </div>
        <Button
          className="h-9 rounded-lg border-zinc-200 bg-white px-3 text-sm text-zinc-600 shadow-none hover:bg-zinc-50"
          onClick={() => setSearch("")}
          size="sm"
          type="button"
          variant="outline"
        >
          <RotateCcw className="h-3.5 w-3.5" />
          {relation.search.reset}
        </Button>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-5">
        {summaryStats.map(({ label, count, cfg }) => {
          const Icon = cfg?.icon ?? GitBranch

          return (
            <div key={label} className="ops-panel flex items-center gap-3 p-3">
              <div className={cn("flex h-9 w-9 shrink-0 items-center justify-center rounded-lg", cfg?.bgCls, cfg?.textCls)}>
                <Icon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <p className="truncate text-[11px] font-semibold text-zinc-500">{label}</p>
                <p className={cn("mt-0.5 text-2xl font-semibold", count > 0 ? cfg?.textCls : "text-zinc-400")}>{count}</p>
              </div>
            </div>
          )
        })}
      </div>

      <div className="grid gap-4 2xl:grid-cols-[minmax(0,1fr)_22rem]">
        <section className="ops-panel overflow-hidden">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-zinc-100 px-4 py-3">
            <div>
              <p className="ops-kicker">{relation.header.kicker}</p>
              <h2 className="mt-0.5 text-sm font-semibold text-zinc-950">{relation.header.title}</h2>
            </div>
            <div className="flex items-center gap-2">
              {canWrite ? (
                GROUP_CONFIGS.filter((cfg) => cfg.canAdd).map((cfg) => (
                  <button
                    className={cn(
                      "flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-medium transition",
                      addingToType === cfg.key
                        ? cn(cfg.borderCls, cfg.bgCls, cfg.textCls)
                        : "border-zinc-200 bg-white text-zinc-500 hover:bg-zinc-50",
                    )}
                    key={cfg.key}
                    onClick={() => {
                      setAddingToType(addingToType === cfg.key ? null : (cfg.key as LinkType))
                      setNewLinkOrderNo("")
                    }}
                    type="button"
                  >
                    {addingToType === cfg.key ? <Minus className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                    {cfg.label}
                  </button>
                ))
              ) : (
                <span className="rounded-lg border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs text-zinc-500">
                  {relation.header.readOnly}
                </span>
              )}
            </div>
          </div>

          <div className="relative overflow-hidden" ref={containerRef} style={{ height: 560 }}>
            <div
              ref={canvasRef}
              className="absolute left-0 top-0 bg-white"
              style={{
                transform: `scale(${zoom}) translate(${pan.x}px, ${pan.y}px)`,
                transformOrigin: "top left",
                width: CANVAS_WIDTH,
                height: CANVAS_HEIGHT,
              }}
            >
              <RelationPaths items={positionedItems} relation={relation} />
              <CenterNode data={data} relation={relation} />

              {groups.map(({ cfg, total, filteredItems, visibleItems, hiddenCount }) => {
                const labelPosition = getGroupLabelPosition(cfg.key, Math.max(1, visibleItems.length))
                const headerStyle: CSSProperties = {
                  left: labelPosition.x,
                  top: labelPosition.y,
                  width: labelPosition.width,
                }

                return (
                  <div key={cfg.key}>
                    <div className="absolute flex items-center gap-2" style={headerStyle}>
                      <span className={cn("flex h-7 w-7 items-center justify-center rounded-lg", cfg.bgCls, cfg.textCls)}>
                        <cfg.icon className="h-3.5 w-3.5" />
                      </span>
                      <span className={cn("text-xs font-semibold", cfg.textCls)}>{cfg.label}</span>
                      <span className={cn("rounded-full px-2 py-0.5 text-[10px] font-semibold", cfg.badgeCls)}>
                        {normalizedSearch ? `${filteredItems.length}/${total}` : total}
                      </span>
                    </div>

                    {visibleItems.length === 0 && normalizedSearch && total > 0 ? (
                      <div
                        className="absolute"
                        style={{
                          left: getItemPosition(cfg.key, 0, 1).x,
                          top: getItemPosition(cfg.key, 0, 1).y,
                          width: NODE_WIDTH,
                        }}
                      >
                        <EmptyGroup cfg={cfg} relation={relation} />
                      </div>
                    ) : visibleItems.length > 0 ? (
                      visibleItems.map((item, index) => {
                        const position = getItemPosition(cfg.key, index, visibleItems.length)

                        return (
                          <div
                            className="absolute"
                            key={item.key}
                            style={{ left: position.x, top: position.y, width: NODE_WIDTH }}
                          >
                            <RelationNodeCard
                              cfg={cfg}
                              isSelected={selectedItemKey === item.key}
                              item={item}
                              relation={relation}
                              onSelect={() => setSelectedItemKey(selectedItemKey === item.key ? null : item.key)}
                            />
                          </div>
                        )
                      })
                    ) : null}

                    {hiddenCount > 0 ? (
                      <div
                        className={cn(
                          "absolute flex h-7 items-center justify-center rounded-lg border bg-white text-[11px] font-medium",
                          cfg.borderCls,
                          cfg.textCls,
                        )}
                        style={{
                          left: getItemPosition(cfg.key, MAX_VISIBLE_PER_GROUP - 1, visibleItems.length).x,
                          top: getItemPosition(cfg.key, MAX_VISIBLE_PER_GROUP - 1, visibleItems.length).y + NODE_HEIGHT + 8,
                          width: NODE_WIDTH,
                        }}
                      >
                        {relation.empty.moreItems(hiddenCount)}
                      </div>
                    ) : null}
                  </div>
                )
              })}
            </div>

            <div className="absolute bottom-3 left-3 flex items-center gap-1 rounded-lg border border-zinc-200 bg-white/90 p-1 shadow-sm backdrop-blur-sm">
              <button
                className="p-1 hover:bg-zinc-100 rounded"
                onClick={() => setZoom((z) => Math.min(2, z + 0.15))}
                type="button"
              >
                <ZoomIn className="h-4 w-4 text-zinc-600" />
              </button>
              <span className="min-w-[38px] text-center text-[11px] font-mono text-zinc-500">
                {Math.round(zoom * 100)}%
              </span>
              <button
                className="p-1 hover:bg-zinc-100 rounded"
                onClick={() => setZoom((z) => Math.max(0.4, z - 0.15))}
                type="button"
              >
                <ZoomOut className="h-4 w-4 text-zinc-600" />
              </button>
              <div className="mx-1 h-4 w-px bg-zinc-200" />
              <button
                className="p-1 hover:bg-zinc-100 rounded"
                onClick={() => {
                  setZoom(1)
                  setPan({ x: 0, y: 0 })
                }}
                type="button"
              >
                <Maximize2 className="h-3.5 w-3.5 text-zinc-600" />
              </button>
            </div>
          </div>

          {canWrite && addingToType ? (
            <div className="flex flex-col gap-2 border-t border-zinc-100 bg-zinc-50 px-4 py-3 md:flex-row md:items-center">
              <span className="shrink-0 text-xs font-semibold text-zinc-600">
                {relation.addLink.suffix(GROUP_BY_KEY.get(addingToType)?.label ?? "")}
              </span>
              <div className="relative flex-1">
                <Input
                  autoFocus
                  className="h-8 flex-1 rounded-lg border-zinc-200 bg-white text-xs"
                  onChange={(event) => {
                    setAddLinkSearch(event.target.value)
                    setNewLinkOrderNo(event.target.value)
                    setShowAddSuggestions(true)
                  }}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") handleAddLink()
                    if (event.key === "Escape") {
                      setAddingToType(null)
                      setNewLinkOrderNo("")
                      setAddLinkSearch("")
                    }
                  }}
                  placeholder={relation.addLink.placeholder}
                  value={addLinkSearch}
                />
                {showAddSuggestions && addLinkSuggestions.length > 0 && (
                  <div className="absolute top-full z-50 mt-1 w-full rounded-lg border border-zinc-200 bg-white shadow-lg">
                    {addLinkSuggestions.map((order) => (
                      <button
                        key={order.id}
                        className="w-full px-3 py-2 text-left hover:bg-zinc-50 border-b last:border-b-0 text-xs"
                        onClick={() => {
                          setNewLinkOrderNo(order.orderNo)
                          setAddLinkSearch(order.orderNo)
                          setShowAddSuggestions(false)
                        }}
                        type="button"
                      >
                        <span className="font-mono text-[11px] text-zinc-500">{order.orderNo}</span>
                        <p className="truncate text-xs text-zinc-800">{order.title}</p>
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <Button
                className="h-8 rounded-lg bg-indigo-600 px-3 text-xs text-white hover:bg-indigo-700"
                disabled={!newLinkOrderNo.trim() || isPending}
                onClick={handleAddLink}
                size="sm"
                type="button"
              >
                {relation.addLink.button}
              </Button>
              <button
                className="flex h-8 w-8 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-white hover:text-zinc-600"
                onClick={() => {
                  setAddingToType(null)
                  setNewLinkOrderNo("")
                  setAddLinkSearch("")
                  setShowAddSuggestions(false)
                }}
                type="button"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
          ) : null}

          <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-zinc-100 bg-zinc-50 px-4 py-3">
            {GROUP_CONFIGS.map((cfg) => {
              const Icon = cfg.icon

              return (
                <div className="flex items-center gap-1.5 text-[11px] text-zinc-500" key={cfg.key}>
                  <span className={cn("flex h-5 w-5 items-center justify-center rounded-md", cfg.bgCls, cfg.textCls)}>
                    <Icon className="h-3 w-3" />
                  </span>
                  {cfg.label}
                  {cfg.dashed ? <span className="ml-1 h-px w-7 border-t border-dashed border-zinc-400" /> : <span className="ml-1 h-px w-7 border-t border-zinc-300" />}
                </div>
              )
            })}
          </div>
        </section>

        <aside className="space-y-4 2xl:sticky 2xl:top-4 2xl:self-start">
          <section className="ops-panel overflow-hidden">
            <div className="border-b border-zinc-100 px-4 py-3">
              <p className="ops-kicker">{selectedItem ? relation.quickActions.selectedNode : relation.quickActions.orderSummary}</p>
              <div className="mt-2 flex items-start gap-3">
                <div
                  className={cn(
                    "flex h-10 w-10 shrink-0 items-center justify-center rounded-lg",
                    selectedConfig?.bgCls ?? "bg-indigo-50",
                    selectedConfig?.textCls ?? "text-indigo-700",
                  )}
                >
                  {selectedConfig ? <selectedConfig.icon className="h-4 w-4" /> : <Package className="h-4 w-4" />}
                </div>
                <div className="min-w-0">
                  <p className="font-mono text-[11px] font-semibold text-zinc-500">{selectedOrderNo}</p>
                  <p className="mt-0.5 line-clamp-2 text-sm font-semibold leading-5 text-zinc-950">{selectedTitle}</p>
                </div>
              </div>
            </div>

            {selectedItem ? (
              <>
                <DetailRows
                  rows={[
                    { label: relation.quickActions.relationshipType, value: selectedConfig?.label },
                    { label: relation.quickActions.source, value: data.center.orderNo },
                    {
                      label: selectedItem.kind === "candidate" ? relation.groupLabels.candidates : relation.quickActions.statusOrConfidence,
                      value:
                        selectedItem.kind === "candidate"
                          ? relation.confidenceLevel[(selectedItem.candidate?.confidence ?? "") as keyof typeof relation.confidenceLevel] ?? selectedItem.candidate?.confidence
                          : relation.reviewStatus[(selectedItem.status ?? "") as keyof typeof relation.reviewStatus] ?? selectedItem.status,
                    },
                  ]}
                />

                {selectedItem.candidate ? (
                  <div className="border-t border-zinc-100 px-4 py-3">
                    <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{relation.quickActions.candidateReason}</p>
                    <p className="rounded-lg border border-zinc-100 bg-zinc-50 px-3 py-2 text-xs leading-5 text-zinc-600">
                      {selectedItem.candidate.reason}
                    </p>
                  </div>
                ) : null}

                <div className="border-t border-zinc-100 px-4 py-3">
                  <p className="mb-2 text-[11px] font-semibold uppercase tracking-wide text-zinc-400">{relation.quickActions.title}</p>
                  <div className="grid gap-1.5">
                    <Link
                      className="flex h-8 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-600 transition hover:bg-zinc-50"
                      href={`/orders/${selectedOrderNo}`}
                    >
                      <Layers className="h-3.5 w-3.5 text-zinc-400" />
                      {relation.quickActions.openWorkbench}
                    </Link>
                    <Link
                      className="flex h-8 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-600 transition hover:bg-zinc-50"
                      href={`/orders/${selectedOrderNo}/studio`}
                    >
                      <ImageIcon className="h-3.5 w-3.5 text-zinc-400" />
                      {relation.quickActions.openStudio}
                    </Link>
                    <Link
                      className="flex h-8 items-center gap-2 rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-600 transition hover:bg-zinc-50"
                      href={`/orders/${selectedOrderNo}/review`}
                    >
                      <ClipboardList className="h-3.5 w-3.5 text-zinc-400" />
                      {relation.quickActions.openReview}
                    </Link>

                    {selectedItem.kind === "link" && selectedItem.link && selectedConfig?.canRemove ? (
                      <button
                        className="flex h-8 items-center gap-2 rounded-lg border border-rose-100 bg-rose-50 px-3 text-xs text-rose-600 transition hover:bg-rose-100 disabled:opacity-45"
                        disabled={isPending || !canWrite}
                        onClick={() =>
                          setPendingRemoveLink({
                            id: selectedItem.link!.id,
                            orderNo: selectedItem.orderNo,
                            title: selectedItem.title,
                          })
                        }
                        type="button"
                      >
                        <X className="h-3.5 w-3.5" />
                        {relation.quickActions.removeLink}
                      </button>
                    ) : null}

                    {selectedItem.kind === "candidate" && selectedItem.candidate ? (
                      <div className="grid grid-cols-3 gap-1.5">
                        <Button
                          className="h-8 rounded-lg border-emerald-200 bg-emerald-50 px-2 text-[11px] text-emerald-700 shadow-none hover:bg-emerald-100 disabled:opacity-45"
                          disabled={isPending || !canWrite}
                          onClick={() => handleResolveCandidate(selectedItem.candidate!, "accepted")}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          <Check className="h-3 w-3" />
                          {relation.quickActions.accept}
                        </Button>
                        <Button
                          className="h-8 rounded-lg border-rose-100 bg-rose-50 px-2 text-[11px] text-rose-600 shadow-none hover:bg-rose-100 disabled:opacity-45"
                          disabled={isPending || !canWrite}
                          onClick={() => handleResolveCandidate(selectedItem.candidate!, "rejected")}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          {relation.quickActions.reject}
                        </Button>
                        <Button
                          className="h-8 rounded-lg border-zinc-200 bg-white px-2 text-[11px] text-zinc-500 shadow-none hover:bg-zinc-50 disabled:opacity-45"
                          disabled={isPending || !canWrite}
                          onClick={() => handleResolveCandidate(selectedItem.candidate!, "dismissed")}
                          size="sm"
                          type="button"
                          variant="outline"
                        >
                          {relation.quickActions.dismiss}
                        </Button>
                      </div>
                    ) : null}
                  </div>
                </div>
              </>
            ) : (
              <>
                <DetailRows
                  rows={[
                    { label: relation.quickActions.relationshipType, value: data.center.orderNo },
                    {
                      label: relation.quickActions.statusOrConfidence,
                      value: relation.reviewStatus[data.center.status as keyof typeof relation.reviewStatus] ?? data.center.status,
                    },
                    { label: relation.summary.relations, value: activeLinks.length },
                    { label: relation.summary.candidates, value: candidates.length },
                  ]}
                />
                <div className="border-t border-zinc-100 px-4 py-3">
                  <p className="text-xs leading-5 text-zinc-500">{relation.quickActions.emptyHelp}</p>
                </div>
              </>
            )}
          </section>

          <section className="ops-panel overflow-hidden">
            <div className="border-b border-zinc-100 px-4 py-3">
              <p className="ops-kicker">{relation.navigation.title}</p>
            </div>
            <div className="grid gap-1.5 p-3">
              {[
                { label: relation.navigation.gotoReview, href: `/orders/${data.center.orderNo}/review`, icon: GitBranch },
                { label: relation.navigation.gotoStudio, href: `/orders/${data.center.orderNo}/studio`, icon: ImageIcon },
                { label: relation.navigation.gotoActivity, href: `/orders/${data.center.orderNo}/activity`, icon: ClipboardList },
              ].map(({ label, href, icon: Icon }) => (
                <Link
                  className="flex h-8 items-center justify-between rounded-lg border border-zinc-200 bg-white px-3 text-xs text-zinc-600 transition hover:bg-zinc-50"
                  href={href}
                  key={href}
                >
                  <span className="flex items-center gap-2">
                    <Icon className="h-3.5 w-3.5 text-zinc-400" />
                    {label}
                  </span>
                  <ExternalLink className="h-3 w-3 text-zinc-300" />
                </Link>
              ))}
            </div>
          </section>
        </aside>
      </div>

      <RemoveLinkDialog
        open={!!pendingRemoveLink}
        onOpenChange={(open) => {
          if (!open) setPendingRemoveLink(null)
        }}
        onConfirm={() => {
          if (pendingRemoveLink) handleRemoveLink(pendingRemoveLink.id)
          setPendingRemoveLink(null)
        }}
        linkInfo={pendingRemoveLink}
      />
    </div>
  )
}
