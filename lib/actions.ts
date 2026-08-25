"use server"

import { createClient } from "@/lib/supabase/server"
import {
  assertDemoQuotaForAsset,
  assertDemoQuotaForCandidate,
  assertDemoQuotaForCurrentTenant,
  assertDemoQuotaForLink,
  assertDemoQuotaForOrder,
  assertDemoUploadFileSize,
  type DemoGuardClient,
} from "@/lib/demo-guard"
import { getIntlLocale } from "@/lib/i18n"
import { getRequestLocale } from "@/lib/i18n/server"
import { revalidatePath } from "next/cache"
import type {
  ActionResult,
  ActivityLogData,
  AssetRole,
  AssetReview,
  AssetReviewJudgment,
  AssetReviewStatus,
  AssetStudioData,
  AuditLogEntry,
  Candidate,
  CandidateStatus,
  Comment,
  CommentEntityType,
  ImageAsset,
  JsonValue,
  Link,
  Notification,
  NotificationTriggerType,
  Order,
  OrderListData,
  OrderListRow,
  ProfileRole,
  ProfileSummary,
  ReadActionResult,
  RejectionReason,
  RelationEdge,
  RelationMapData,
  RelationNode,
  ReviewDraft,
  ReviewQueueData,
  SavedView,
  SavedViewScope,
  WorkbenchData,
} from "./types"

type RelatedOrderRow = { id: string; order_no: string; title: string }
type OrderStatus = "active" | "pending" | "completed"
type LinkType = Link["linkType"] & ("same" | "relations" | "references")
type OrderRow = {
  id: string
  order_no: string | null
  title: string | null
  status: string | null
  review_status?: string | null
  asset_status: string | null
  assignee_id?: string | null
  assignee_email?: string | null
  assignee_display_name?: string | null
  assignee_role?: string | null
  assignee_avatar_url?: string | null
  reviewer_id?: string | null
  reviewer_email?: string | null
  reviewer_display_name?: string | null
  reviewer_role?: string | null
  reviewer_avatar_url?: string | null
  priority?: string | null
  brand?: string | null
  season?: string | null
  category?: string | null
  channel?: string | null
  due_at?: string | null
  reviewed_by?: string | null
  reviewed_at?: string | null
  metadata?: JsonValue | null
  created_at: string | null
  updated_at: string | null
}
type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>
type ImageAssetRow = {
  id: string
  storage_path: string
  filename: string
  asset_role: string | null
  review_status: string | null
  is_hero: boolean | null
  tags: string[] | null
  note: string | null
  uploaded_at: string
  uploaded_by?: string | null
  reviewed_by?: string | null
  reviewed_at?: string | null
  file_size_bytes?: number | null
  mime_type?: string | null
  width?: number | null
  height?: number | null
  metadata?: JsonValue | null
  latest_review?: JsonValue | null
}
type AuditLogRow = {
  id: string
  action: string | null
  entry_type: string | null
  target_order_no: string | null
  column_name?: string | null
  details?: string | null
  created_at: string | null
  actor_user_id?: string | null
  actor_name?: string | null
  event_name?: string | null
  entity_type?: string | null
  entity_id?: string | null
  before?: JsonValue | null
  after?: JsonValue | null
  metadata?: JsonValue | null
}
type AssetWorkflowRpcRow = {
  asset_id: string
  order_id: string
  order_no: string
  audit_log_id: string
  asset_status: string
  audit_details: string
}
type ReviewDraftRow = {
  id: string
  asset_id: string
  order_id: string
  reviewer_id: string
  judgment?: string | null
  reason_id?: string | null
  reason_text?: string | null
  comment_text?: string | null
  updated_at: string | null
}
type SavedViewRow = {
  id: string
  scope: string
  order_id?: string | null
  name: string
  filters: JsonValue | null
  is_default: boolean | null
  updated_at: string | null
}
type CommentRow = {
  id: string
  order_id: string
  entity_type: string
  entity_id: string
  author_id: string
  content: string
  mention_ids: string[] | null
  mention_text: string[] | null
  rejection_reason_id?: string | null
  created_at: string
  updated_at: string
  deleted_at?: string | null
}
type CommentWithAuthor = CommentRow & {
  author_email?: string | null
  author_display_name?: string | null
  author_avatar_url?: string | null
}
type NotificationRow = {
  id: string
  recipient_id: string
  trigger_type: string
  entity_type: string
  entity_id: string
  order_id: string
  comment_id: string
  is_read: boolean
  read_at?: string | null
  created_at: string
}
type NotificationWithDetails = NotificationRow & {
  author_id?: string
  author_email?: string | null
  author_display_name?: string | null
  author_avatar_url?: string | null
  order_no?: string
  order_title?: string
}
type ProfileLookupRow = {
  id: string
  email?: string | null
  display_name?: string | null
  avatar_url?: string | null
}
type NotificationQueryRow = NotificationRow & {
  comment?: { author_id?: string | null } | Array<{ author_id?: string | null }> | null
  order?: { order_no?: string | null; title?: string | null } | Array<{ order_no?: string | null; title?: string | null }> | null
}
type AssetWorkflowActionResult = {
  success: boolean
  error?: string
  asset?: ImageAsset
  assetStatus?: Order["assetStatus"]
  auditLogEntry?: AuditLogEntry
}
type ReviewDecision = Extract<ImageAsset["reviewStatus"], "approved" | "rejected" | "needs_update">
type CandidateDecision = Exclude<CandidateStatus, "pending">

const assetRoles = ["hero", "detail", "lifestyle", "reference"] as const
const assetReviewStatuses = ["pending", "approved", "rejected", "needs_update"] as const
const assetStatuses = ["missing", "partial", "ready"] as const
const orderReviewStatuses = ["new", "in_review", "reviewed", "blocked"] as const
const orderPriorities = ["low", "normal", "high", "urgent"] as const
const orderStatuses = ["active", "pending", "completed"] as const
const profileRoles = ["designer", "reviewer", "producer", "manager", "admin"] as const
const candidateConfidenceLevels = ["high", "medium", "low"] as const
const candidateStatuses = ["pending", "accepted", "rejected", "dismissed"] as const
const linkTypes = ["same", "relations", "references"] as const
const auditActions = ["added", "removed", "updated"] as const
const auditEntryTypes = ["link", "tag", "candidate", "asset", "order", "review", "comment", "payment", "allocation"] as const
const savedViewScopes = ["order_list", "asset_studio", "activity_log"] as const
const commentEntityTypes = ["order", "asset", "review", "link"] as const

function safeText(value: string | null | undefined, fallback = "") {
  return typeof value === "string" && value.trim().length > 0 ? value : fallback
}

function normalizeTags(tags: string[] | null | undefined) {
  if (!Array.isArray(tags)) return []

  return tags
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 12)
}

function normalizeAssetRole(value: string | null | undefined): ImageAsset["assetRole"] {
  return assetRoles.includes(value as ImageAsset["assetRole"]) ? (value as ImageAsset["assetRole"]) : "reference"
}

function normalizeAssetReviewStatus(value: string | null | undefined): ImageAsset["reviewStatus"] {
  return assetReviewStatuses.includes(value as ImageAsset["reviewStatus"])
    ? (value as ImageAsset["reviewStatus"])
    : "pending"
}

function normalizeAssetStatus(value: string | null | undefined): Order["assetStatus"] {
  return assetStatuses.includes(value as Order["assetStatus"]) ? (value as Order["assetStatus"]) : "partial"
}

function normalizeOrderReviewStatus(value: string | null | undefined): NonNullable<Order["reviewStatus"]> {
  return orderReviewStatuses.includes(value as NonNullable<Order["reviewStatus"]>)
    ? (value as NonNullable<Order["reviewStatus"]>)
    : "new"
}

function normalizeOrderPriority(value: string | null | undefined): NonNullable<Order["priority"]> {
  return orderPriorities.includes(value as NonNullable<Order["priority"]>)
    ? (value as NonNullable<Order["priority"]>)
    : "normal"
}

function normalizeOrderStatus(value: string | null | undefined): OrderStatus {
  const normalized = value?.toLowerCase()
  return orderStatuses.includes(normalized as OrderStatus) ? (normalized as OrderStatus) : "active"
}

function normalizeProfileRole(value: string | null | undefined): ProfileRole {
  return profileRoles.includes(value as ProfileRole) ? (value as ProfileRole) : "designer"
}

function normalizeCandidateConfidence(value: string | null | undefined): Candidate["confidence"] {
  return candidateConfidenceLevels.includes(value as Candidate["confidence"]) ? (value as Candidate["confidence"]) : "low"
}

function normalizeCandidateStatus(value: string | null | undefined): CandidateStatus {
  return candidateStatuses.includes(value as CandidateStatus) ? (value as CandidateStatus) : "pending"
}

function normalizeLinkType(value: string | null | undefined): LinkType {
  return linkTypes.includes(value as LinkType) ? (value as LinkType) : "references"
}

function normalizeAuditAction(value: string | null | undefined): AuditLogEntry["action"] {
  return auditActions.includes(value as AuditLogEntry["action"]) ? (value as AuditLogEntry["action"]) : "updated"
}

function normalizeAuditEntryType(value: string | null | undefined): AuditLogEntry["type"] {
  return auditEntryTypes.includes(value as AuditLogEntry["type"]) ? (value as AuditLogEntry["type"]) : "order"
}

function normalizeSavedViewScope(value: string | null | undefined): SavedViewScope {
  return savedViewScopes.includes(value as SavedViewScope) ? (value as SavedViewScope) : "order_list"
}

function normalizeCommentEntityType(value: string | null | undefined): CommentEntityType {
  return commentEntityTypes.includes(value as CommentEntityType) ? (value as CommentEntityType) : "order"
}

function unwrapRelation<T>(value: T | T[] | null | undefined): T | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] ?? null : value
}

function formatComment(row: CommentWithAuthor): Comment {
  return {
    id: row.id,
    orderId: row.order_id,
    entityType: normalizeCommentEntityType(row.entity_type),
    entityId: row.entity_id,
    authorId: row.author_id,
    authorEmail: row.author_email ?? undefined,
    authorName: row.author_display_name ?? undefined,
    authorAvatar: row.author_avatar_url ?? undefined,
    content: row.content,
    mentionIds: Array.isArray(row.mention_ids) ? row.mention_ids : [],
    mentionText: Array.isArray(row.mention_text) ? row.mention_text : [],
    rejectionReasonId: row.rejection_reason_id ?? undefined,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    deletedAt: row.deleted_at ?? undefined,
  }
}

function formatNotification(row: NotificationWithDetails): Notification {
  return {
    id: row.id,
    recipientId: row.recipient_id,
    triggerType: row.trigger_type as NotificationTriggerType,
    entityType: normalizeCommentEntityType(row.entity_type),
    entityId: row.entity_id,
    orderId: row.order_id,
    commentId: row.comment_id,
    authorId: row.author_id ?? undefined,
    authorEmail: row.author_email ?? undefined,
    authorName: row.author_display_name ?? undefined,
    authorAvatar: row.author_avatar_url ?? undefined,
    orderNo: row.order_no ?? undefined,
    orderTitle: row.order_title ?? undefined,
    isRead: row.is_read,
    readAt: row.read_at ?? undefined,
    createdAt: row.created_at,
  }
}

