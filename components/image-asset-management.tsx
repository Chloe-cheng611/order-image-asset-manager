"use client"

import { useEffect, useMemo, useRef, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import {
  ClipboardList,
  GalleryVerticalEnd,
  ImageIcon,
  LayoutDashboard,
  Package,
  Search,
  Workflow,
} from "lucide-react"
import { LinkColumn } from "@/components/link-column"
import { CandidatesPanel } from "@/components/candidates-panel"
import { ImageAssetsPanel } from "@/components/image-assets-panel"
import { LanguageSwitcher } from "@/components/language-switcher"
import { RemoveLinkDialog } from "@/components/remove-link-dialog"
import { AuditLogPanel } from "@/components/audit-log-panel"
import { KeyboardShortcutsHint } from "@/components/keyboard-shortcuts-hint"
import { ExportDropdown } from "@/components/export-dropdown"
import { SignOutButton } from "@/components/auth/sign-out-button"
import { PanelErrorBoundary } from "@/components/panel-error-boundary"
import { useLocale } from "@/components/providers/locale-provider"
import { TruncatedTooltip } from "@/components/truncated-tooltip"
import { addAuditLogEntry, acceptCandidate, addLink, removeLink, removeCandidate } from "@/lib/actions"
import { useDashboardShortcuts } from "@/hooks/use-dashboard-shortcuts"
import { useToast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"
import type { AuditLogEntry, Candidate, ImageAsset, Link, Order } from "@/lib/types"

interface InitialData {
  currentOrder: Order
  sameLinks: Link[]
  relationLinks: Link[]
  referenceLinks: Link[]
  candidates: Candidate[]
  imageAssets: ImageAsset[]
  auditLog: AuditLogEntry[]
  allOrders: { id: string; orderNo: string; title: string }[]
}

interface ImageAssetManagementProps {
  initialData: InitialData
  userEmail: string | null
}

const matchesLink = (link: Link, query: string) => {
  const haystack = [link.orderNo, link.title, link.group ?? ""].join(" ").toLowerCase()
  return haystack.includes(query)
}

const normalizeDisplayStatus = (status: string | null | undefined) => {
  const normalized = status?.toLowerCase()
  return normalized && normalized.length > 0 ? normalized : "active"
}

export function ImageAssetManagement({ initialData, userEmail }: ImageAssetManagementProps) {
  const { messages } = useLocale()
  const router = useRouter()
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedImage, setSelectedImage] = useState<string | null>(initialData.imageAssets[0]?.id ?? null)
  const [displayAsImage, setDisplayAsImage] = useState(false)
  const [areRailPanelsLoading, setAreRailPanelsLoading] = useState(true)
  const [highlightedAuditEntryId, setHighlightedAuditEntryId] = useState<string | null>(null)
  const { toast } = useToast()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const highlightTimeoutRef = useRef<number | null>(null)
  const [isPending, startTransition] = useTransition()

  const [sameLinks, setSameLinks] = useState<Link[]>(initialData.sameLinks)
  const [relationLinks, setRelationLinks] = useState<Link[]>(initialData.relationLinks)
  const [referenceLinks, setReferenceLinks] = useState<Link[]>(initialData.referenceLinks)
  const [candidates, setCandidates] = useState<Candidate[]>(initialData.candidates)
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(initialData.auditLog)
  const [imageAssets, setImageAssets] = useState<ImageAsset[]>(initialData.imageAssets)
  const [assetStatus, setAssetStatus] = useState<Order["assetStatus"]>(initialData.currentOrder.assetStatus)
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["main", "variants", "accessories"]))

  const currentOrder = initialData.currentOrder
  const currentStatusKey = normalizeDisplayStatus(currentOrder.status) as keyof typeof messages.labels.status
  const currentStatus =
    messages.labels.status[currentStatusKey] ?? currentOrder.status ?? messages.labels.status.active
  const validAssetStatuses = ["ready", "partial", "missing"] as const
  const resolvedAssetStatus: "ready" | "partial" | "missing" = validAssetStatuses.includes(assetStatus as "ready" | "partial" | "missing") ? (assetStatus as "ready" | "partial" | "missing") : "partial"
  const getColumnLabel = (type: "same" | "relations" | "references") => messages.labels.columns[type]
  const normalizedQuery = searchQuery.trim().toLowerCase()
  const isFiltered = normalizedQuery.length > 0

  const filteredSameLinks = useMemo(
    () => (normalizedQuery ? sameLinks.filter((link) => matchesLink(link, normalizedQuery)) : sameLinks),
    [normalizedQuery, sameLinks],
  )
  const filteredRelationLinks = useMemo(
    () => (normalizedQuery ? relationLinks.filter((link) => matchesLink(link, normalizedQuery)) : relationLinks),
    [normalizedQuery, relationLinks],
  )
  const filteredReferenceLinks = useMemo(
    () => (normalizedQuery ? referenceLinks.filter((link) => matchesLink(link, normalizedQuery)) : referenceLinks),
    [normalizedQuery, referenceLinks],
  )

  const visibleLinks = filteredSameLinks.length + filteredRelationLinks.length + filteredReferenceLinks.length
  const totalLinks = sameLinks.length + relationLinks.length + referenceLinks.length

  useEffect(() => {
    const timer = window.setTimeout(() => setAreRailPanelsLoading(false), 520)
    return () => window.clearTimeout(timer)
  }, [])

  useEffect(
    () => () => {
      if (highlightTimeoutRef.current) {
        window.clearTimeout(highlightTimeoutRef.current)
      }
    },
    [],
  )

  const handleToggleGroup = (group: string) => {
    const nextExpanded = new Set(expandedGroups)

    if (nextExpanded.has(group)) {
      nextExpanded.delete(group)
    } else {
      nextExpanded.add(group)
    }

    setExpandedGroups(nextExpanded)
  }

  const scheduleAuditHighlightClear = (entryId: string) => {
    if (highlightTimeoutRef.current) {
      window.clearTimeout(highlightTimeoutRef.current)
    }

    setHighlightedAuditEntryId(entryId)
    highlightTimeoutRef.current = window.setTimeout(() => {
      setHighlightedAuditEntryId((currentId) => (currentId === entryId ? null : currentId))
    }, 2200)
  }

  const addLocalAuditLogEntry = (entry: Omit<AuditLogEntry, "id" | "timestamp">, id = `temp-${Date.now()}`) => {
    const newEntry: AuditLogEntry = {
      ...entry,
      id,
      timestamp: "Just now",
    }

    setAuditLog((prev) => [newEntry, ...prev])
    scheduleAuditHighlightClear(newEntry.id)
    return newEntry.id
  }

  const removeLocalAuditLogEntry = (id: string) => {
    setAuditLog((prev) => prev.filter((entry) => entry.id !== id))
  }

  const updateLinksByType = (
    type: "same" | "relations" | "references",
    updater: (currentLinks: Link[]) => Link[],
  ) => {
    if (type === "same") {
      setSameLinks(updater)
      return
    }

    if (type === "relations") {
      setRelationLinks(updater)
      return
    }

    setReferenceLinks(updater)
  }

  const toggleDisplayMode = (nextValue?: boolean) => {
    setDisplayAsImage((currentValue) => {
      const resolvedNextValue = nextValue ?? !currentValue
      toast({
        title: messages.dashboard.toasts.displayModeToggled,
        description: messages.dashboard.toasts.displayModeDescription(resolvedNextValue),
      })
      return resolvedNextValue
    })
  }

  const handleEscape = () => {
    if (removeDialog.open) {
      setRemoveDialog({ open: false, linkId: null, linkType: null, linkInfo: null })
      return
    }

    if (selectedImage) {
      setSelectedImage(null)
      return
    }

    if (searchQuery) {
      setSearchQuery("")
    }
  }

  useDashboardShortcuts({
    searchInputRef,
    onEscape: handleEscape,
    onToggleDisplayMode: toggleDisplayMode,
  })

  const handleAddLink = async (orderNo: string, title: string, type: "same" | "relations" | "references") => {
    const existingLinks = type === "same" ? sameLinks : type === "relations" ? relationLinks : referenceLinks
    const isDuplicate = existingLinks.some((link) => link.orderNo === orderNo)

    if (isDuplicate) {
      toast({
        title: messages.dashboard.toasts.alreadyLinked,
        description: messages.dashboard.toasts.duplicateInColumn(orderNo, getColumnLabel(type)),
        variant: "destructive",
      })
      return
    }

    const optimisticLinkId = `temp-link-${Date.now()}`
    const optimisticAuditId = `temp-audit-${Date.now()}`
    const optimisticLink: Link = {
      id: optimisticLinkId,
      orderNo,
      title,
    }

    updateLinksByType(type, (currentLinks) => [...currentLinks, optimisticLink])
    addLocalAuditLogEntry(
      {
        action: "added",
        type: "link",
        targetOrderNo: orderNo,
        column: type,
        details: messages.dashboard.auditDetails.addedToColumn(getColumnLabel(type)),
      },
      optimisticAuditId,
    )

    startTransition(async () => {
      const result = await addLink(currentOrder.id, orderNo, type)

      if (!result.success || !result.link) {
        updateLinksByType(type, (currentLinks) => currentLinks.filter((link) => link.id !== optimisticLinkId))
        removeLocalAuditLogEntry(optimisticAuditId)
        toast({
          title: messages.dashboard.toasts.error,
          description: result.error || messages.dashboard.toasts.failedToAddLink,
          variant: "destructive",
        })
        return
      }

      updateLinksByType(type, (currentLinks) =>
        currentLinks.map((link) => (link.id === optimisticLinkId ? result.link! : link)),
      )

      const auditResult = await addAuditLogEntry(
        currentOrder.id,
        "added",
        "link",
        orderNo,
        type,
        messages.dashboard.auditDetails.addedToColumn(getColumnLabel(type)),
      )

      if (!auditResult.success) {
        removeLocalAuditLogEntry(optimisticAuditId)
        toast({
          title: messages.dashboard.toasts.linkSavedNoAudit,
          description: messages.dashboard.toasts.linkSavedNoAuditDescription,
          variant: "destructive",
        })
      }

      toast({
        title: messages.dashboard.toasts.linkAdded,
        description: messages.dashboard.toasts.linkAddedDescription(orderNo, getColumnLabel(type)),
      })
    })
  }

  const handleRemoveLink = (id: string, type: "same" | "relations" | "references") => {
    const links = type === "same" ? sameLinks : type === "relations" ? relationLinks : referenceLinks
    const link = links.find((candidateLink) => candidateLink.id === id)

    if (link) {
      setRemoveDialog({
        open: true,
        linkId: id,
        linkType: type,
        linkInfo: { orderNo: link.orderNo, title: link.title },
      })
    }
  }

  const confirmRemoveLink = async () => {
    const { linkId, linkType, linkInfo } = removeDialog

    if (!linkId || !linkType) return

    startTransition(async () => {
      const result = await removeLink(linkId)

      if (!result.success) {
        toast({
          title: messages.dashboard.toasts.error,
          description: result.error || messages.dashboard.toasts.failedToRemoveLink,
          variant: "destructive",
        })
        return
      }

      if (linkType === "same") {
        setSameLinks((prev) => prev.filter((link) => link.id !== linkId))
      } else if (linkType === "relations") {
        setRelationLinks((prev) => prev.filter((link) => link.id !== linkId))
      } else {
        setReferenceLinks((prev) => prev.filter((link) => link.id !== linkId))
      }

      if (linkInfo) {
        await addAuditLogEntry(
          currentOrder.id,
          "removed",
          "link",
          linkInfo.orderNo,
          linkType,
          messages.dashboard.auditDetails.removedFromColumn(getColumnLabel(linkType)),
        )

        addLocalAuditLogEntry({
          action: "removed",
          type: "link",
          targetOrderNo: linkInfo.orderNo,
          column: linkType,
          details: messages.dashboard.auditDetails.removedFromColumn(getColumnLabel(linkType)),
        })
      }

      toast({
        title: messages.dashboard.toasts.linkRemoved,
        description: messages.dashboard.toasts.linkRemovedDescription,
      })

      setRemoveDialog({ open: false, linkId: null, linkType: null, linkInfo: null })
    })
  }

  const handleAcceptCandidate = async (candidate: Candidate) => {
    const targetLinks =
      candidate.suggestedColumn === "same"
        ? sameLinks
        : candidate.suggestedColumn === "relations"
          ? relationLinks
          : referenceLinks

    const isDuplicate = targetLinks.some((link) => link.orderNo === candidate.orderNo)

    if (isDuplicate) {
      toast({
        title: messages.dashboard.toasts.alreadyLinked,
        description: messages.dashboard.toasts.duplicateInColumn(candidate.orderNo, getColumnLabel(candidate.suggestedColumn)),
        variant: "destructive",
      })
      return
    }

    startTransition(async () => {
      const result = await acceptCandidate(candidate.id, currentOrder.id)

      if (!result.success || !result.link) {
        // Server deleted the candidate due to dedup — sync local state
        if (result.error?.includes("already in")) {
          setCandidates((prev) => prev.filter((c) => c.id !== candidate.id))
        }
        toast({
          title: messages.dashboard.toasts.error,
          description: result.error || messages.dashboard.toasts.failedToAcceptCandidate,
          variant: "destructive",
        })
        return
      }

      const acceptedLink = result.link

      if (candidate.suggestedColumn === "same") {
        setSameLinks((prev) => [...prev, acceptedLink])
      } else if (candidate.suggestedColumn === "relations") {
        setRelationLinks((prev) => [...prev, acceptedLink])
      } else {
        setReferenceLinks((prev) => [...prev, acceptedLink])
      }

      setCandidates((prev) => prev.filter((currentCandidate) => currentCandidate.id !== candidate.id))

      await addAuditLogEntry(
        currentOrder.id,
        "added",
        "candidate",
        candidate.orderNo,
        candidate.suggestedColumn,
        messages.dashboard.auditDetails.acceptedCandidate,
      )

      addLocalAuditLogEntry({
        action: "added",
        type: "candidate",
        targetOrderNo: candidate.orderNo,
        column: candidate.suggestedColumn,
        details: messages.dashboard.auditDetails.acceptedCandidate,
      })

      toast({
        title: messages.dashboard.toasts.candidateAccepted,
        description: messages.dashboard.toasts.candidateAcceptedDescription(
          candidate.orderNo,
          getColumnLabel(candidate.suggestedColumn),
        ),
      })
    })
  }

  const handleDismissCandidate = (candidate: Candidate) => {
    setCandidates((prev) => prev.filter((c) => c.id !== candidate.id))

    startTransition(async () => {
      const result = await removeCandidate(candidate.id)

      if (!result.success) {
        setCandidates((prev) => [...prev, candidate])
        toast({
          title: messages.dashboard.toasts.error,
          description: result.error || messages.dashboard.toasts.failedToAcceptCandidate,
          variant: "destructive",
        })
      }
    })
  }

  const handleAssetUploaded = ({
    asset,
    auditLogEntry,
    assetStatus: nextAssetStatus,
  }: {
    asset: ImageAsset
    auditLogEntry: AuditLogEntry
    assetStatus: Order["assetStatus"]
  }) => {
    setImageAssets((prev) => [asset, ...prev])
    setSelectedImage(asset.id)
    setAssetStatus(nextAssetStatus)
    setAuditLog((prev) => [auditLogEntry, ...prev])
    scheduleAuditHighlightClear(auditLogEntry.id)
    toast({
      title: messages.dashboard.panels.assets.uploadComplete,
      description: messages.dashboard.panels.assets.uploadCompleteDescription(asset.filename),
    })
  }

  const handleAssetUpdated = ({
    asset,
    auditLogEntry,
    assetStatus: nextAssetStatus,
  }: {
    asset: ImageAsset
    auditLogEntry: AuditLogEntry
    assetStatus: Order["assetStatus"]
  }) => {
    setImageAssets((prev) =>
      prev.map((currentAsset) => {
        if (currentAsset.id === asset.id) {
          return asset
        }

        return asset.isHero && currentAsset.isHero ? { ...currentAsset, isHero: false } : currentAsset
      }),
    )
    setSelectedImage(asset.id)
    setAssetStatus(nextAssetStatus)
    setAuditLog((prev) => [auditLogEntry, ...prev])
    scheduleAuditHighlightClear(auditLogEntry.id)
  }

  const [removeDialog, setRemoveDialog] = useState<{
    open: boolean
    linkId: string | null
    linkType: "same" | "relations" | "references" | null
    linkInfo: { orderNo: string; title: string } | null
  }>({
    open: false,
    linkId: null,
    linkType: null,
    linkInfo: null,
  })

  return (
    <div className="ops-dashboard">
      {isPending && (
        <div className="pointer-events-none fixed right-4 top-4 z-50">
            <div className="ops-panel flex items-center gap-3 px-5 py-3.5">
              <span className="h-2 w-2 rounded-full bg-[var(--accent)] animate-pulse" />
              <div>
                <p className="ops-kicker">{messages.common.syncing}</p>
                <p className="text-[13px] font-medium text-[var(--ink-1)]">{messages.common.syncingDescription}</p>
              </div>
            </div>
        </div>
      )}

      <div className="mx-auto max-w-[1680px] px-4 py-5 md:px-6 xl:px-8">
        <div className="grid gap-5 xl:grid-cols-[68px_minmax(0,1fr)]">
          <aside className="hidden xl:block">
            <div className="ops-nav sticky top-4 flex h-[calc(100vh-2rem)] flex-col items-center justify-between px-2.5 py-4">
              <div className="flex flex-col items-center gap-5">
                <div className="flex h-10 w-10 items-center justify-center rounded-[10px] bg-[var(--ink-1)] text-[11px] font-semibold tracking-[0.18em] text-white">
                  OA
                </div>
                <span aria-hidden="true" className="h-px w-7 bg-[var(--hairline)]" />
                <nav className="flex flex-col gap-1">
                    {[
                      { href: "#overview", label: messages.dashboard.nav.overview, icon: LayoutDashboard },
                      { href: "#connections", label: messages.dashboard.nav.connections, icon: Workflow },
                      { href: "#assets", label: messages.dashboard.nav.assets, icon: GalleryVerticalEnd },
                      { href: "#activity", label: messages.dashboard.nav.activity, icon: ClipboardList },
                    ].map(({ href, label, icon: Icon }, index) => (
                      <a
                        key={label}
                        className={`ops-nav-button ops-focus-ring ${index === 0 ? "ops-nav-button-active" : ""}`}
                        href={href}
                        title={label}
                      >
                        <Icon className="h-[18px] w-[18px]" strokeWidth={1.75} />
                    </a>
                  ))}
                </nav>
              </div>

              <div className="flex flex-col items-center gap-2">
                <div title={userEmail ?? ""} className="flex h-9 w-9 cursor-default items-center justify-center rounded-full border border-[var(--hairline)] bg-[var(--secondary)] text-xs font-semibold text-[var(--ink-2)]">
                  {(userEmail ?? "?")[0]?.toUpperCase()}
                </div>
              </div>
            </div>
          </aside>

          <div className="space-y-5">
            <header id="overview" className="rounded-xl border border-[var(--hairline)] bg-white shadow-[0_1px_2px_rgba(15,17,22,0.03)]">
              {/* Toolbar row */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--soft-divider)] px-5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-[10.5px] font-semibold uppercase tracking-[0.08em] text-[var(--ink-5)]">{messages.dashboard.appName}</span>
                  <LanguageSwitcher className="hidden md:flex" />
                  <Select value={currentOrder.orderNo} onValueChange={(orderNo) => router.push(`/orders/${orderNo}`)}>
                    <SelectTrigger className="ops-focus-ring h-7 gap-1 rounded-full border border-[var(--hairline)] bg-white px-2.5 text-[11.5px] font-medium text-[var(--ink-2)] shadow-none">
                      <Package className="h-3 w-3 shrink-0" />
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {initialData.allOrders.map((order) => (
                        <SelectItem key={order.id} value={order.orderNo}>{order.orderNo}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <span className="inline-flex h-5 items-center gap-1 rounded-full border border-emerald-200/70 bg-emerald-50 px-2 text-[10.5px] font-medium text-emerald-700">
                    <span aria-hidden="true" className="inline-block h-1.5 w-1.5 rounded-full bg-emerald-500" />
                    {currentStatus}
                  </span>
                </div>

                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--ink-5)]" />
                    <Input
                      ref={searchInputRef}
                      className="ops-focus-ring h-8 rounded-md border-[var(--hairline-strong)] bg-white pl-8 pr-3 text-[13px] placeholder:text-[var(--ink-5)]"
                      placeholder={messages.dashboard.searchPlaceholder}
                      value={searchQuery}
                      onChange={(event) => setSearchQuery(event.target.value)}
                    />
                  </div>
                  {isFiltered ? (
                    <span className="flex items-center gap-1 text-[12px] font-medium text-[var(--accent)]">
                      <Search className="h-3 w-3" />{messages.dashboard.resultsVisible(visibleLinks)}
                    </span>
                  ) : null}
                  <div className="flex items-center gap-1.5 rounded-md border border-[var(--hairline-strong)] bg-white px-2.5 py-1.5">
                    <Switch id="display-mode" checked={displayAsImage} onCheckedChange={toggleDisplayMode} />
                    <Label htmlFor="display-mode" className="cursor-pointer text-[12px] text-[var(--ink-3)]">
                      {messages.dashboard.imageLabels}
                    </Label>
                  </div>
                  <ExportDropdown
                    className="h-8 rounded-md border-[var(--hairline-strong)] bg-white px-3 text-[13px] shadow-none"
                    relationLinks={relationLinks}
                    referenceLinks={referenceLinks}
                    sameLinks={sameLinks}
                  />
                  <SignOutButton
                    buttonClassName="ops-focus-ring h-8 rounded-md border-[var(--hairline-strong)] bg-white px-3 text-[12.5px] text-[var(--ink-3)] shadow-none hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
                    email={null}
                    showEmail={false}
                    variant="outline"
                  />
                </div>
              </div>

              {/* Title row */}
              <div className="px-5 pb-5 pt-4">
                <TruncatedTooltip
                  as="h1"
                  className="ops-heading-display text-[1.6rem] leading-tight text-[var(--ink-1)]"
                  text={currentOrder.title}
                />
                <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1">
                  <span className="font-mono text-[11.5px] text-[var(--ink-4)]">{currentOrder.orderNo}</span>
                  <span className="text-[var(--ink-5)]">·</span>
                  <span className="text-[12px] text-[var(--ink-4)]">
                    {messages.dashboard.createdPrefix} {currentOrder.createdDate}
                  </span>
                  <span className="text-[var(--ink-5)]">·</span>
                  <span className="text-[12px] text-[var(--ink-4)]">
                    {messages.dashboard.updatedPrefix} {currentOrder.updatedDate}
                  </span>
                  <span className="text-[var(--ink-5)]">·</span>
                  <span className={cn(
                    "inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-medium",
                    resolvedAssetStatus === "ready" ? "border-emerald-200/70 bg-emerald-50 text-emerald-700" :
                    resolvedAssetStatus === "partial" ? "border-amber-200/70 bg-amber-50 text-amber-700" :
                    "border-rose-200/70 bg-rose-50 text-rose-700"
                  )}>
                    <ImageIcon className="h-2.5 w-2.5" />
                    {messages.dashboard.panels.assets.readinessLabels[resolvedAssetStatus]}
                  </span>
                  <span className="text-[var(--ink-5)]">·</span>
                  <span className="text-[12px] text-[var(--ink-4)]">
                    {messages.dashboard.heroDescription}
                  </span>
                </div>
              </div>
            </header>

            <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
              <section id="connections" className="ops-panel overflow-hidden">
                <div className="flex items-center justify-between border-b border-[var(--soft-divider)] px-5 py-3">
                  <h2 className="text-[13px] font-semibold text-[var(--ink-1)]">{messages.dashboard.connections.title}</h2>
                  <span className="text-[11.5px] text-[var(--ink-5)] tabular-nums">
                    {totalLinks}
                  </span>
                </div>

                <div className="grid divide-y divide-[var(--soft-divider)] lg:grid-cols-3 lg:divide-x lg:divide-y-0">
                  <LinkColumn
                    availableOrders={initialData.allOrders}
                    description={messages.dashboard.connections.column.same.description}
                    displayAsImage={displayAsImage}
                    expandedGroups={expandedGroups}
                    imageAssets={imageAssets}
                    isFiltered={isFiltered}
                    links={filteredSameLinks}
                    onAddLink={handleAddLink}
                    onRemoveLink={handleRemoveLink}
                    onToggleGroup={handleToggleGroup}
                    title={messages.dashboard.connections.column.same.title}
                    totalCount={sameLinks.length}
                    type="same"
                  />
                  <LinkColumn
                    availableOrders={initialData.allOrders}
                    description={messages.dashboard.connections.column.relations.description}
                    displayAsImage={displayAsImage}
                    expandedGroups={expandedGroups}
                    imageAssets={imageAssets}
                    isFiltered={isFiltered}
                    links={filteredRelationLinks}
                    onAddLink={handleAddLink}
                    onRemoveLink={handleRemoveLink}
                    onToggleGroup={handleToggleGroup}
                    title={messages.dashboard.connections.column.relations.title}
                    totalCount={relationLinks.length}
                    type="relations"
                  />
                  <LinkColumn
                    availableOrders={initialData.allOrders}
                    description={messages.dashboard.connections.column.references.description}
                    displayAsImage={displayAsImage}
                    expandedGroups={expandedGroups}
                    imageAssets={imageAssets}
                    isFiltered={isFiltered}
                    links={filteredReferenceLinks}
                    onAddLink={handleAddLink}
                    onRemoveLink={handleRemoveLink}
                    onToggleGroup={handleToggleGroup}
                    title={messages.dashboard.connections.column.references.title}
                    totalCount={referenceLinks.length}
                    type="references"
                  />
                </div>
              </section>

              <aside className="space-y-2 xl:sticky xl:top-4 xl:self-start">
                <div id="assets">
                  <PanelErrorBoundary
                    retryLabel={messages.common.retryPanel}
                    title={messages.dashboard.panels.assets.title}
                    description={messages.common.genericPanelErrorDescription}
                  >
                    <ImageAssetsPanel
                      assetStatus={assetStatus}
                      images={imageAssets}
                      isLoading={areRailPanelsLoading}
                      onAssetUploaded={handleAssetUploaded}
                      onAssetUpdated={handleAssetUpdated}
                      onSelectImage={setSelectedImage}
                      orderId={currentOrder.id}
                      selectedImage={selectedImage}
                    />
                  </PanelErrorBoundary>
                </div>
                <div>
                  <PanelErrorBoundary
                    retryLabel={messages.common.retryPanel}
                    title={messages.dashboard.panels.candidates.title}
                    description={messages.common.genericPanelErrorDescription}
                  >
                    <CandidatesPanel
                      candidates={candidates}
                      isLoading={areRailPanelsLoading}
                      onAcceptCandidate={handleAcceptCandidate}
                      onDismissCandidate={handleDismissCandidate}
                    />
                  </PanelErrorBoundary>
                </div>
                <div id="activity">
                  <PanelErrorBoundary
                    retryLabel={messages.common.retryPanel}
                    title={messages.dashboard.panels.audit.title}
                    description={messages.common.genericPanelErrorDescription}
                  >
                    <AuditLogPanel
                      entries={auditLog}
                      highlightedEntryId={highlightedAuditEntryId}
                      isLoading={areRailPanelsLoading}
                    />
                  </PanelErrorBoundary>
                </div>
              </aside>
            </div>
          </div>
        </div>
      </div>

      <RemoveLinkDialog
        linkInfo={removeDialog.linkInfo}
        onConfirm={confirmRemoveLink}
        onOpenChange={(open) => setRemoveDialog({ ...removeDialog, open })}
        open={removeDialog.open}
      />

      <KeyboardShortcutsHint />
    </div>
  )
}
