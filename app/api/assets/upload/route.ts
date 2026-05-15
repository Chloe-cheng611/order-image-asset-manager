import { NextResponse } from "next/server"

import { assertDemoQuotaForOrder, assertDemoUploadFileSize, type DemoGuardClient } from "@/lib/demo-guard"
import { createClient } from "@/lib/supabase/server"
import type { AuditLogEntry, ImageAsset, Order } from "@/lib/types"

const assetRoles = ["hero", "detail", "lifestyle", "reference"] as const
const maxUploadBytes = 10 * 1024 * 1024

function getStringValue(value: FormDataEntryValue | null) {
  return typeof value === "string" ? value.trim() : ""
}

function normalizeAssetRole(value: string): ImageAsset["assetRole"] {
  return assetRoles.includes(value as ImageAsset["assetRole"]) ? (value as ImageAsset["assetRole"]) : "reference"
}

function parseTags(value: string) {
  if (!value) return []

  return value
    .split(",")
    .map((tag) => tag.trim())
    .filter(Boolean)
    .slice(0, 12)
}

function sanitizeFilename(filename: string) {
  return filename
    .normalize("NFKD")
    .replace(/[^\w.-]+/g, "-")
    .replace(/-+/g, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 120) || "asset"
}

async function calculateAssetStatus(
  supabase: Awaited<ReturnType<typeof createClient>>,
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

export async function POST(request: Request) {
  const supabase = await createClient()
  const demoGuardClient = supabase as unknown as DemoGuardClient
  const {
    data: { user },
    error: userError,
  } = await supabase.auth.getUser()

  if (userError || !user) {
    return NextResponse.json({ success: false, error: "Authentication required." }, { status: 401 })
  }

  const formData = await request.formData()
  const fileValue = formData.get("file")
  const orderId = getStringValue(formData.get("orderId"))
  const assetRole = normalizeAssetRole(getStringValue(formData.get("assetRole")))
  const tags = parseTags(getStringValue(formData.get("tags")))
  const note = getStringValue(formData.get("note")).slice(0, 500)

  if (!(fileValue instanceof File)) {
    return NextResponse.json({ success: false, error: "Missing upload file." }, { status: 400 })
  }

  if (!orderId) {
    return NextResponse.json({ success: false, error: "Missing order id." }, { status: 400 })
  }

  if (!fileValue.type.startsWith("image/")) {
    return NextResponse.json({ success: false, error: "Only image uploads are supported." }, { status: 400 })
  }

  if (fileValue.size > maxUploadBytes) {
    return NextResponse.json({ success: false, error: "File must be 10MB or smaller." }, { status: 400 })
  }

  const { data: order, error: orderError } = await supabase
    .from("orders")
    .select("id, order_no")
    .eq("id", orderId)
    .single()

  if (orderError || !order) {
    return NextResponse.json({ success: false, error: "Order not found." }, { status: 404 })
  }

  const fileSizeGuard = await assertDemoUploadFileSize(demoGuardClient, orderId, fileValue.size)
  if (!fileSizeGuard.success) {
    return NextResponse.json({ success: false, error: fileSizeGuard.error }, { status: 429 })
  }

  const countQuota = await assertDemoQuotaForOrder(demoGuardClient, orderId, "asset.upload", 1, {
    filename: fileValue.name,
    size: fileValue.size,
  })
  if (!countQuota.success) {
    return NextResponse.json({ success: false, error: countQuota.error }, { status: 429 })
  }

  const bytesQuota = await assertDemoQuotaForOrder(demoGuardClient, orderId, "asset.upload_bytes", fileValue.size, {
    filename: fileValue.name,
  })
  if (!bytesQuota.success) {
    return NextResponse.json({ success: false, error: bytesQuota.error }, { status: 429 })
  }

  const assetId = crypto.randomUUID()
  const filename = sanitizeFilename(fileValue.name)
  const storagePath = `orders/${orderId}/${assetId}/${filename}`

  const { error: uploadError } = await supabase.storage.from("image-assets").upload(storagePath, fileValue, {
    cacheControl: "3600",
    contentType: fileValue.type,
    upsert: false,
  })

  if (uploadError) {
    return NextResponse.json({ success: false, error: uploadError.message }, { status: 500 })
  }

  const { data: insertedAsset, error: insertError } = await supabase
    .from("image_assets")
    .insert({
      id: assetId,
      order_id: orderId,
      storage_path: storagePath,
      filename,
      asset_role: assetRole,
      review_status: "pending",
      is_hero: false,
      tags,
      note,
      uploaded_by: user.id,
      file_size_bytes: fileValue.size,
      mime_type: fileValue.type,
      metadata: {
        original_filename: fileValue.name,
      },
    })
    .select("id, storage_path, filename, asset_role, review_status, is_hero, tags, note, uploaded_at, file_size_bytes, mime_type, width, height, metadata")
    .single()

  if (insertError || !insertedAsset) {
    await supabase.storage.from("image-assets").remove([storagePath])
    return NextResponse.json({ success: false, error: insertError?.message || "Failed to save image asset." }, { status: 500 })
  }

  const auditDetails = `Uploaded ${filename}`
  const { data: auditLog, error: auditError } = await supabase
    .from("audit_logs")
    .insert({
      order_id: orderId,
      action: "added",
      entry_type: "asset",
      target_order_no: order.order_no,
      details: auditDetails,
      actor_user_id: user.id,
      event_name: "asset.uploaded",
      entity_type: "image_asset",
      entity_id: insertedAsset.id,
      metadata: {
        filename,
        storage_path: storagePath,
        asset_role: assetRole,
        file_size_bytes: fileValue.size,
        mime_type: fileValue.type,
      },
      before: null,
      after: {
        id: insertedAsset.id,
        filename,
        storage_path: storagePath,
        asset_role: assetRole,
        review_status: "pending",
        tags,
        note,
      },
    })
    .select("id")
    .single()

  if (auditError || !auditLog) {
    await supabase.from("image_assets").delete().eq("id", insertedAsset.id)
    await supabase.storage.from("image-assets").remove([storagePath])
    return NextResponse.json({ success: false, error: auditError?.message || "Failed to write audit log." }, { status: 500 })
  }

  const assetStatus = await calculateAssetStatus(supabase, orderId)
  const { error: statusError } = await supabase.from("orders").update({ asset_status: assetStatus }).eq("id", orderId)

  if (statusError) {
    await supabase.from("audit_logs").delete().eq("id", auditLog.id)
    await supabase.from("image_assets").delete().eq("id", insertedAsset.id)
    await supabase.storage.from("image-assets").remove([storagePath])
    return NextResponse.json({ success: false, error: statusError.message }, { status: 500 })
  }

  const { data: signedUrlData } = await supabase.storage.from("image-assets").createSignedUrl(storagePath, 60 * 10)
  const asset: ImageAsset = {
    id: insertedAsset.id,
    url: signedUrlData?.signedUrl ?? "",
    storagePath: insertedAsset.storage_path,
    filename: insertedAsset.filename,
    assetRole: insertedAsset.asset_role as ImageAsset["assetRole"],
    reviewStatus: insertedAsset.review_status as ImageAsset["reviewStatus"],
    isHero: Boolean(insertedAsset.is_hero),
    tags: insertedAsset.tags ?? [],
    note: insertedAsset.note ?? "",
    fileSizeBytes: insertedAsset.file_size_bytes ?? null,
    mimeType: insertedAsset.mime_type ?? null,
    width: insertedAsset.width ?? null,
    height: insertedAsset.height ?? null,
    metadata: insertedAsset.metadata ?? undefined,
    uploadDate: new Date(insertedAsset.uploaded_at).toLocaleDateString("en-US", {
      month: "short",
      day: "numeric",
      year: "numeric",
    }),
  }

  const auditLogEntry: AuditLogEntry = {
    id: auditLog.id,
    action: "added",
    type: "asset",
    targetOrderNo: order.order_no,
    timestamp: "Just now",
    details: auditDetails,
  }

  return NextResponse.json({
    success: true,
    asset,
    auditLogEntry,
    assetStatus,
  })
}