function formatDate(value: string | null | undefined, intlLocale: string) {
  const date = value ? new Date(value) : new Date()

  if (Number.isNaN(date.getTime())) {
    return ""
  }

  return date.toLocaleDateString(intlLocale, { month: "short", day: "numeric", year: "numeric" })
}

function formatOrder(row: OrderRow, fallbackOrderNo: string, intlLocale: string): Order {
  return {
    id: row.id,
    orderNo: safeText(row.order_no, fallbackOrderNo),
    title: safeText(row.title, "Untitled order"),
    status: normalizeOrderStatus(row.status),
    reviewStatus: normalizeOrderReviewStatus(row.review_status),
    assetStatus: normalizeAssetStatus(row.asset_status),
    createdDate: formatDate(row.created_at, intlLocale),
    updatedDate: formatDate(row.updated_at, intlLocale),
    createdAt: row.created_at ?? undefined,
    updatedAt: row.updated_at ?? undefined,
    assigneeId: row.assignee_id ?? null,
    reviewerId: row.reviewer_id ?? null,
    priority: normalizeOrderPriority(row.priority),
    brand: row.brand ?? null,
    season: row.season ?? null,
    category: row.category ?? null,
    channel: row.channel ?? null,
    dueAt: row.due_at ?? null,
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: row.reviewed_at ?? null,
    metadata: row.metadata ?? undefined,
  }
}

function formatProfileSummaryFromColumns(
  row: OrderRow & Record<string, unknown>,
  prefix: "assignee" | "reviewer",
): ProfileSummary | null {
  const id = typeof row[`${prefix}_id`] === "string" ? row[`${prefix}_id`] : null

  if (!id) {
    return null
  }

  const emailValue = row[`${prefix}_email`]
  const displayNameValue = row[`${prefix}_display_name`]
  const roleValue = row[`${prefix}_role`]
  const avatarValue = row[`${prefix}_avatar_url`]
  const email = typeof emailValue === "string" ? emailValue : ""
  const displayName =
    typeof displayNameValue === "string" && displayNameValue
      ? displayNameValue
      : email || id

  return {
    id,
    email,
    displayName,
    role: normalizeProfileRole(typeof roleValue === "string" ? roleValue : null),
    avatarUrl: typeof avatarValue === "string" ? avatarValue : null,
  }
}

async function resolveProfileSummary(
  supabase: SupabaseServerClient,
  id: string | null | undefined,
): Promise<ProfileSummary | null> {
  if (!id) {
    return null
  }

  const { data, error } = await supabase
    .from("profiles")
    .select("id, email, display_name, role, avatar_url")
    .eq("id", id)
    .maybeSingle()

  if (error || !data?.id) {
    return null
  }

  return {
    id: data.id,
    email: data.email ?? "",
    displayName: data.display_name || data.email || data.id,
    role: normalizeProfileRole(data.role),
    avatarUrl: data.avatar_url ?? null,
  }
}

async function createSignedStorageUrl(supabase: SupabaseServerClient, path: string) {
  if (!path) {
    return ""
  }

  const { data, error } = await supabase.storage.from("image-assets").createSignedUrl(path, 60 * 10)

  if (error || !data?.signedUrl) {
    return ""
  }

  return data.signedUrl
}

async function calculateAssetStatus(
  supabase: SupabaseServerClient,
  orderId: string,
): Promise<Order["assetStatus"]> {
  const { data, error } = await supabase
    .from("image_assets")
    .select("id, is_hero, review_status")
    .eq("order_id", orderId)
    .is("deleted_at", null)

  if (error || !data || data.length === 0) {
    return "missing"
  }

  const hasApprovedHero = data.some((asset) => asset.is_hero && asset.review_status === "approved")
  const hasBlockedAsset = data.some((asset) => ["rejected", "needs_update"].includes(asset.review_status))
  return hasApprovedHero && !hasBlockedAsset ? "ready" : "partial"
}

function formatImageAsset(row: ImageAssetRow, url: string, intlLocale: string): ImageAsset {
  const latestReview = formatAssetReview(row.latest_review)

  return {
    id: row.id,
    url,
    storagePath: row.storage_path || "",
    filename: safeText(row.filename, "Untitled asset"),
    assetRole: normalizeAssetRole(row.asset_role),
    reviewStatus: normalizeAssetReviewStatus(row.review_status),
    isHero: Boolean(row.is_hero),
    tags: normalizeTags(row.tags),
    note: row.note || "",
    uploadDate: formatDate(row.uploaded_at, intlLocale),
    uploadedAt: row.uploaded_at,
    uploadedBy: row.uploaded_by ?? null,
    reviewedBy: row.reviewed_by ?? null,
    reviewedAt: row.reviewed_at ?? null,
    fileSizeBytes: row.file_size_bytes ?? null,
    mimeType: row.mime_type ?? null,
    width: row.width ?? null,
    height: row.height ?? null,
    metadata: row.metadata ?? undefined,
    latestReview,
  }
}

function formatAssetReview(value: JsonValue | null | undefined): AssetReview | null {
  if (!value || Array.isArray(value) || typeof value !== "object") {
    return null
  }

  const row = value as Record<string, JsonValue | undefined>
  const judgment = typeof row.judgment === "string" ? row.judgment : "on_hold"

  if (!["approved", "needs_update", "rejected", "on_hold"].includes(judgment)) {
    return null
  }

  return {
    id: typeof row.id === "string" ? row.id : "",
    assetId: typeof row.asset_id === "string" ? row.asset_id : "",
    orderId: typeof row.order_id === "string" ? row.order_id : "",
    reviewerId: typeof row.reviewer_id === "string" ? row.reviewer_id : null,
    judgment: judgment as AssetReview["judgment"],
    reasonId: typeof row.reason_id === "string" ? row.reason_id : null,
    reasonText: typeof row.reason_text === "string" ? row.reason_text : null,
    commentText: typeof row.comment_text === "string" ? row.comment_text : null,
    assetSnapshot: row.asset_snapshot,
    createdAt: typeof row.created_at === "string" ? row.created_at : "",
  }
}

function formatReviewDraft(row: ReviewDraftRow): ReviewDraft {
  const judgment = row.judgment && ["approved", "needs_update", "rejected", "on_hold"].includes(row.judgment)
    ? (row.judgment as ReviewDraft["judgment"])
    : null

  return {
    id: row.id,
    assetId: row.asset_id,
    orderId: row.order_id,
    reviewerId: row.reviewer_id,
    judgment,
    reasonId: row.reason_id ?? null,
    reasonText: row.reason_text ?? null,
    commentText: row.comment_text ?? null,
    updatedAt: row.updated_at ?? "",
  }
}

function formatSavedView(row: SavedViewRow): SavedView {
  const filters = row.filters && !Array.isArray(row.filters) && typeof row.filters === "object"
    ? (row.filters as Record<string, JsonValue | undefined>)
    : {}

  return {
    id: row.id,
    scope: normalizeSavedViewScope(row.scope),
    orderId: row.order_id ?? null,
    name: row.name,
    filters,
    isDefault: Boolean(row.is_default),
    updatedAt: row.updated_at ?? "",
  }
}

function formatAuditLogEntry(row: AuditLogRow, intlLocale: string): AuditLogEntry {
  const createdAt = row.created_at ?? new Date().toISOString()

  return {
    id: row.id,
    action: normalizeAuditAction(row.action),
    type: normalizeAuditEntryType(row.entry_type),
    targetOrderNo: safeText(row.target_order_no, "Unknown target"),
    column: row.column_name ? normalizeLinkType(row.column_name) : undefined,
    timestamp: formatTimestamp(new Date(createdAt), intlLocale),
    details: row.details || undefined,
    createdAt,
    actorUserId: row.actor_user_id ?? null,
    actorName: row.actor_name ?? null,
    eventName: row.event_name ?? null,
    entityType: row.entity_type ?? null,
    entityId: row.entity_id ?? null,
    before: row.before ?? undefined,
    after: row.after ?? undefined,
    metadata: row.metadata ?? undefined,
  }
}

async function getImageAssetForClient(
  supabase: SupabaseServerClient,
  assetId: string,
  intlLocale: string,
): Promise<ImageAsset | null> {
  const { data, error } = await supabase
    .from("image_assets")
    .select("id, storage_path, filename, asset_role, review_status, is_hero, tags, note, uploaded_at, uploaded_by, reviewed_by, reviewed_at, file_size_bytes, mime_type, width, height, metadata")
    .eq("id", assetId)
    .is("deleted_at", null)
    .single()

  if (error || !data) return null

  return formatImageAsset(
    data as ImageAssetRow,
    await createSignedStorageUrl(supabase, data.storage_path),
    intlLocale,
  )
}

function unwrapRelatedOrder(value: RelatedOrderRow | RelatedOrderRow[] | null): RelatedOrderRow | null {
  if (!value) return null
  return Array.isArray(value) ? value[0] ?? null : value
}

async function getFormattingLocale() {
  const locale = await getRequestLocale()
  return getIntlLocale(locale)
}

// ============ ORDER QUERIES ============

export async function getOrderByOrderNo(orderNo: string): Promise<Order | null> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("order_no", orderNo)
    .single()
  
  if (error || !data) return null

  return formatOrder(data as OrderRow, orderNo, intlLocale)
}

export async function getAllOrders(): Promise<{ id: string; orderNo: string; title: string }[]> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from("orders")
    .select("id, order_no, title")
    .order("order_no", { ascending: true })
  
  if (error || !data) return []
  
  return data.map((order) => ({
    id: order.id,
    orderNo: safeText(order.order_no, order.id),
    title: safeText(order.title, "Untitled order"),
  }))
}

// ============ LINK QUERIES ============

