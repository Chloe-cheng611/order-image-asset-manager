"use client"

import { useState, useEffect, useRef, useTransition } from "react"
import { Badge } from "@/components/ui/badge"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Switch } from "@/components/ui/switch"
import { Search, ChevronRight, Home, Package, Loader2 } from "lucide-react"
import { LinkColumn } from "@/components/link-column"
import { CandidatesPanel } from "@/components/candidates-panel"
import { ImageAssetsPanel } from "@/components/image-assets-panel"
import { RemoveLinkDialog } from "@/components/remove-link-dialog"
import { AuditLogPanel } from "@/components/audit-log-panel"
import { KeyboardShortcutsHint } from "@/components/keyboard-shortcuts-hint"
import { ExportDropdown } from "@/components/export-dropdown"
import { SignOutButton } from "@/components/auth/sign-out-button"
import { addLink, removeLink, acceptCandidate, addAuditLogEntry } from "@/lib/actions"
import { useToast } from "@/hooks/use-toast"
import type { Link, Candidate, AuditLogEntry, Order, ImageAsset } from "@/lib/types"
import { cn } from "@/lib/utils"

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

export function ImageAssetManagement({ initialData, userEmail }: ImageAssetManagementProps) {
  const [searchQuery, setSearchQuery] = useState("")
  const [selectedImage, setSelectedImage] = useState<string | null>(null)
  const [displayAsImage, setDisplayAsImage] = useState(false)
  const { toast } = useToast()
  const searchInputRef = useRef<HTMLInputElement>(null)
  const [isMobile, setIsMobile] = useState(false)
  const [isPending, startTransition] = useTransition()

  const [sameLinks, setSameLinks] = useState<Link[]>(initialData.sameLinks)
  const [relationLinks, setRelationLinks] = useState<Link[]>(initialData.relationLinks)
  const [referenceLinks, setReferenceLinks] = useState<Link[]>(initialData.referenceLinks)
  const [candidates, setCandidates] = useState<Candidate[]>(initialData.candidates)
  const [auditLog, setAuditLog] = useState<AuditLogEntry[]>(initialData.auditLog)
  const [imageAssets] = useState<ImageAsset[]>(initialData.imageAssets)

  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set(["main", "variants", "accessories"]))

  const currentOrder = initialData.currentOrder

  useEffect(() => {
    const checkMobile = () => setIsMobile(window.innerWidth < 1024)
    checkMobile()
    window.addEventListener("resize", checkMobile)
    return () => window.removeEventListener("resize", checkMobile)
  }, [])

  useEffect(() => {
    const handleKeyPress = (e: KeyboardEvent) => {
      // "/" focuses search
      if (e.key === "/" && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        searchInputRef.current?.focus()
      }
      // "D" toggles display mode
      else if ((e.key === "d" || e.key === "D") && !e.ctrlKey && !e.metaKey) {
        const target = e.target as HTMLElement
        if (target.tagName !== "INPUT" && target.tagName !== "TEXTAREA") {
          e.preventDefault()
          setDisplayAsImage((prev) => !prev)
          toast({
            title: "Display mode toggled",
            description: `Now showing ${!displayAsImage ? "image names" : "order titles"}`,
          })
        }
      }
    }

    window.addEventListener("keydown", handleKeyPress)
    return () => window.removeEventListener("keydown", handleKeyPress)
  }, [displayAsImage, toast])

  const handleToggleGroup = (group: string) => {
    const newExpanded = new Set(expandedGroups)
    if (newExpanded.has(group)) {
      newExpanded.delete(group)
    } else {
      newExpanded.add(group)
    }
    setExpandedGroups(newExpanded)
  }

  const addLocalAuditLogEntry = (entry: Omit<AuditLogEntry, "id" | "timestamp">) => {
    const newEntry: AuditLogEntry = {
      ...entry,
      id: `temp-${Date.now()}`,
      timestamp: "Just now",
    }
    setAuditLog((prev) => [newEntry, ...prev])
  }

  const handleAddLink = async (orderNo: string, title: string, type: "same" | "relations" | "references") => {
    const existingLinks = type === "same" ? sameLinks : type === "relations" ? relationLinks : referenceLinks
    const isDuplicate = existingLinks.some((link) => link.orderNo === orderNo)

    if (isDuplicate) {
      toast({
        title: "Already linked",
        description: `${orderNo} is already in the ${type.toUpperCase()} column.`,
        variant: "destructive",
      })
      return
    }

    startTransition(async () => {
      const result = await addLink(currentOrder.id, orderNo, type)
      
      if (!result.success || !result.link) {
        toast({
          title: "Error",
          description: result.error || "Failed to add link",
          variant: "destructive",
        })
        return
      }

      const newLink = result.link

      if (type === "same") {
        setSameLinks((prev) => [...prev, newLink])
      } else if (type === "relations") {
        setRelationLinks((prev) => [...prev, newLink])
      } else {
        setReferenceLinks((prev) => [...prev, newLink])
      }

      // Add audit log entry
      await addAuditLogEntry(
        currentOrder.id,
        "added",
        "link",
        orderNo,
        type,
        `Added to ${type.toUpperCase()} column`
      )

      addLocalAuditLogEntry({
        action: "added",
        type: "link",
        targetOrderNo: orderNo,
        column: type,
        details: `Added to ${type.toUpperCase()} column`,
      })

      toast({
        title: "Link added",
        description: `${orderNo} has been added to ${type.toUpperCase()}.`,
      })
    })
  }

  const handleRemoveLink = (id: string, type: "same" | "relations" | "references") => {
    const links = type === "same" ? sameLinks : type === "relations" ? relationLinks : referenceLinks
    const link = links.find((l) => l.id === id)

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
          title: "Error",
          description: result.error || "Failed to remove link",
          variant: "destructive",
        })
        return
      }

      if (linkType === "same") {
        setSameLinks((prev) => prev.filter((l) => l.id !== linkId))
      } else if (linkType === "relations") {
        setRelationLinks((prev) => prev.filter((l) => l.id !== linkId))
      } else {
        setReferenceLinks((prev) => prev.filter((l) => l.id !== linkId))
      }

      if (linkInfo) {
        // Add audit log entry
        await addAuditLogEntry(
          currentOrder.id,
          "removed",
          "link",
          linkInfo.orderNo,
          linkType,
          `Removed from ${linkType.toUpperCase()} column`
        )

        addLocalAuditLogEntry({
          action: "removed",
          type: "link",
          targetOrderNo: linkInfo.orderNo,
          column: linkType,
          details: `Removed from ${linkType.toUpperCase()} column`,
        })
      }

      toast({
        title: "Link removed",
        description: "The link has been successfully removed.",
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
        title: "Already linked",
        description: `${candidate.orderNo} is already in the ${candidate.suggestedColumn.toUpperCase()} column.`,
        variant: "destructive",
      })
      return
    }

    startTransition(async () => {
      const result = await acceptCandidate(candidate.id, currentOrder.id)

      if (!result.success || !result.link) {
        toast({
          title: "Error",
          description: result.error || "Failed to accept candidate",
          variant: "destructive",
        })
        return
      }

      const newLink = result.link

      if (candidate.suggestedColumn === "same") {
        setSameLinks((prev) => [...prev, newLink])
      } else if (candidate.suggestedColumn === "relations") {
        setRelationLinks((prev) => [...prev, newLink])
      } else {
        setReferenceLinks((prev) => [...prev, newLink])
      }

      setCandidates((prev) => prev.filter((c) => c.id !== candidate.id))

      // Add audit log entry
      await addAuditLogEntry(
        currentOrder.id,
        "added",
        "candidate",
        candidate.orderNo,
        candidate.suggestedColumn,
        "Accepted candidate suggestion"
      )

      addLocalAuditLogEntry({
        action: "added",
        type: "candidate",
        targetOrderNo: candidate.orderNo,
        column: candidate.suggestedColumn,
        details: "Accepted candidate suggestion",
      })

      toast({
        title: "Candidate accepted",
        description: `${candidate.orderNo} has been added to ${candidate.suggestedColumn.toUpperCase()}.`,
      })
    })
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
    <div className="min-h-screen bg-background">
      {/* Loading overlay */}
      {isPending && (
        <div className="fixed inset-0 bg-background/50 backdrop-blur-sm z-50 flex items-center justify-center">
          <div className="flex items-center gap-2 bg-card px-4 py-2 rounded-lg shadow-lg border">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-sm">Saving...</span>
          </div>
        </div>
      )}

      {/* Header */}
      <header className="border-b border-border bg-card">
        <div className="px-4 md:px-6 py-4">
          {/* Breadcrumbs */}
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-3 overflow-x-auto">
            <Home className="h-4 w-4 flex-shrink-0" />
            <ChevronRight className="h-4 w-4 flex-shrink-0" />
            <span className="whitespace-nowrap">Orders</span>
            <ChevronRight className="h-4 w-4 flex-shrink-0" />
            <span className="whitespace-nowrap">Spring 2024</span>
            <ChevronRight className="h-4 w-4 flex-shrink-0" />
            <span className="text-foreground font-medium whitespace-nowrap">{currentOrder.orderNo}</span>
          </div>

          {/* Order Title & Status */}
          <div className="flex items-start justify-between gap-4 flex-wrap">
            <div className="flex-1 min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <Package className="h-6 w-6 text-primary flex-shrink-0" />
                <h1 className="text-xl md:text-2xl font-semibold text-balance break-words">
                  {currentOrder.orderNo} - {currentOrder.title}
                </h1>
                <Badge variant={currentOrder.status === "active" ? "default" : "secondary"} className="capitalize">
                  {currentOrder.status}
                </Badge>
              </div>
              <p className="text-sm text-muted-foreground mt-2">
                Created: {currentOrder.createdDate} • Updated: {currentOrder.updatedDate}
              </p>
            </div>
            <SignOutButton email={userEmail} />
          </div>
        </div>

        {/* Toolbar */}
        <div className="px-4 md:px-6 py-3 border-t border-border bg-muted/30">
          <div className="flex items-center gap-3 flex-wrap">
            <div className="flex-1 min-w-[200px] relative">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
              <Input
                ref={searchInputRef}
                placeholder="Search orders by number or title... (Press / to focus)"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-10 bg-background"
              />
            </div>

            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2 px-3 py-2 rounded-md bg-background border border-border">
                <Switch id="display-mode" checked={displayAsImage} onCheckedChange={setDisplayAsImage} />
                <Label htmlFor="display-mode" className="text-sm cursor-pointer whitespace-nowrap">
                  Display as Image Name
                </Label>
              </div>

              <ExportDropdown sameLinks={sameLinks} relationLinks={relationLinks} referenceLinks={referenceLinks} />
            </div>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <div className={cn("flex flex-col lg:flex-row", isMobile ? "h-auto" : "h-[calc(100vh-180px)]")}>
        {/* Left Side - 3 Columns */}
        <div className="flex-1 p-4 md:p-6 overflow-auto">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 h-full">
            <LinkColumn
              title="SAME"
              description="Identical orders"
              links={sameLinks}
              type="same"
              onAddLink={handleAddLink}
              onRemoveLink={handleRemoveLink}
              expandedGroups={expandedGroups}
              onToggleGroup={handleToggleGroup}
              availableOrders={initialData.allOrders}
              displayAsImage={displayAsImage}
              imageAssets={imageAssets}
            />
            <LinkColumn
              title="RELATIONS"
              description="Related orders"
              links={relationLinks}
              type="relations"
              onAddLink={handleAddLink}
              onRemoveLink={handleRemoveLink}
              expandedGroups={expandedGroups}
              onToggleGroup={handleToggleGroup}
              availableOrders={initialData.allOrders}
              displayAsImage={displayAsImage}
              imageAssets={imageAssets}
            />
            <LinkColumn
              title="REFERENCES"
              description="Reference orders"
              links={referenceLinks}
              type="references"
              onAddLink={handleAddLink}
              onRemoveLink={handleRemoveLink}
              expandedGroups={expandedGroups}
              onToggleGroup={handleToggleGroup}
              availableOrders={initialData.allOrders}
              displayAsImage={displayAsImage}
              imageAssets={imageAssets}
            />
          </div>
        </div>

        {/* Right Side Panels */}
        <div className="w-full lg:w-96 border-t lg:border-l lg:border-t-0 border-border bg-card overflow-auto">
          <div className="p-4 md:p-6 space-y-6">
            <AuditLogPanel entries={auditLog} />
            <CandidatesPanel candidates={candidates} onAcceptCandidate={handleAcceptCandidate} />
            <ImageAssetsPanel
              images={imageAssets}
              selectedImage={selectedImage}
              onSelectImage={setSelectedImage}
            />
          </div>
        </div>
      </div>

      <RemoveLinkDialog
        open={removeDialog.open}
        onOpenChange={(open) => setRemoveDialog({ ...removeDialog, open })}
        onConfirm={confirmRemoveLink}
        linkInfo={removeDialog.linkInfo}
      />

      <KeyboardShortcutsHint />
    </div>
  )
}
