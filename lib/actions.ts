"use server"

import { createClient } from "@/lib/supabase/server"
import { revalidatePath } from "next/cache"
import type { Link, Candidate, ImageAsset, Order, AuditLogEntry } from "./types"

// Helper to get storage URL
function getStorageUrl(path: string) {
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
  return `${supabaseUrl}/storage/v1/object/public/image-assets/${path}`
}

// ============ ORDER QUERIES ============

export async function getOrderByOrderNo(orderNo: string): Promise<Order | null> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from("orders")
    .select("*")
    .eq("order_no", orderNo)
    .single()
  
  if (error || !data) return null
  
  return {
    id: data.id,
    orderNo: data.order_no,
    title: data.title,
    status: data.status,
    createdDate: new Date(data.created_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    updatedDate: new Date(data.updated_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
  }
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
    orderNo: order.order_no,
    title: order.title,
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
      target_order:orders!order_links_target_order_id_fkey (
        id,
        order_no,
        title
      )
    `)
    .eq("source_order_id", orderId)
  
  if (error || !links) {
    return { sameLinks: [], relationLinks: [], referenceLinks: [] }
  }
  
  const sameLinks: Link[] = []
  const relationLinks: Link[] = []
  const referenceLinks: Link[] = []
  
  for (const link of links) {
    const targetOrder = link.target_order as { id: string; order_no: string; title: string } | null
    if (!targetOrder) continue
    
    const linkData: Link = {
      id: link.id,
      orderNo: targetOrder.order_no,
      title: targetOrder.title,
      group: link.group_name || undefined,
    }
    
    if (link.link_type === "same") {
      sameLinks.push(linkData)
    } else if (link.link_type === "relations") {
      relationLinks.push(linkData)
    } else if (link.link_type === "references") {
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
  
  // Get target order by order_no
  const { data: targetOrder, error: targetError } = await supabase
    .from("orders")
    .select("id, order_no, title")
    .eq("order_no", targetOrderNo)
    .single()
  
  if (targetError || !targetOrder) {
    return { success: false, error: "Target order not found" }
  }
  
  // Check if link already exists
  const { data: existing } = await supabase
    .from("order_links")
    .select("id")
    .eq("source_order_id", sourceOrderId)
    .eq("target_order_id", targetOrder.id)
    .eq("link_type", linkType)
    .single()
  
  if (existing) {
    return { success: false, error: `${targetOrderNo} is already in the ${linkType.toUpperCase()} column.` }
  }
  
  // Insert the link
  const { data: newLink, error: insertError } = await supabase
    .from("order_links")
    .insert({
      source_order_id: sourceOrderId,
      target_order_id: targetOrder.id,
      link_type: linkType,
      group_name: groupName || null,
    })
    .select("id")
    .single()
  
  if (insertError || !newLink) {
    return { success: false, error: "Failed to add link" }
  }
  
  revalidatePath("/")
  
  return {
    success: true,
    link: {
      id: newLink.id,
      orderNo: targetOrder.order_no,
      title: targetOrder.title,
      group: groupName,
    },
  }
}

export async function removeLink(linkId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from("order_links")
    .delete()
    .eq("id", linkId)
  
  if (error) {
    return { success: false, error: "Failed to remove link" }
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
      reason,
      confidence,
      suggested_column,
      target_order:orders!candidates_target_order_id_fkey (
        id,
        order_no,
        title
      )
    `)
    .eq("source_order_id", orderId)
  
  if (error || !data) return []
  
  return data.map((c) => {
    const targetOrder = c.target_order as { id: string; order_no: string; title: string } | null
    return {
      id: c.id,
      orderNo: targetOrder?.order_no || "",
      title: targetOrder?.title || "",
      reason: c.reason,
      confidence: c.confidence as "high" | "medium" | "low",
      suggestedColumn: c.suggested_column as "same" | "relations" | "references",
    }
  })
}