export async function getLinksForOrder(orderId: string): Promise<{
  sameLinks: Link[]
  relationLinks: Link[]
  referenceLinks: Link[]
}> {
  const supabase = await createClient()
  
  const { data: links, error } = await supabase
    .from("order_links")
    .select(`
      id,
      link_type,
      group_name,
      source_order_id,
      target_order_id,
      source,
      confidence,
      note,
      source_order:orders!order_links_source_order_id_fkey (
        id,
        order_no,
        title
      ),
      target_order:orders!order_links_target_order_id_fkey (
        id,
        order_no,
        title
      )
    `)
    .or(`source_order_id.eq.${orderId},target_order_id.eq.${orderId}`)
    .is("deleted_at", null)
  
  if (error || !links) {
    return { sameLinks: [], relationLinks: [], referenceLinks: [] }
  }
  
  const sameLinks: Link[] = []
  const relationLinks: Link[] = []
  const referenceLinks: Link[] = []
  
  for (const link of links) {
    const linkType = normalizeLinkType(link.link_type)
    if (linkType === "references" && link.source_order_id !== orderId) continue

    const sourceOrder = unwrapRelatedOrder(link.source_order as RelatedOrderRow | RelatedOrderRow[] | null)
    const targetOrder = unwrapRelatedOrder(link.target_order as RelatedOrderRow | RelatedOrderRow[] | null)
    const relatedOrder = link.source_order_id === orderId ? targetOrder : sourceOrder
    if (!relatedOrder) continue
    
    const linkData: Link = {
      id: link.id,
      orderNo: safeText(relatedOrder.order_no, relatedOrder.id),
      title: safeText(relatedOrder.title, "Untitled order"),
      group: link.group_name || undefined,
      linkType,
      source: link.source as Link["source"],
      confidence: link.confidence ?? null,
      note: link.note ?? null,
    }

    if (linkType === "same") {
      sameLinks.push(linkData)
    } else if (linkType === "relations") {
      relationLinks.push(linkData)
    } else {
      referenceLinks.push(linkData)
    }
  }
  
  return { sameLinks, relationLinks, referenceLinks }
}

export async function addLink(
  sourceOrderId: string,
  targetOrderNo: string,
  linkType: "same" | "relations" | "references",
  groupName?: string
): Promise<{ success: boolean; error?: string; link?: Link }> {
  const supabase = await createClient()

  const quota = await assertDemoQuotaForOrder(supabase as unknown as DemoGuardClient, sourceOrderId, "link.mutate", 1, {
    target_order_no: targetOrderNo,
    link_type: linkType,
  })
  if (!quota.success) {
    return { success: false, error: quota.error }
  }

  const { data, error } = await supabase.rpc("create_link_with_audit", {
    p_source_order_id: sourceOrderId,
    p_target_order_no: targetOrderNo,
    p_link_type: linkType,
    p_group_name: groupName ?? null,
    p_note: null,
  })

  if (error) {
    if (error.message.includes("Permission denied")) {
      return { success: false, error: "リンクを追加する権限がありません（producer / manager / admin のみ）" }
    }
    if (error.message.includes("Duplicate link")) {
      return { success: false, error: `${targetOrderNo} は既に登録されています` }
    }
    if (error.message.includes("not found")) {
      return { success: false, error: "対象の注文が見つかりません" }
    }
    if (error.message.includes("Self link")) {
      return { success: false, error: "自分自身へのリンクは作成できません" }
    }
    return { success: false, error: error.message }
  }

  revalidatePath("/")
  return {
    success: true,
    link: {
      id: (data as { link_id: string }).link_id,
      orderNo: targetOrderNo,
      title: targetOrderNo,
      group: groupName,
    },
  }
}

export async function removeLink(linkId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()

  const quota = await assertDemoQuotaForLink(supabase as unknown as DemoGuardClient, linkId, "link.mutate")
  if (!quota.success) {
    return { success: false, error: quota.error }
  }

  const { error } = await supabase.rpc("remove_link_with_audit", {
    p_link_id: linkId,
  })

  if (error) {
    if (error.message.includes("Permission denied")) {
      return { success: false, error: "リンクを削除する権限がありません（producer / manager / admin のみ）" }
    }
    return { success: false, error: error.message }
  }

  revalidatePath("/")
  return { success: true }
}

// ============ CANDIDATE QUERIES ============

export async function getCandidatesForOrder(orderId: string): Promise<Candidate[]> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from("candidates")
    .select(`
      id,
      source_order_id,
      target_order_id,
      reason,
      confidence,
      suggested_column,
      status,
      resolved_at,
      source_order:orders!candidates_source_order_id_fkey (
        id,
        order_no,
        title
      ),
      target_order:orders!candidates_target_order_id_fkey (
        id,
        order_no,
        title
      )
    `)
    .or(`source_order_id.eq.${orderId},target_order_id.eq.${orderId}`)
    .eq("status", "pending")
  
  if (error || !data) return []
  
  return data.map((c) => {
    const sourceOrder = unwrapRelatedOrder(c.source_order as RelatedOrderRow | RelatedOrderRow[] | null)
    const targetOrder = unwrapRelatedOrder(c.target_order as RelatedOrderRow | RelatedOrderRow[] | null)
    const relatedOrder = c.source_order_id === orderId ? targetOrder : sourceOrder

    return {
      id: c.id,
      sourceOrderId: c.source_order_id,
      targetOrderId: c.target_order_id,
      orderNo: safeText(relatedOrder?.order_no, relatedOrder?.id ?? ""),
      title: safeText(relatedOrder?.title, "Untitled order"),
      reason: safeText(c.reason, "Suggested by related order activity"),
      confidence: normalizeCandidateConfidence(c.confidence),
      suggestedColumn: normalizeLinkType(c.suggested_column),
      status: normalizeCandidateStatus(c.status),
      resolvedAt: c.resolved_at ?? null,
    }
  })
}

export async function acceptCandidate(
  candidateId: string,
  _sourceOrderId: string
): Promise<{ success: boolean; error?: string; link?: Link }> {
  void _sourceOrderId

  const supabase = await createClient()

  const { data: candidate, error: candError } = await supabase
    .from("candidates")
    .select(`
      id,
      source_order_id,
      suggested_column,
      target_order_id,
      target_order:orders!candidates_target_order_id_fkey (
        id,
        order_no,
        title
      )
    `)
    .eq("id", candidateId)
    .eq("status", "pending")
    .single()
  
  if (candError || !candidate) {
    return { success: false, error: "Candidate not found" }
  }
  
  const targetOrder = unwrapRelatedOrder(candidate.target_order as RelatedOrderRow | RelatedOrderRow[] | null)
  if (!targetOrder) {
    return { success: false, error: "Target order not found" }
  }

  const result = await resolveCandidate(candidateId, "accepted")

  if (!result.success) {
    return { success: false, error: result.error }
  }

  revalidatePath("/")
  
  return {
    success: true,
    link: {
      id: result.data.linkId ?? candidate.id,
      orderNo: safeText(targetOrder.order_no, targetOrder.id),
      title: safeText(targetOrder.title, "Untitled order"),
      linkType: normalizeLinkType(candidate.suggested_column),
      source: "candidate",
    },
  }
}

export async function resolveCandidate(
  candidateId: string,
  status: CandidateDecision,
): Promise<ActionResult<{ status: CandidateDecision; linkId: string | null }>> {
  const supabase = await createClient()
  const normalizedStatus = normalizeCandidateStatus(status)

  if (normalizedStatus === "pending") {
    return { success: false, error: "Invalid candidate status", code: "invalid_status" }
  }

  const quota = await assertDemoQuotaForCandidate(supabase as unknown as DemoGuardClient, candidateId, "candidate.resolve", 1, {
    status: normalizedStatus,
  })
  if (!quota.success) {
    return { success: false, error: quota.error, code: "demo_quota" }
  }

  const { data, error } = await supabase.rpc("resolve_candidate", {
    p_candidate_id: candidateId,
    p_status: normalizedStatus,
  })

  if (error) {
    return { success: false, error: error.message, code: error.code }
  }

  const payload = (data ?? {}) as { status?: string; link_id?: string | null }
  revalidatePath("/")

  return {
    success: true,
    data: {
      status: normalizeCandidateStatus(payload.status) as CandidateDecision,
      linkId: payload.link_id ?? null,
    },
  }
}

export async function removeCandidate(candidateId: string): Promise<{ success: boolean; error?: string }> {
  const result = await resolveCandidate(candidateId, "dismissed")

  if (!result.success) {
    return { success: false, error: result.error }
  }

  return { success: true }
}

// ============ IMAGE ASSETS ============

export async function getImageAssetsForOrder(orderId: string): Promise<ImageAsset[]> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  
  const { data, error } = await supabase
    .from("v_image_assets_with_latest_review")
    .select("*")
    .eq("order_id", orderId)
    .is("deleted_at", null)
    .order("uploaded_at", { ascending: false })
  
  if (error || !data) return []
  
  return Promise.all(
    data.map(async (img) =>
      formatImageAsset(
        img as ImageAssetRow,
        await createSignedStorageUrl(supabase, img.storage_path),
        intlLocale,
      ),
    ),
  )
}

export async function uploadImageAsset(
  orderId: string,
  file: File,
  tags: string[] = [],
  note: string = ""
): Promise<{ success: boolean; error?: string; asset?: ImageAsset }> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const { data: userData } = await supabase.auth.getUser()
  
  const filename = file.name
  const storagePath = `${orderId}/${Date.now()}-${filename}`

  const fileSizeGuard = await assertDemoUploadFileSize(supabase as unknown as DemoGuardClient, orderId, file.size)
  if (!fileSizeGuard.success) {
    return { success: false, error: fileSizeGuard.error }
  }

  const countQuota = await assertDemoQuotaForOrder(supabase as unknown as DemoGuardClient, orderId, "asset.upload", 1, {
    filename,
    size: file.size,
  })
  if (!countQuota.success) {
    return { success: false, error: countQuota.error }
  }

  const bytesQuota = await assertDemoQuotaForOrder(supabase as unknown as DemoGuardClient, orderId, "asset.upload_bytes", file.size, {
    filename,
  })
  if (!bytesQuota.success) {
    return { success: false, error: bytesQuota.error }
  }
  
  // Upload to storage
  const { error: uploadError } = await supabase.storage
    .from("image-assets")
    .upload(storagePath, file)
  
  if (uploadError) {
    return { success: false, error: "Failed to upload image" }
  }
  
  // Create database record
  const { data: asset, error: dbError } = await supabase
    .from("image_assets")
    .insert({
      order_id: orderId,
      storage_path: storagePath,
      filename,
      tags,
      note,
      uploaded_by: userData.user?.id ?? null,
    })
    .select()
    .single()
  
  if (dbError || !asset) {
    // Clean up uploaded file if db insert fails
    await supabase.storage.from("image-assets").remove([storagePath])
    return { success: false, error: "Failed to save image record" }
  }
  
  revalidatePath("/")
  
  return {
    success: true,
    asset: formatImageAsset(
      asset as ImageAssetRow,
      await createSignedStorageUrl(supabase, asset.storage_path),
      intlLocale,
    ),
  }
}

