export type JsonValue =
  | string
  | number
  | boolean
  | null
  | { [key: string]: JsonValue | undefined }
  | JsonValue[]

export type LinkType = "same" | "relations" | "references"
export type AssetRole = "hero" | "detail" | "lifestyle" | "reference"
export type AssetReviewStatus = "pending" | "approved" | "rejected" | "needs_update"
export type AssetReviewJudgment = "approved" | "needs_update" | "rejected" | "on_hold"
export type AssetStatus = "missing" | "partial" | "ready"
export type CandidateConfidence = "high" | "medium" | "low"
export type CandidateStatus = "pending" | "accepted" | "rejected" | "dismissed"
export type OrderReviewStatus = "new" | "in_review" | "reviewed" | "blocked"
export type OrderPriority = "low" | "normal" | "high" | "urgent"
export type ProfileRole = "designer" | "reviewer" | "producer" | "manager" | "admin"

export type ActionResult<T> =
  | { success: true; data: T }
  | { success: false; error: string; code?: string }

export type ReadActionResult<T> =
  | { data: T; error: null }
  | { data: null; error: string; code?: string }

export interface Link {
  id: string
  orderNo: string
  title: string
  group?: string
  imageAssetId?: string // Link to image asset for display mode
  linkType?: LinkType
  source?: "manual" | "candidate" | "system"
  confidence?: number | null
  note?: string | null
}

export interface Candidate {
  id: string
  sourceOrderId?: string
  targetOrderId?: string
  orderNo: string
  title: string
  reason: string
  confidence: CandidateConfidence
  suggestedColumn: LinkType
  status?: CandidateStatus
  resolvedAt?: string | null
}

export interface ImageAsset {
  id: string
  url: string
  storagePath: string
  filename: string
  assetRole: AssetRole
  reviewStatus: AssetReviewStatus
  isHero: boolean
  tags: string[]
  note: string
  uploadDate: string
  uploadedAt?: string
  uploadedBy?: string | null
  reviewedBy?: string | null
  reviewedAt?: string | null
  fileSizeBytes?: number | null
  mimeType?: string | null
  width?: number | null
  height?: number | null
  metadata?: JsonValue
  latestReview?: AssetReview | null
}

export interface Order {
  id: string
  orderNo: string
  title: string
  status: string
  reviewStatus?: OrderReviewStatus
  assetStatus: AssetStatus
  createdDate: string
  updatedDate: string
  createdAt?: string
  updatedAt?: string
  assigneeId?: string | null
  reviewerId?: string | null
  priority?: OrderPriority
  brand?: string | null
  season?: string | null
  category?: string | null
  channel?: string | null
  dueAt?: string | null
  reviewedBy?: string | null
  reviewedAt?: string | null
  metadata?: JsonValue
}

export interface AuditLogEntry {
  id: string
  action: "added" | "removed" | "updated"
  type: "link" | "tag" | "candidate" | "asset" | "order" | "review" | "comment" | "payment" | "allocation"
  targetOrderNo: string
  column?: LinkType
  timestamp: string
  details?: string
  createdAt?: string
  actorUserId?: string | null
  actorName?: string | null
  eventName?: string | null
  entityType?: string | null
  entityId?: string | null
  before?: JsonValue
  after?: JsonValue
  metadata?: JsonValue
}

export interface ProfileSummary {
  id: string
  email: string
  displayName: string
  role: ProfileRole
  avatarUrl?: string | null
  tenantId?: string | null
  tenantName?: string | null
  tenantMode?: "normal" | "read_only" | "closed" | null
  isDemoUser?: boolean
  isDemoTenant?: boolean
}

export interface AssetReview {
  id: string
  assetId: string
  orderId: string
  reviewerId?: string | null
  judgment: AssetReviewJudgment
  reasonId?: string | null
  reasonText?: string | null
  commentText?: string | null
  assetSnapshot?: JsonValue
  createdAt: string
}

export interface ReviewDraft {
  id: string
  assetId: string
  orderId: string
  reviewerId: string
  judgment?: AssetReviewJudgment | null
  reasonId?: string | null
  reasonText?: string | null
  commentText?: string | null
  updatedAt: string
}

export interface RejectionReason {
  id: string
  code: string
  labelJa: string
  labelEn: string
  descriptionJa?: string | null
  descriptionEn?: string | null
  severity: "minor" | "major" | "blocker"
  displayOrder: number
  tenantId?: string | null
  isSystem?: boolean
}

export type SavedViewScope = "order_list" | "asset_studio" | "activity_log"

export interface SavedView {
  id: string
  scope: SavedViewScope
  orderId?: string | null
  name: string
  filters: Record<string, JsonValue | undefined>
  isDefault: boolean
  updatedAt: string
}

export interface OrderListRow extends Order {
  totalAssets: number
  pendingAssets: number
  approvedAssets: number
  needsUpdateAssets: number
  rejectedAssets: number
  hasHeroImage: boolean
  totalLinks: number
  pendingCandidates: number
  latestActivityAt?: string | null
  assignee?: ProfileSummary | null
  reviewer?: ProfileSummary | null
  outstanding?: number | null
}

export interface OrderListData {
  orders: OrderListRow[]
  total: number
  page: number
  pageSize: number
  savedViews: SavedView[]
  kpis: {
    pendingReview: number
    inReview: number
    blocked: number
    withAlerts: number
    completedThisMonth: number
    total: number
  }
}