export async function acceptCandidate(
  candidateId: string,
  sourceOrderId: string
): Promise<{ success: boolean; error?: string; link?: Link }> {
  const supabase = await createClient()
  
  // Get candidate details
  const { data: candidate, error: candError } = await supabase
    .from("candidates")
    .select(`
      id,
      suggested_column,
      target_order_id,
      target_order:orders!candidates_target_order_id_fkey (
        id,
        order_no,
        title
      )
    `)
    .eq("id", candidateId)
    .single()
  
  if (candError || !candidate) {
    return { success: false, error: "Candidate not found" }
  }
  
  const targetOrder = candidate.target_order as { id: string; order_no: string; title: string } | null
  if (!targetOrder) {
    return { success: false, error: "Target order not found" }
  }
  
  // Check if link already exists
  const { data: existing } = await supabase
    .from("order_links")
    .select("id")
    .eq("source_order_id", sourceOrderId)
    .eq("target_order_id", candidate.target_order_id)
    .eq("link_type", candidate.suggested_column)
    .single()
  
  if (existing) {
    // Remove the candidate since link exists
    await supabase.from("candidates").delete().eq("id", candidateId)
    return { success: false, error: `${targetOrder.order_no} is already in the ${candidate.suggested_column.toUpperCase()} column.` }
  }
  
  // Create the link
  const { data: newLink, error: insertError } = await supabase
    .from("order_links")
    .insert({
      source_order_id: sourceOrderId,
      target_order_id: candidate.target_order_id,
      link_type: candidate.suggested_column,
    })
    .select("id")
    .single()
  
  if (insertError || !newLink) {
    return { success: false, error: "Failed to create link" }
  }
  
  // Remove the candidate
  await supabase.from("candidates").delete().eq("id", candidateId)
  
  revalidatePath("/")
  
  return {
    success: true,
    link: {
      id: newLink.id,
      orderNo: targetOrder.order_no,
      title: targetOrder.title,
    },
  }
}

export async function removeCandidate(candidateId: string): Promise<{ success: boolean; error?: string }> {
  const supabase = await createClient()
  
  const { error } = await supabase
    .from("candidates")
    .delete()
    .eq("id", candidateId)
  
  if (error) {
    return { success: false, error: "Failed to remove candidate" }
  }
  
  revalidatePath("/")
  return { success: true }
}

// ============ IMAGE ASSETS ============

export async function getImageAssetsForOrder(orderId: string): Promise<ImageAsset[]> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from("image_assets")
    .select("*")
    .eq("order_id", orderId)
    .order("uploaded_at", { ascending: false })
  
  if (error || !data) return []
  
  return data.map((img) => ({
    id: img.id,
    url: getStorageUrl(img.storage_path),
    filename: img.filename,
    tags: img.tags || [],
    note: img.note || "",
    uploadDate: new Date(img.uploaded_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
  }))
}

export async function uploadImageAsset(
  orderId: string,
  file: File,
  tags: string[] = [],
  note: string = ""
): Promise<{ success: boolean; error?: string; asset?: ImageAsset }> {
  const supabase = await createClient()
  
  const filename = file.name
  const storagePath = `${orderId}/${Date.now()}-${filename}`
  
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
    asset: {
      id: asset.id,
      url: getStorageUrl(asset.storage_path),
      filename: asset.filename,
      tags: asset.tags || [],
      note: asset.note || "",
      uploadDate: new Date(asset.uploaded_at).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }),
    },
  }
}

// ============ AUDIT LOG ============

export async function getAuditLogForOrder(orderId: string): Promise<AuditLogEntry[]> {
  const supabase = await createClient()
  
  const { data, error } = await supabase
    .from("audit_logs")
    .select("*")
    .eq("order_id", orderId)
    .order("created_at", { ascending: false })
    .limit(50)
  
  if (error || !data) return []
  
  return data.map((entry) => ({
    id: entry.id,
    action: entry.action as "added" | "removed" | "updated",
    type: entry.entry_type as "link" | "tag" | "candidate",
    targetOrderNo: entry.target_order_no,
    column: entry.column_name as "same" | "relations" | "references" | undefined,
    timestamp: formatTimestamp(new Date(entry.created_at)),
    details: entry.details || undefined,
  }))
}

export async function addAuditLogEntry(
  orderId: string,
  action: "added" | "removed" | "updated",
  entryType: "link" | "tag" | "candidate",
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
function formatTimestamp(date: Date): string {
  const now = new Date()
  const diffMs = now.getTime() - date.getTime()
  const diffMins = Math.floor(diffMs / 60000)
  const diffHours = Math.floor(diffMs / 3600000)
  const diffDays = Math.floor(diffMs / 86400000)
  
  if (diffMins < 1) return "Just now"
  if (diffMins < 60) return `${diffMins} minute${diffMins === 1 ? "" : "s"} ago`
  if (diffHours < 24) return `${diffHours} hour${diffHours === 1 ? "" : "s"} ago`
  if (diffDays === 1) return "Yesterday"
  if (diffDays < 7) return `${diffDays} days ago`
  
  return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" })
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