export async function updateImageAssetMeta(
  assetId: string,
  input: {
    assetRole: ImageAsset["assetRole"]
    note: string
    tags: string[]
  },
): Promise<{
  success: boolean
  error?: string
  asset?: ImageAsset
  assetStatus?: Order["assetStatus"]
  auditLogEntry?: AuditLogEntry
}> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return { success: false, error: "Authentication required" }
  }

  const normalizedInput = {
    assetRole: normalizeAssetRole(input.assetRole),
    note: (input.note || "").trim().slice(0, 500),
    tags: normalizeTags(input.tags),
  }

  const { data: currentAsset, error: currentAssetError } = await supabase
    .from("image_assets")
    .select("id, order_id, storage_path, filename, asset_role, review_status, is_hero, tags, note, uploaded_at, uploaded_by, reviewed_by, reviewed_at, file_size_bytes, mime_type, width, height, metadata")
    .eq("id", assetId)
    .is("deleted_at", null)
    .single()

  if (currentAssetError || !currentAsset) {
    return { success: false, error: "Asset not found" }
  }

  const quota = await assertDemoQuotaForAsset(supabase as unknown as DemoGuardClient, assetId, "asset.update_metadata", 1, {
    filename: currentAsset.filename,
  })
  if (!quota.success) {
    return { success: false, error: quota.error }
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, order_no")
    .eq("id", currentAsset.order_id)
    .single()

  if (orderError || !order) {
    return { success: false, error: "Order not found" }
  }

  const previousAsset = currentAsset as ImageAssetRow & { order_id: string }
  if (previousAsset.is_hero) {
    normalizedInput.assetRole = "hero"
  }

  const previousTags = normalizeTags(previousAsset.tags)
  const previousRole = normalizeAssetRole(previousAsset.asset_role)
  const previousNote = previousAsset.note || ""
  const changedFields = [
    previousRole !== normalizedInput.assetRole ? "asset_role" : null,
    previousNote !== normalizedInput.note ? "note" : null,
    previousTags.join("\u0000") !== normalizedInput.tags.join("\u0000") ? "tags" : null,
  ].filter((field): field is string => Boolean(field))

  const { data: updatedAsset, error: updateError } = await supabase
    .from("image_assets")
    .update({
      asset_role: normalizedInput.assetRole,
      note: normalizedInput.note,
      tags: normalizedInput.tags,
    })
    .eq("id", assetId)
    .select("id, storage_path, filename, asset_role, review_status, is_hero, tags, note, uploaded_at, uploaded_by, reviewed_by, reviewed_at, file_size_bytes, mime_type, width, height, metadata")
    .single()

  if (updateError || !updatedAsset) {
    return { success: false, error: updateError?.message || "Failed to update asset metadata" }
  }

  const rollbackAssetMeta = async () => {
    await supabase
      .from("image_assets")
      .update({
        asset_role: previousRole,
        note: previousNote,
        tags: previousTags,
      })
      .eq("id", assetId)
  }

  const assetStatus = await calculateAssetStatus(supabase, previousAsset.order_id)
  const { error: statusError } = await supabase
    .from("orders")
    .update({ asset_status: assetStatus })
    .eq("id", previousAsset.order_id)

  if (statusError) {
    await rollbackAssetMeta()
    return { success: false, error: statusError.message }
  }

  const details = changedFields.length
    ? `Updated asset metadata: ${changedFields.join(", ")}`
    : "Saved asset metadata"
  const { data: auditLog, error: auditError } = await supabase
    .from("audit_logs")
    .insert({
      order_id: previousAsset.order_id,
      action: "updated",
      entry_type: "asset",
      target_order_no: order.order_no,
      details,
      actor_user_id: user.id,
      event_name: "asset.updated",
      entity_type: "image_asset",
      entity_id: assetId,
      metadata: {
        filename: updatedAsset.filename,
        changed_fields: changedFields,
        asset_role: normalizedInput.assetRole,
        tags: normalizedInput.tags,
      },
      before: {
        asset_role: previousRole,
        note: previousNote,
        tags: previousTags,
      },
      after: {
        asset_role: normalizedInput.assetRole,
        note: normalizedInput.note,
        tags: normalizedInput.tags,
      },
    })
    .select("id")
    .single()

  if (auditError || !auditLog) {
    await rollbackAssetMeta()
    return { success: false, error: auditError?.message || "Failed to write audit log" }
  }

  revalidatePath("/")

  return {
    success: true,
    asset: formatImageAsset(
      updatedAsset as ImageAssetRow,
      await createSignedStorageUrl(supabase, updatedAsset.storage_path),
      intlLocale,
    ),
    assetStatus,
    auditLogEntry: {
      id: auditLog.id,
      action: "updated",
      type: "asset",
      targetOrderNo: order.order_no,
      timestamp: "Just now",
      details,
    },
  }
}

export async function setHeroImage(assetId: string): Promise<AssetWorkflowActionResult> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return { success: false, error: "Authentication required" }
  }

  const quota = await assertDemoQuotaForAsset(supabase as unknown as DemoGuardClient, assetId, "asset.set_hero")
  if (!quota.success) {
    return { success: false, error: quota.error }
  }

  const { data: rpcData, error: rpcError } = await supabase.rpc("set_hero_image", {
    p_asset_id: assetId,
  }).single()

  if (rpcError || !rpcData) {
    return { success: false, error: rpcError?.message || "Failed to set hero image" }
  }

  const workflow = rpcData as AssetWorkflowRpcRow
  const asset = await getImageAssetForClient(supabase, workflow.asset_id, intlLocale)

  if (!asset) {
    return { success: false, error: "Hero image was updated, but the refreshed asset could not be loaded" }
  }

  revalidatePath("/")

  return {
    success: true,
    asset,
    assetStatus: normalizeAssetStatus(workflow.asset_status),
    auditLogEntry: {
      id: workflow.audit_log_id,
      action: "updated",
      type: "asset",
      targetOrderNo: workflow.order_no,
      timestamp: "Just now",
      details: workflow.audit_details,
    },
  }
}

export async function reviewImageAsset(
  assetId: string,
  reviewStatus: ReviewDecision,
): Promise<AssetWorkflowActionResult> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return { success: false, error: "Authentication required" }
  }

  const normalizedReviewStatus = normalizeAssetReviewStatus(reviewStatus)
  if (normalizedReviewStatus === "pending") {
    return { success: false, error: "Invalid review status" }
  }

  const quota = await assertDemoQuotaForAsset(supabase as unknown as DemoGuardClient, assetId, "asset.review", 1, {
    status: normalizedReviewStatus,
  })
  if (!quota.success) {
    return { success: false, error: quota.error }
  }

  const { data: rpcData, error: rpcError } = await supabase.rpc("review_image_asset", {
    p_asset_id: assetId,
    p_status: normalizedReviewStatus,
  }).single()

  if (rpcError || !rpcData) {
    return { success: false, error: rpcError?.message || "Failed to review image asset" }
  }

  const workflow = rpcData as AssetWorkflowRpcRow
  const asset = await getImageAssetForClient(supabase, workflow.asset_id, intlLocale)

  if (!asset) {
    return { success: false, error: "Asset review was saved, but the refreshed asset could not be loaded" }
  }

  revalidatePath("/")

  return {
    success: true,
    asset,
    assetStatus: normalizeAssetStatus(workflow.asset_status),
    auditLogEntry: {
      id: workflow.audit_log_id,
      action: "updated",
      type: "asset",
      targetOrderNo: workflow.order_no,
      timestamp: "Just now",
      details: workflow.audit_details,
    },
  }
}

// ============ AUDIT LOG ============

export async function getAuditLogForOrder(orderId: string): Promise<AuditLogEntry[]> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  
  const { data, error } = await supabase
    .from("v_audit_logs_enriched")
    .select("*")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(50)
  
  if (error || !data) return []
  
  return data.map((entry) => formatAuditLogEntry(entry as AuditLogRow, intlLocale))
}

export async function addAuditLogEntry(
  orderId: string,
  action: "added" | "removed" | "updated",
  entryType: AuditLogEntry["type"],
  targetOrderNo: string,
  columnName?: "same" | "relations" | "references",
  details?: string
): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from("audit_logs")
    .insert({
      order_id: orderId,
      action,
      entry_type: entryType,
      target_order_no: targetOrderNo,
      column_name: columnName || null,
      details: details || null,
    })
  
  if (error) {
    return { success: false, error: "Failed to add audit log entry" }
  }
  
  revalidatePath("/")
  return { success: true }
}

// Helper function to format timestamps
function formatTimestamp(date: Date, intlLocale: string): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)
  const rtf = new Intl.RelativeTimeFormat(intlLocale, { numeric: "auto" })
  
  if (diffMins < 1) return rtf.format(0, "second")
  if (diffMins < 60) return rtf.format(-diffMins, "minute")
  if (diffHours < 24) return rtf.format(-diffHours, "hour")
  if (diffDays < 7) return rtf.format(-diffDays, "day")
  
  return date.toLocaleDateString(intlLocale, { month: "short", day: "numeric", year: "numeric" })
}

function summarizeAssets(assets: ImageAsset[], assetStatus: Order["assetStatus"]): AssetStudioData["stats"] {
  return {
    total: assets.length,
    heroCount: assets.filter((asset) => asset.isHero).length,
    pending: assets.filter((asset) => asset.reviewStatus === "pending").length,
    approved: assets.filter((asset) => asset.reviewStatus === "approved").length,
    needsUpdate: assets.filter((asset) => asset.reviewStatus === "needs_update").length,
    rejected: assets.filter((asset) => asset.reviewStatus === "rejected").length,
    assetStatus,
  }
}

function formatOrderListRow(row: OrderRow & Record<string, unknown>, intlLocale: string): OrderListRow {
  const order = formatOrder(row, safeText(row.order_no, row.id), intlLocale)

  return {
    ...order,
    totalAssets: Number(row.total_assets ?? 0),
    pendingAssets: Number(row.pending_assets ?? 0),
    approvedAssets: Number(row.approved_assets ?? 0),
    needsUpdateAssets: Number(row.needs_update_assets ?? 0),
    rejectedAssets: Number(row.rejected_assets ?? 0),
    hasHeroImage: Boolean(row.has_hero_image),
    totalLinks: Number(row.total_links ?? 0),
    pendingCandidates: Number(row.pending_candidates ?? 0),
    latestActivityAt: typeof row.latest_activity_at === "string" ? row.latest_activity_at : null,
    assignee: formatProfileSummaryFromColumns(row, "assignee"),
    reviewer: formatProfileSummaryFromColumns(row, "reviewer"),
  }
}

function formatRejectionReason(row: Record<string, unknown>): RejectionReason {
  const severity = typeof row.severity === "string" && ["minor", "major", "blocker"].includes(row.severity)
    ? row.severity
    : "major"

  return {
    id: String(row.id ?? ""),
    code: String(row.code ?? ""),
    labelJa: String(row.label_ja ?? row.code ?? ""),
    labelEn: String(row.label_en ?? row.code ?? ""),
    descriptionJa: typeof row.description_ja === "string" ? row.description_ja : null,
    descriptionEn: typeof row.description_en === "string" ? row.description_en : null,
    severity: severity as RejectionReason["severity"],
    displayOrder: Number(row.display_order ?? 0),
    tenantId: typeof row.tenant_id === "string" ? row.tenant_id : null,
    isSystem: row.is_system !== false,
  }
}

function escapeIlike(value: string) {
  return value.replaceAll("\\", "\\\\").replaceAll("%", "\\%").replaceAll("_", "\\_").replaceAll(",", " ")
}