export interface AssetSummary {
  total: number
  heroCount: number
  pending: number
  approved: number
  needsUpdate: number
  rejected: number
  assetStatus: AssetStatus
}

export interface ReviewSummary {
  pending: number
  done: number
  blocked: number
  total: number
}

export interface RelationSummary {
  same: number
  relations: number
  references: number
  candidates: number
  total: number
}

export interface WorkbenchData {
  currentOrder: Order
  assignee: ProfileSummary | null
  assetSummary: AssetSummary
  reviewSummary: ReviewSummary
  relationSummary: RelationSummary
  recentActivity: AuditLogEntry[]
  previewAssets: ImageAsset[]
}

export interface AssetStudioData {
  order: Order
  assets: ImageAsset[]
  stats: AssetSummary
  assetAuditLogs: AuditLogEntry[]
  savedViews: SavedView[]
}

export interface ReviewQueueData {
  order: Order
  assets: ImageAsset[]
  total: number
  page: number
  pageSize: number
  filters: {
    query: string
    status: AssetReviewStatus | "all"
    assetRole: AssetRole | "all"
  }
  stats: {
    pending: number
    needsUpdate: number
    approved: number
    rejected: number
    total: number
  }
  rejectionReasons: RejectionReason[]
  reviewDrafts: ReviewDraft[]
  progress: {
    total: number
    done: number
    byRole: Array<{ assetRole: AssetRole; total: number; done: number }>
  }
}

export interface RelationNode {
  id: string
  orderNo: string
  title: string
  relationType?: LinkType | "center" | "candidate"
  status?: string | null
}

export interface RelationEdge {
  id: string
  sourceId: string
  targetId: string
  linkType: LinkType
  confidence?: number | null
  isCandidate?: boolean
}

export interface RelationMapData {
  center: Order
  nodes: RelationNode[]
  links: RelationEdge[]
  candidates: Candidate[]
}

export type CommentEntityType = "order" | "asset" | "review" | "link"
export type NotificationTriggerType = "mention"

export interface Comment {
  id: string
  orderId: string
  entityType: CommentEntityType
  entityId: string
  authorId: string
  authorEmail?: string
  authorName?: string
  authorAvatar?: string | null
  content: string
  mentionIds: string[]
  mentionText: string[]
  rejectionReasonId?: string | null
  createdAt: string
  updatedAt: string
  deletedAt?: string | null
}

export interface CommentThread {
  entityType: CommentEntityType
  entityId: string
  comments: Comment[]
  totalCount: number
}

export interface Notification {
  id: string
  recipientId: string
  triggerType: NotificationTriggerType
  entityType: CommentEntityType
  entityId: string
  orderId: string
  commentId: string
  authorId?: string
  authorEmail?: string
  authorName?: string
  authorAvatar?: string | null
  orderNo?: string
  orderTitle?: string
  isRead: boolean
  readAt?: string | null
  createdAt: string
}

export interface ActivityLogData {
  order: Order
  entries: AuditLogEntry[]
  total: number
  page: number
  pageSize: number
  filters: {
    query: string
    entryType: AuditLogEntry["type"] | "all"
    eventName: string
    actorName: string
    dateFrom: string
    dateTo: string
  }
  stats: {
    totalEvents: number
    assetEvents: number
    reviewEvents: number
    linkEvents: number
    candidateEvents: number
    tagEvents: number
    commentEvents: number
    orderEvents: number
    paymentEvents: number
    allocationEvents: number
  }
  savedViews: SavedView[]
  comments?: CommentThread | null
}

export type PaymentMethod = "bank_transfer" | "cash" | "other"
export type PaymentAllocationStatus = "unallocated" | "partially_allocated" | "fully_allocated" | "voided"

export interface PaymentListRow {
  id: string
  paymentNo: string
  receivedAt: string
  amount: number
  currency: string
  method: PaymentMethod
  payerName: string
  allocated: number
  unallocated: number
  allocationStatus: PaymentAllocationStatus
  voidedAt: string | null
}

export interface PaymentListData {
  rows: PaymentListRow[]
  totalCount: number
  page: number
  pageSize: number
  summary: {
    unallocatedTotal: number
    unallocatedCount: number
  }
  canOperate: boolean
  canApprove: boolean
  closedThrough: string | null
}

export interface PaymentAllocationEntry {
  id: string
  paymentId: string
  paymentNo: string
  payerName: string
  orderId: string
  orderNo: string
  orderTitle: string
  amount: number
  effectiveOn: string
  reversesAllocationId: string | null
  reason: string | null
  createdAt: string
  createdById: string | null
  createdByName: string | null
}

export interface OpenOrderRow {
  orderId: string
  orderNo: string
  title: string
  orderTotal: number
  paid: number
  outstanding: number
}

export interface PaymentDetailData {
  payment: PaymentListRow & {
    externalRef: string | null
    memo: string | null
    createdAt: string
    voidReason: string | null
  }
  allocations: PaymentAllocationEntry[]
  openOrders: OpenOrderRow[]
  canOperate: boolean
  canApprove: boolean
  isAdmin: boolean
  currentUserId: string | null
}

export interface OrderPaymentData {
  order: Order
  summary: {
    orderTotal: number
    paid: number
    outstanding: number
  }
  allocations: PaymentAllocationEntry[]
  canOperate: boolean
}