async function toReadResult<T>(loader: () => Promise<T | null>, notFoundMessage: string): Promise<ReadActionResult<T>> {
  try {
    const data = await loader()
    return data ? { data, error: null } : { data: null, error: notFoundMessage, code: "not_found" }
  } catch (error) {
    return {
      data: null,
      error: error instanceof Error ? error.message : "Failed to load data",
      code: "read_error",
    }
  }
}

async function getSavedViewsForScope(
  supabase: SupabaseServerClient,
  scope: SavedViewScope,
  orderId?: string | null,
): Promise<SavedView[]> {
  let query = supabase
    .from("saved_views")
    .select("id, scope, order_id, name, filters, is_default, updated_at")
    .eq("scope", scope)
    .order("updated_at", { ascending: false })
    .limit(20)

  query = orderId ? query.eq("order_id", orderId) : query.is("order_id", null)

  const { data, error } = await query
  if (error || !data) return []

  return data.map((row) => formatSavedView(row as SavedViewRow))
}

function csvCell(value: unknown): string {
  if (value === null || value === undefined) return ""
  const text = typeof value === "string" ? value : JSON.stringify(value)
  return `"${text.replaceAll('"', '""')}"`
}

function toCsv(rows: unknown[][]): string {
  return rows.map((row) => row.map(csvCell).join(",")).join("\n")
}

// ============ V2 READ MODELS ============

const ORDER_LIST_SORT_COLUMNS: Record<string, string> = {
  order_no: "order_no",
  title: "title",
  review_status: "review_status",
  total_assets: "total_assets",
  updated_at: "updated_at",
}

export async function getOrderListData(input: {
  query?: string
  status?: string
  reviewStatus?: Order["reviewStatus"] | "all"
  assetStatus?: Order["assetStatus"] | "all"
  sort?: string
  page?: number
  pageSize?: number
} = {}): Promise<OrderListData> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const page = Math.max(1, input.page ?? 1)
  const pageSize = Math.min(100, Math.max(5, input.pageSize ?? 20))
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  const [sortKey, sortDir] = (input.sort ?? "").split(".")
  const sortColumn = sortKey ? ORDER_LIST_SORT_COLUMNS[sortKey] : undefined

  let query = supabase.from("v_orders_with_summary").select("*", { count: "exact" })
  query = sortColumn
    ? query.order(sortColumn, { ascending: sortDir === "asc", nullsFirst: false })
    : query.order("latest_activity_at", { ascending: false, nullsFirst: false })
  query = query.range(from, to)

  const keyword = input.query?.trim()
  if (keyword) {
    const escaped = escapeIlike(keyword)
    query = query.or(
      `order_no.ilike.%${escaped}%,title.ilike.%${escaped}%,brand.ilike.%${escaped}%,season.ilike.%${escaped}%,category.ilike.%${escaped}%`,
    )
  }

  if (input.status && input.status !== "all") {
    query = query.eq("status", input.status)
  }

  if (input.reviewStatus && input.reviewStatus !== "all") {
    query = query.eq("review_status", input.reviewStatus)
  }

  if (input.assetStatus && input.assetStatus !== "all") {
    query = query.eq("asset_status", input.assetStatus)
  }

  const [{ data, error, count }, { data: kpiRows }, savedViews] = await Promise.all([
    query,
    supabase
      .from("v_orders_with_summary")
      .select("review_status, asset_status, pending_candidates, needs_update_assets, rejected_assets, has_hero_image, due_at, reviewed_at, updated_at")
      .limit(1000),
    getSavedViewsForScope(supabase, "order_list"),
  ])

  const rows = error || !data ? [] : data.map((row) => formatOrderListRow(row as OrderRow & Record<string, unknown>, intlLocale))

  // Payment outstanding for the visible page only (derived view, DP-02).
  if (rows.length > 0) {
    const { data: paymentRows } = await supabase
      .from("v_order_payment_summary")
      .select("order_id, outstanding")
      .in("order_id", rows.map((row) => row.id))
    const outstandingByOrder = new Map(
      (paymentRows ?? []).map((row) => [row.order_id as string, Number(row.outstanding ?? 0)]),
    )
    for (const row of rows) {
      row.outstanding = outstandingByOrder.get(row.id) ?? null
    }
  }

  const kpiData = (kpiRows ?? []) as Array<Record<string, unknown>>
  const currentMonth = new Date()
  const monthStart = new Date(currentMonth.getFullYear(), currentMonth.getMonth(), 1)

  return {
    orders: rows,
    total: count ?? rows.length,
    page,
    pageSize,
    savedViews,
    kpis: {
      pendingReview: kpiData.filter((row) =>
        row.review_status === "new" ||
        row.review_status === "blocked" ||
        Number(row.pending_candidates ?? 0) > 0,
      ).length,
      inReview: kpiData.filter((row) => row.review_status === "in_review").length,
      blocked: kpiData.filter((row) =>
        row.review_status === "blocked" ||
        Number(row.needs_update_assets ?? 0) > 0,
      ).length,
      withAlerts: kpiData.filter((row) => {
        const dueAt = typeof row.due_at === "string" ? new Date(row.due_at) : null
        return !Boolean(row.has_hero_image) ||
          Boolean(dueAt && dueAt < new Date()) ||
          Number(row.rejected_assets ?? 0) > 0
      }).length,
      completedThisMonth: kpiData.filter((row) => {
        const value = typeof row.reviewed_at === "string" ? row.reviewed_at : typeof row.updated_at === "string" ? row.updated_at : null
        const date = value ? new Date(value) : null
        return row.review_status === "reviewed" && date && date >= monthStart
      }).length,
      total: kpiData.length,
    },
  }
}

export async function getOrderListDataResult(input: Parameters<typeof getOrderListData>[0] = {}) {
  return toReadResult(() => getOrderListData(input), "Order list could not be loaded")
}

export async function getWorkbenchData(orderNo: string): Promise<WorkbenchData | null> {
  const order = await getOrderByOrderNo(orderNo)

  if (!order) {
    return null
  }

  const supabase = await createClient()

  const [links, candidates, imageAssets, auditLog, assignee] = await Promise.all([
    getLinksForOrder(order.id),
    getCandidatesForOrder(order.id),
    getImageAssetsForOrder(order.id),
    getAuditLogForOrder(order.id),
    resolveProfileSummary(supabase, order.assigneeId),
  ])

  const relationSummary: WorkbenchData["relationSummary"] = {
    same: links.sameLinks.length,
    relations: links.relationLinks.length,
    references: links.referenceLinks.length,
    candidates: candidates.length,
    total: links.sameLinks.length + links.relationLinks.length + links.referenceLinks.length,
  }
  const assetSummary = summarizeAssets(imageAssets, order.assetStatus)
  const done = assetSummary.approved + assetSummary.needsUpdate + assetSummary.rejected

  return {
    currentOrder: order,
    assignee,
    assetSummary,
    reviewSummary: {
      pending: assetSummary.pending,
      done,
      blocked: assetSummary.needsUpdate + assetSummary.rejected,
      total: assetSummary.total,
    },
    relationSummary,
    recentActivity: auditLog.slice(0, 8),
    previewAssets: imageAssets.slice(0, 6),
  }
}

export async function getAssetStudioData(orderNo: string): Promise<AssetStudioData | null> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const order = await getOrderByOrderNo(orderNo)

  if (!order) {
    return null
  }

  const assets = await getImageAssetsForOrder(order.id)
  const assetIds = assets.map((asset) => asset.id)
  const historyQuery = assetIds.length
    ? supabase
        .from("v_audit_logs_enriched")
        .select("*")
        .eq("order_id", order.id)
        .eq("entity_type", "image_asset")
        .in("entity_id", assetIds)
        .order("created_at", { ascending: false })
        .limit(200)
    : null

  const [{ data: historyRows }, savedViews] = await Promise.all([
    historyQuery ?? Promise.resolve({ data: [] }),
    getSavedViewsForScope(supabase, "asset_studio", order.id),
  ])

  return {
    order,
    assets,
    stats: summarizeAssets(assets, order.assetStatus),
    assetAuditLogs: (historyRows ?? []).map((row) => formatAuditLogEntry(row as AuditLogRow, intlLocale)),
    savedViews,
  }
}

export async function getReviewQueueData(orderNo: string, input: {
  query?: string
  status?: AssetReviewStatus | "all"
  assetRole?: AssetRole | "all"
  page?: number
  pageSize?: number
} = {}): Promise<ReviewQueueData | null> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const order = await getOrderByOrderNo(orderNo)

  if (!order) {
    return null
  }

  const page = Math.max(1, input.page ?? 1)
  const pageSize = Math.min(100, Math.max(5, input.pageSize ?? 20))
  const status = input.status ?? "all"
  const assetRole = input.assetRole ?? "all"
  const keyword = input.query?.trim() ?? ""
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1

  let assetQuery = supabase
    .from("v_image_assets_with_latest_review")
    .select("*", { count: "exact" })
    .eq("order_id", order.id)
    .is("deleted_at", null)
    .order("uploaded_at", { ascending: false })
    .range(from, to)

  if (status !== "all") {
    assetQuery = assetQuery.eq("review_status", status)
  }

  if (assetRole !== "all") {
    assetQuery = assetQuery.eq("asset_role", assetRole)
  }

  if (keyword) {
    const escaped = escapeIlike(keyword)
    assetQuery = assetQuery.or(`filename.ilike.%${escaped}%,note.ilike.%${escaped}%,storage_path.ilike.%${escaped}%`)
  }

  const [{ data: reasonRows }, { data: assetRows, error: assetError, count }, { data: statRows }] = await Promise.all([
    supabase
      .from("rejection_reasons")
      .select("*")
      .eq("is_active", true)
      .order("display_order", { ascending: true }),
    assetQuery,
    supabase
      .from("v_image_assets_with_latest_review")
      .select("review_status, asset_role")
      .eq("order_id", order.id)
      .is("deleted_at", null)
      .limit(5000),
  ])

  if (assetError) {
    throw new Error(assetError.message)
  }

  const assets = await Promise.all(
    (assetRows ?? []).map(async (img) =>
      formatImageAsset(
        img as ImageAssetRow,
        await createSignedStorageUrl(supabase, img.storage_path),
        intlLocale,
      ),
    ),
  )
  const {
    data: { user },
  } = await supabase.auth.getUser()
  const pageAssetIds = (assetRows ?? []).map((row) => String(row.id)).filter(Boolean)
  const { data: draftRows } = user && pageAssetIds.length
    ? await supabase
        .from("review_drafts")
        .select("id, asset_id, order_id, reviewer_id, judgment, reason_id, reason_text, comment_text, updated_at")
        .eq("reviewer_id", user.id)
        .in("asset_id", pageAssetIds)
    : { data: [] }

  const doneStatuses = new Set<ImageAsset["reviewStatus"]>(["approved", "needs_update", "rejected"])
  const roleMap = new Map<ImageAsset["assetRole"], { assetRole: ImageAsset["assetRole"]; total: number; done: number }>()
  const statsSource = (statRows ?? []) as Array<{ review_status?: string | null; asset_role?: string | null }>

  for (const row of statsSource) {
    const rowRole = normalizeAssetRole(row.asset_role)
    const rowStatus = normalizeAssetReviewStatus(row.review_status)
    const current = roleMap.get(rowRole) ?? { assetRole: rowRole, total: 0, done: 0 }
    current.total += 1
    if (doneStatuses.has(rowStatus)) {
      current.done += 1
    }
    roleMap.set(rowRole, current)
  }

  return {
    order,
    assets,
    total: count ?? assets.length,
    page,
    pageSize,
    filters: {
      query: keyword,
      status,
      assetRole,
    },
    stats: {
      pending: statsSource.filter((row) => normalizeAssetReviewStatus(row.review_status) === "pending").length,
      needsUpdate: statsSource.filter((row) => normalizeAssetReviewStatus(row.review_status) === "needs_update").length,
      approved: statsSource.filter((row) => normalizeAssetReviewStatus(row.review_status) === "approved").length,
      rejected: statsSource.filter((row) => normalizeAssetReviewStatus(row.review_status) === "rejected").length,
      total: statsSource.length,
    },
    rejectionReasons: (reasonRows ?? []).map((row) => formatRejectionReason(row as Record<string, unknown>)),
    reviewDrafts: (draftRows ?? []).map((row) => formatReviewDraft(row as ReviewDraftRow)),
    progress: {
      total: statsSource.length,
      done: statsSource.filter((row) => doneStatuses.has(normalizeAssetReviewStatus(row.review_status))).length,
      byRole: Array.from(roleMap.values()),
    },
  }
}

export async function getReviewQueueDataResult(orderNo: string, input: Parameters<typeof getReviewQueueData>[1] = {}) {
  return toReadResult(() => getReviewQueueData(orderNo, input), "Review queue could not be loaded")
}

export async function getRelationMapData(orderNo: string): Promise<RelationMapData | null> {
  const supabase = await createClient()
  const order = await getOrderByOrderNo(orderNo)

  if (!order) {
    return null
  }

  const { data, error } = await supabase.rpc("get_relation_graph", {
    p_order_id: order.id,
  })

  if (error || !data || Array.isArray(data) || typeof data !== "object") {
    return {
      center: order,
      nodes: [{ id: order.id, orderNo: order.orderNo, title: order.title, relationType: "center", status: order.status }],
      links: [],
      candidates: [],
    }
  }

  const payload = data as Record<string, JsonValue | undefined>
  const rawNodes = Array.isArray(payload.nodes) ? payload.nodes : []
  const rawLinks = Array.isArray(payload.links) ? payload.links : []
  const rawCandidates = Array.isArray(payload.candidates) ? payload.candidates : []
  const nodes: RelationNode[] = rawNodes
    .filter((node): node is Record<string, JsonValue | undefined> => Boolean(node) && !Array.isArray(node) && typeof node === "object")
    .map((node) => ({
      id: String(node.id ?? ""),
      orderNo: String(node.order_no ?? ""),
      title: String(node.title ?? "Untitled order"),
      relationType: node.id === order.id ? "center" : undefined,
      status: typeof node.status === "string" ? node.status : null,
    }))
  const links: RelationEdge[] = rawLinks
    .filter((link): link is Record<string, JsonValue | undefined> => Boolean(link) && !Array.isArray(link) && typeof link === "object")
    .map((link) => ({
      id: String(link.id ?? ""),
      sourceId: String(link.source_order_id ?? ""),
      targetId: String(link.target_order_id ?? ""),
      linkType: normalizeLinkType(typeof link.link_type === "string" ? link.link_type : null),
      confidence: typeof link.confidence === "number" ? link.confidence : null,
    }))
  const candidateNodes = new Map(nodes.map((node) => [node.id, node]))
  const candidates: Candidate[] = rawCandidates
    .filter((candidate): candidate is Record<string, JsonValue | undefined> => Boolean(candidate) && !Array.isArray(candidate) && typeof candidate === "object")
    .map((candidate) => {
      const targetId = String(candidate.target_order_id ?? "")
      const sourceId = String(candidate.source_order_id ?? "")
      const relatedId = sourceId === order.id ? targetId : sourceId
      const relatedNode = candidateNodes.get(relatedId)

      return {
        id: String(candidate.id ?? ""),
        sourceOrderId: sourceId,
        targetOrderId: targetId,
        orderNo: relatedNode?.orderNo ?? relatedId,
        title: relatedNode?.title ?? "Untitled order",
        reason: String(candidate.reason ?? "Suggested by related activity"),
        confidence: normalizeCandidateConfidence(typeof candidate.confidence === "string" ? candidate.confidence : null),
        suggestedColumn: normalizeLinkType(typeof candidate.suggested_column === "string" ? candidate.suggested_column : null),
        status: normalizeCandidateStatus(typeof candidate.status === "string" ? candidate.status : null),
      }
    })

  return {
    center: order,
    nodes,
    links,
    candidates,
  }
}

export async function getActivityLogData(orderNo: string, input: {
  query?: string
  entryType?: AuditLogEntry["type"] | "all"
  eventName?: string
  actorName?: string
  dateFrom?: string
  dateTo?: string
  page?: number
  pageSize?: number
} = {}): Promise<ActivityLogData | null> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const order = await getOrderByOrderNo(orderNo)

  if (!order) {
    return null
  }

  const page = Math.max(1, input.page ?? 1)
  const pageSize = Math.min(100, Math.max(10, input.pageSize ?? 30))
  const from = (page - 1) * pageSize
  const to = from + pageSize - 1
  const entryType = auditEntryTypes.includes(input.entryType as AuditLogEntry["type"])
    ? (input.entryType as AuditLogEntry["type"])
    : "all"
  const eventName = input.eventName && input.eventName !== "all" ? input.eventName.trim() : ""
  const actorName = input.actorName?.trim() ?? ""
  const dateFrom = input.dateFrom?.trim() ?? ""
  const dateTo = input.dateTo?.trim() ?? ""

  let query = supabase
    .from("v_audit_logs_enriched")
    .select("*", { count: "exact" })
    .eq("order_id", order.id)
    .order("created_at", { ascending: false })
    .range(from, to)

  let statQuery = supabase
    .from("v_audit_logs_enriched")
    .select("entry_type, event_name, actor_name, created_at")
    .eq("order_id", order.id)
    .limit(5000)

  if (entryType !== "all") {
    query = query.eq("entry_type", entryType)
    statQuery = statQuery.eq("entry_type", entryType)
  }

  if (eventName) {
    query = query.eq("event_name", eventName)
    statQuery = statQuery.eq("event_name", eventName)
  }

  if (actorName) {
    const escaped = escapeIlike(actorName)
    query = query.ilike("actor_name", `%${escaped}%`)
    statQuery = statQuery.ilike("actor_name", `%${escaped}%`)
  }

  if (dateFrom) {
    const start = `${dateFrom}T00:00:00.000+09:00`
    query = query.gte("created_at", start)
    statQuery = statQuery.gte("created_at", start)
  }

  if (dateTo) {
    const end = `${dateTo}T23:59:59.999+09:00`
    query = query.lte("created_at", end)
    statQuery = statQuery.lte("created_at", end)
  }

  const keyword = input.query?.trim()
  if (keyword) {
    const escaped = escapeIlike(keyword)
    const pattern = `target_order_no.ilike.%${escaped}%,details.ilike.%${escaped}%,event_name.ilike.%${escaped}%,actor_name.ilike.%${escaped}%`
    query = query.or(pattern)
    statQuery = statQuery.or(pattern)
  }

  const [{ data, error, count }, { data: statRows }, savedViews] = await Promise.all([
    query,
    statQuery,
    getSavedViewsForScope(supabase, "activity_log", order.id),
  ])

  if (error) {
    throw new Error(error.message)
  }

  const entries = data ? data.map((row) => formatAuditLogEntry(row as AuditLogRow, intlLocale)) : []
  const statsSource = (statRows ?? []) as Array<{ entry_type?: string | null; event_name?: string | null }>

  return {
    order,
    entries,
    total: count ?? entries.length,
    page,
    pageSize,
    filters: {
      query: keyword ?? "",
      entryType,
      eventName,
      actorName,
      dateFrom,
      dateTo,
    },
    stats: {
      totalEvents: count ?? statsSource.length,
      assetEvents: statsSource.filter((row) => row.entry_type === "asset").length,
      reviewEvents: statsSource.filter((row) => row.event_name?.includes("review") || row.entry_type === "review").length,
      linkEvents: statsSource.filter((row) => row.entry_type === "link").length,
      candidateEvents: statsSource.filter((row) => row.entry_type === "candidate").length,
      tagEvents: statsSource.filter((row) => row.entry_type === "tag").length,
      commentEvents: statsSource.filter((row) => row.entry_type === "comment").length,
      orderEvents: statsSource.filter((row) => row.entry_type === "order").length,
      paymentEvents: statsSource.filter((row) => row.entry_type === "payment").length,
      allocationEvents: statsSource.filter((row) => row.entry_type === "allocation").length,
    },
    savedViews,
  }
}

export async function getActivityLogDataResult(orderNo: string, input: Parameters<typeof getActivityLogData>[1] = {}) {
  return toReadResult(() => getActivityLogData(orderNo, input), "Activity log could not be loaded")
}

// ============ V2 WRITE MODELS ============

export async function saveSavedView(input: {
  scope: SavedViewScope
  name: string
  filters: Record<string, JsonValue | undefined>
  orderNo?: string | null
}): Promise<ActionResult<{ savedView: SavedView }>> {
  const supabase = await createClient()
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return { success: false, error: "Authentication required", code: "auth_required" }
  }

  const scope = normalizeSavedViewScope(input.scope)
  const name = input.name.trim().slice(0, 80)
  if (!name) {
    return { success: false, error: "View name is required", code: "invalid_input" }
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("tenant_id")
    .eq("id", user.id)
    .single()

  const tenantId = typeof profile?.tenant_id === "string" ? profile.tenant_id : null
  if (!tenantId) {
    return { success: false, error: "Tenant not found", code: "tenant_not_found" }
  }

  let orderId: string | null = null
  if (input.orderNo) {
    const { data: order, error: orderError } = await supabase
      .from("orders")
      .select("id")
      .eq("order_no", input.orderNo)
      .single()

    if (orderError || !order) {
      return { success: false, error: "Order not found", code: "order_not_found" }
    }
    orderId = order.id
  }

  const filters = JSON.parse(JSON.stringify(input.filters ?? {})) as Record<string, JsonValue | undefined>
  let existingQuery = supabase
    .from("saved_views")
    .select("id")
    .eq("user_id", user.id)
    .eq("scope", scope)
    .eq("name", name)
    .limit(1)

  existingQuery = orderId ? existingQuery.eq("order_id", orderId) : existingQuery.is("order_id", null)
  const { data: existingRows } = await existingQuery
  const existingId = existingRows?.[0]?.id
  const payload = {
    tenant_id: tenantId,
    user_id: user.id,
    scope,
    order_id: orderId,
    name,
    filters,
    is_default: false,
  }

  const query = existingId
    ? supabase
        .from("saved_views")
        .update(payload)
        .eq("id", existingId)
        .select("id, scope, order_id, name, filters, is_default, updated_at")
        .single()
    : supabase
        .from("saved_views")
        .insert(payload)
        .select("id, scope, order_id, name, filters, is_default, updated_at")
        .single()

  const { data, error } = await query
  if (error || !data) {
    return { success: false, error: error?.message ?? "Failed to save view", code: error?.code }
  }

  revalidatePath("/")
  return { success: true, data: { savedView: formatSavedView(data as SavedViewRow) } }
}

export async function deleteSavedView(savedViewId: string): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient()
  const { error } = await supabase
    .from("saved_views")
    .delete()
    .eq("id", savedViewId)

  if (error) {
    return { success: false, error: error.message, code: error.code }
  }

  revalidatePath("/")
  return { success: true, data: { id: savedViewId } }
}

export async function batchUpdateImageAssets(input: {
  assetIds: string[]
  assetRole?: AssetRole | null
  addTags?: string[]
  removeTags?: string[]
  sendToReview?: boolean
}): Promise<ActionResult<{
  assets: ImageAsset[]
  assetStatus: Order["assetStatus"]
  updatedCount: number
}>> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const assetIds = Array.from(new Set(input.assetIds.filter(Boolean)))

  if (assetIds.length === 0) {
    return { success: false, error: "No assets selected", code: "invalid_input" }
  }

  const quota = await assertDemoQuotaForAsset(
    supabase as unknown as DemoGuardClient,
    assetIds[0],
    "asset.update_metadata",
    assetIds.length,
    {
      batch_size: assetIds.length,
      asset_role: input.assetRole ?? null,
      send_to_review: Boolean(input.sendToReview),
    },
  )
  if (!quota.success) {
    return { success: false, error: quota.error, code: "demo_quota" }
  }

  const { data: rpcData, error: rpcError } = await supabase.rpc("batch_update_image_assets", {
    p_asset_ids: assetIds,
    p_asset_role: input.assetRole ?? null,
    p_add_tags: normalizeTags(input.addTags),
    p_remove_tags: normalizeTags(input.removeTags),
    p_review_status: input.sendToReview ? "pending" : null,
  })

  if (rpcError || !rpcData || Array.isArray(rpcData) || typeof rpcData !== "object") {
    return { success: false, error: rpcError?.message ?? "Failed to update assets", code: rpcError?.code }
  }

  const payload = rpcData as Record<string, JsonValue | undefined>
  const updatedIds = Array.isArray(payload.asset_ids) ? payload.asset_ids.map(String) : assetIds
  const assets = (await Promise.all(updatedIds.map((id) => getImageAssetForClient(supabase, id, intlLocale))))
    .filter((asset): asset is ImageAsset => Boolean(asset))

  revalidatePath("/")
  return {
    success: true,
    data: {
      assets,
      assetStatus: normalizeAssetStatus(typeof payload.asset_status === "string" ? payload.asset_status : null),
      updatedCount: typeof payload.updated_count === "number" ? payload.updated_count : assets.length,
    },
  }
}

export async function saveReviewDraft(input: {
  assetId: string
  judgment?: AssetReviewJudgment | null
  reasonId?: string | null
  reasonText?: string | null
  commentText?: string | null
}): Promise<ActionResult<{ draftId: string }>> {
  const supabase = await createClient()
  const quota = await assertDemoQuotaForAsset(supabase as unknown as DemoGuardClient, input.assetId, "asset.update_metadata", 1, {
    draft: true,
    judgment: input.judgment ?? null,
  })
  if (!quota.success) {
    return { success: false, error: quota.error, code: "demo_quota" }
  }

  const { data, error } = await supabase.rpc("save_review_draft", {
    p_asset_id: input.assetId,
    p_judgment: input.judgment ?? null,
    p_reason_id: input.reasonId ?? null,
    p_reason_text: input.reasonText ?? null,
    p_comment_text: input.commentText ?? null,
  })

  if (error || !data) {
    return { success: false, error: error?.message ?? "Failed to save review draft", code: error?.code }
  }

  revalidatePath("/")
  return { success: true, data: { draftId: String(data) } }
}

export async function createRejectionReasonTemplate(input: {
  labelJa: string
  labelEn?: string
  descriptionJa?: string
  severity?: RejectionReason["severity"]
}): Promise<ActionResult<{ reason: RejectionReason }>> {
  const supabase = await createClient()
  const quota = await assertDemoQuotaForCurrentTenant(supabase as unknown as DemoGuardClient, "asset.update_metadata", 1, {
    template: true,
  })
  if (!quota.success) {
    return { success: false, error: quota.error, code: "demo_quota" }
  }

  const { data: reasonId, error: rpcError } = await supabase.rpc("create_rejection_reason_template", {
    p_label_ja: input.labelJa.trim(),
    p_label_en: input.labelEn?.trim() || null,
    p_description_ja: input.descriptionJa?.trim() || null,
    p_severity: input.severity ?? "major",
  })

  if (rpcError || !reasonId) {
    return { success: false, error: rpcError?.message ?? "Failed to create template", code: rpcError?.code }
  }

  const { data: reason, error: reasonError } = await supabase
    .from("rejection_reasons")
    .select("*")
    .eq("id", String(reasonId))
    .single()

  if (reasonError || !reason) {
    return { success: false, error: reasonError?.message ?? "Template was created but could not be loaded" }
  }

  revalidatePath("/")
  return { success: true, data: { reason: formatRejectionReason(reason as Record<string, unknown>) } }
}

export async function deactivateRejectionReasonTemplate(reasonId: string): Promise<ActionResult<{ id: string }>> {
  const supabase = await createClient()
  const { error } = await supabase.rpc("set_rejection_reason_template_active", {
    p_reason_id: reasonId,
    p_is_active: false,
  })

  if (error) {
    return { success: false, error: error.message, code: error.code }
  }

  revalidatePath("/")
  return { success: true, data: { id: reasonId } }
}

export async function submitAssetReview(input: {
  assetId: string
  judgment: AssetReviewJudgment
  reasonId?: string | null
  reasonText?: string | null
  commentText?: string | null
}): Promise<ActionResult<{
  asset: ImageAsset
  assetStatus: Order["assetStatus"]
  auditLogEntry: AuditLogEntry
  reviewId: string
}>> {
  const supabase = await createClient()
  const intlLocale = await getFormattingLocale()
  const quota = await assertDemoQuotaForAsset(supabase as unknown as DemoGuardClient, input.assetId, "review.submit", 1, {
    judgment: input.judgment,
  })
  if (!quota.success) {
    return { success: false, error: quota.error, code: "demo_quota" }
  }

  const { data: rpcData, error: rpcError } = await supabase.rpc("submit_asset_review", {
    p_asset_id: input.assetId,
    p_judgment: input.judgment,
    p_reason_id: input.reasonId ?? null,
    p_reason_text: input.reasonText ?? null,
    p_comment_text: input.commentText ?? null,
  }).single()

  if (rpcError || !rpcData) {
    return { success: false, error: rpcError?.message || "Failed to submit asset review", code: rpcError?.code }
  }

  const workflow = rpcData as {
    asset_id: string
    order_id: string
    order_no: string
    review_id: string
    asset_status: string
    audit_log_id: string
  }
  const asset = await getImageAssetForClient(supabase, workflow.asset_id, intlLocale)

  if (!asset) {
    return { success: false, error: "Review was saved, but the refreshed asset could not be loaded" }
  }

  revalidatePath("/")

  return {
    success: true,
    data: {
      asset,
      assetStatus: normalizeAssetStatus(workflow.asset_status),
      reviewId: workflow.review_id,
      auditLogEntry: {
        id: workflow.audit_log_id,
        action: "updated",
        type: "review",
        targetOrderNo: workflow.order_no,
        timestamp: "Just now",
        details: `Reviewed asset: ${asset.filename} -> ${input.judgment}`,
        eventName: "asset.reviewed",
        entityType: "image_asset",
        entityId: asset.id,
      },
    },
  }
}

export async function exportOrderListCsv(input: {
  query?: string
  status?: string
  reviewStatus?: Order["reviewStatus"] | "all"
  assetStatus?: Order["assetStatus"] | "all"
}): Promise<ActionResult<{ filename: string; content: string; rowCount: number; truncated: boolean }>> {
  const supabase = await createClient()
  const quota = await assertDemoQuotaForCurrentTenant(supabase as unknown as DemoGuardClient, "export.read", 1, {
    scope: "order_list",
  })
  if (!quota.success) {
    return { success: false, error: quota.error, code: "demo_quota" }
  }

  const data = await getOrderListData({ ...input, page: 1, pageSize: 200 })
  const rows = [
    ["Order No", "Title", "Lifecycle", "Review Status", "Asset Status", "Assets", "Pending", "Needs Update", "Rejected", "Assignee", "Updated"],
    ...data.orders.map((order) => [
      order.orderNo,
      order.title,
      order.status,
      order.reviewStatus ?? "",
      order.assetStatus,
      order.totalAssets,
      order.pendingAssets,
      order.needsUpdateAssets,
      order.rejectedAssets,
      order.assignee?.displayName ?? "",
      order.updatedDate,
    ]),
  ]

  return {
    success: true,
    data: {
      filename: `orders-${new Date().toISOString().slice(0, 10)}.csv`,
      content: toCsv(rows),
      rowCount: data.orders.length,
      truncated: data.total > data.orders.length,
    },
  }
}

export async function exportAssetStudioCsv(orderNo: string, input: {
  filter?: "all" | "hero" | "pending" | "rejected"
} = {}): Promise<ActionResult<{ filename: string; content: string; rowCount: number; truncated: boolean }>> {
  const order = await getOrderByOrderNo(orderNo)
  if (!order) {
    return { success: false, error: "Order not found", code: "order_not_found" }
  }

  const supabase = await createClient()
  const quota = await assertDemoQuotaForOrder(supabase as unknown as DemoGuardClient, order.id, "export.read", 1, {
    scope: "asset_studio",
    order_no: orderNo,
  })
  if (!quota.success) {
    return { success: false, error: quota.error, code: "demo_quota" }
  }

  const data = await getAssetStudioData(orderNo)
  if (!data) {
    return { success: false, error: "Asset Studio data not found", code: "not_found" }
  }

  const filter = input.filter ?? "all"
  const assets = data.assets.filter((asset) => {
    if (filter === "hero") return asset.isHero
    if (filter === "pending") return asset.reviewStatus === "pending"
    if (filter === "rejected") return asset.reviewStatus === "rejected"
    return true
  }).slice(0, 200)
  const rows = [
    ["Filename", "Role", "Review Status", "Hero", "Tags", "Note", "Uploaded At", "Reviewed At", "File Size"],
    ...assets.map((asset) => [
      asset.filename,
      asset.assetRole,
      asset.reviewStatus,
      asset.isHero ? "yes" : "no",
      asset.tags.join("|"),
      asset.note,
      asset.uploadedAt ?? asset.uploadDate,
      asset.reviewedAt ?? "",
      asset.fileSizeBytes ?? "",
    ]),
  ]

  return {
    success: true,
    data: {
      filename: `${orderNo}-assets-${new Date().toISOString().slice(0, 10)}.csv`,
      content: toCsv(rows),
      rowCount: assets.length,
      truncated: data.assets.length > assets.length,
    },
  }
}

export async function exportActivityLogCsv(orderNo: string, input: Parameters<typeof getActivityLogData>[1] = {}): Promise<ActionResult<{
  filename: string
  content: string
  rowCount: number
  truncated: boolean
}>> {
  const order = await getOrderByOrderNo(orderNo)
  if (!order) {
    return { success: false, error: "Order not found", code: "order_not_found" }
  }

  const supabase = await createClient()
  const quota = await assertDemoQuotaForOrder(supabase as unknown as DemoGuardClient, order.id, "export.read", 1, {
    scope: "activity_log",
    order_no: orderNo,
  })
  if (!quota.success) {
    return { success: false, error: quota.error, code: "demo_quota" }
  }

  const data = await getActivityLogData(orderNo, { ...input, page: 1, pageSize: 200 })
  if (!data) {
    return { success: false, error: "Activity log not found", code: "not_found" }
  }

  const rows = [
    ["Created At", "Type", "Event", "Action", "Actor", "Target", "Details", "Entity Type", "Entity ID"],
    ...data.entries.map((entry) => [
      entry.createdAt ?? "",
      entry.type,
      entry.eventName ?? "",
      entry.action,
      entry.actorName ?? "",
      entry.targetOrderNo,
      entry.details ?? "",
      entry.entityType ?? "",
      entry.entityId ?? "",
    ]),
  ]

  return {
    success: true,
    data: {
      filename: `${orderNo}-activity-${new Date().toISOString().slice(0, 10)}.csv`,
      content: toCsv(rows),
      rowCount: data.entries.length,
      truncated: data.total > data.entries.length,
    },
  }
}

// ============ NOTIFICATIONS ============

export async function getUnreadNotificationCount(): Promise<ReadActionResult<number>> {
  const client = await createClient()

  const { count, error } = await client
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("is_read", false)

  if (error) {
    return { data: null, error: error.message }
  }

  return { data: count || 0, error: null }
}

export async function getNotificationsForCurrentUser(
  limit: number = 20
): Promise<ReadActionResult<Notification[]>> {
  const client = await createClient()

  const { data, error } = await client
    .from("notifications")
    .select(
      `
      id,
      recipient_id,
      trigger_type,
      entity_type,
      entity_id,
      order_id,
      comment_id,
      is_read,
      read_at,
      created_at,
      comment:comment_id(author_id),
      order:order_id(order_no, title)
      `
    )
    .is("read_at", null)
    .order("created_at", { ascending: false })
    .limit(limit)

  if (error) {
    return { data: null, error: error.message }
  }

  const rows = (data ?? []) as NotificationQueryRow[]

  // Fetch author profiles separately
  const authorIds = rows
    .map((notification) => unwrapRelation(notification.comment)?.author_id)
    .filter((authorId): authorId is string => Boolean(authorId))
  const uniqueAuthorIds = [...new Set(authorIds)]
  let profileMap: Record<string, ProfileLookupRow> = {}

  if (uniqueAuthorIds.length > 0) {
    const { data: profiles } = await client
      .from("profiles")
      .select("id, email, display_name, avatar_url")
      .in("id", uniqueAuthorIds)

    if (profiles) {
      profileMap = Object.fromEntries((profiles as ProfileLookupRow[]).map((profile) => [profile.id, profile]))
    }
  }

  const notifications = rows
    .map((row) => {
      const comment = unwrapRelation(row.comment)
      const order = unwrapRelation(row.order)
      const profile = comment?.author_id ? profileMap[comment.author_id] : undefined
      return {
        id: row.id,
        recipient_id: row.recipient_id,
        trigger_type: row.trigger_type,
        entity_type: row.entity_type,
        entity_id: row.entity_id,
        order_id: row.order_id,
        comment_id: row.comment_id,
        author_id: comment?.author_id ?? undefined,
        author_email: profile?.email,
        author_display_name: profile?.display_name,
        author_avatar_url: profile?.avatar_url,
        order_no: order?.order_no ?? undefined,
        order_title: order?.title ?? undefined,
        is_read: row.is_read,
        read_at: row.read_at,
        created_at: row.created_at,
      } as NotificationWithDetails
    })
    .map((row) => formatNotification(row))

  return { data: notifications, error: null }
}

export async function markNotificationRead(notificationId: string): Promise<ActionResult<string>> {
  const client = await createClient()

  const { error } = await client.rpc("mark_notification_read", {
    p_notification_id: notificationId,
  })

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true, data: notificationId }
}

export async function markAllNotificationsRead(): Promise<ActionResult<number>> {
  const client = await createClient()

  const { data, error } = await client.rpc("mark_all_notifications_read")

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true, data: data || 0 }
}

// ============ COMMENTS ============

export async function getCommentsForEntity(
  orderId: string,
  entityType: CommentEntityType,
  entityId: string,
): Promise<ReadActionResult<Comment[]>> {
  const client = await createClient()

  const { data, error } = await client
    .from("comments")
    .select(
      `
      id,
      order_id,
      entity_type,
      entity_id,
      author_id,
      content,
      mention_ids,
      mention_text,
      rejection_reason_id,
      created_at,
      updated_at,
      deleted_at
      `
    )
    .eq("order_id", orderId)
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .is("deleted_at", null)
    .order("created_at", { ascending: true })

  if (error) {
    return { data: null, error: error.message }
  }

  // Fetch author profiles separately
  const rows = (data ?? []) as CommentRow[]
  const authorIds = [...new Set(rows.map((comment) => comment.author_id))]
  let profileMap: Record<string, ProfileLookupRow> = {}

  if (authorIds.length > 0) {
    const { data: profiles } = await client
      .from("profiles")
      .select("id, email, display_name, avatar_url")
      .in("id", authorIds)

    if (profiles) {
      profileMap = Object.fromEntries((profiles as ProfileLookupRow[]).map((profile) => [profile.id, profile]))
    }
  }

  const comments = rows
    .map((row) => {
      const profile = profileMap[row.author_id]
      return {
        id: row.id,
        order_id: row.order_id,
        entity_type: row.entity_type,
        entity_id: row.entity_id,
        author_id: row.author_id,
        author_email: profile?.email,
        author_display_name: profile?.display_name,
        author_avatar_url: profile?.avatar_url,
        content: row.content,
        mention_ids: row.mention_ids,
        mention_text: row.mention_text,
        rejection_reason_id: row.rejection_reason_id,
        created_at: row.created_at,
        updated_at: row.updated_at,
        deleted_at: row.deleted_at,
      } as CommentWithAuthor
    })
    .map((row) => formatComment(row))

  return { data: comments, error: null }
}

export async function createComment(
  orderId: string,
  entityType: CommentEntityType,
  entityId: string,
  content: string,
  mentionEmails: string[] = [],
  rejectionReasonId?: string | null,
): Promise<ActionResult<Comment>> {
  const client = await createClient()

  const { data, error } = await client.rpc("create_comment", {
    p_order_id: orderId,
    p_entity_type: entityType,
    p_entity_id: entityId,
    p_content: content,
    p_mention_user_emails: mentionEmails || [],
    p_rejection_reason_id: rejectionReasonId || null,
  })

  if (error) {
    return { success: false, error: error.message }
  }

  // Fetch the created comment
  const { data: commentData, error: fetchError } = await client
    .from("comments")
    .select(
      `
      id,
      order_id,
      entity_type,
      entity_id,
      author_id,
      content,
      mention_ids,
      mention_text,
      rejection_reason_id,
      created_at,
      updated_at,
      deleted_at
      `
    )
    .eq("id", data)
    .single()

  if (fetchError || !commentData) {
    return { success: false, error: fetchError?.message || "Failed to fetch created comment" }
  }

  // Fetch author profile
  const { data: profile } = await client
    .from("profiles")
    .select("id, email, display_name, avatar_url")
    .eq("id", commentData.author_id)
    .single()

  const comment = formatComment(
    {
      ...commentData,
      author_email: profile?.email,
      author_display_name: profile?.display_name,
      author_avatar_url: profile?.avatar_url,
    } as CommentWithAuthor
  )

  return { success: true, data: comment }
}

export async function updateComment(
  commentId: string,
  content: string,
  mentionEmails: string[] = [],
  rejectionReasonId?: string | null,
): Promise<ActionResult<Comment>> {
  const client = await createClient()

  const { error } = await client.rpc("update_comment", {
    p_comment_id: commentId,
    p_content: content,
    p_mention_user_emails: mentionEmails || [],
    p_rejection_reason_id: rejectionReasonId || null,
  })

  if (error) {
    return { success: false, error: error.message }
  }

  // Fetch the updated comment
  const { data: commentData, error: fetchError } = await client
    .from("comments")
    .select(
      `
      id,
      order_id,
      entity_type,
      entity_id,
      author_id,
      content,
      mention_ids,
      mention_text,
      rejection_reason_id,
      created_at,
      updated_at,
      deleted_at
      `
    )
    .eq("id", commentId)
    .single()

  if (fetchError || !commentData) {
    return { success: false, error: fetchError?.message || "Failed to fetch updated comment" }
  }

  // Fetch author profile
  const { data: profile } = await client
    .from("profiles")
    .select("id, email, display_name, avatar_url")
    .eq("id", commentData.author_id)
    .single()

  const comment = formatComment(
    {
      ...commentData,
      author_email: profile?.email,
      author_display_name: profile?.display_name,
      author_avatar_url: profile?.avatar_url,
    } as CommentWithAuthor
  )

  return { success: true, data: comment }
}

export async function deleteComment(commentId: string): Promise<ActionResult<string>> {
  const client = await createClient()

  const { error } = await client.rpc("delete_comment", {
    p_comment_id: commentId,
  })

  if (error) {
    return { success: false, error: error.message }
  }

  return { success: true, data: commentId }
}

// ============ COMBINED DATA FETCH ============

export async function getOrderData(orderNo: string) {
  const order = await getOrderByOrderNo(orderNo)

  if (!order) {
    return null
  }

  const [links, candidates, imageAssets, auditLog, allOrders] = await Promise.all([
    getLinksForOrder(order.id),
    getCandidatesForOrder(order.id),
    getImageAssetsForOrder(order.id),
    getAuditLogForOrder(order.id),
    getAllOrders(),
  ])

  return {
    currentOrder: order,
    ...links,
    candidates,
    imageAssets,
    auditLog,
    allOrders,
  }
}
