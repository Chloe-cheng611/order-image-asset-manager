import type { JsonValue } from "@/lib/types"

export type DemoGuardClient = {
  rpc: (fn: string, args: Record<string, unknown>) => PromiseLike<{ data: unknown; error: { message: string; code?: string } | null }>
  from: (table: string) => {
    select: (columns: string) => {
      eq: (column: string, value: string) => {
        single: () => PromiseLike<{ data: Record<string, unknown> | null; error: { message: string } | null }>
      }
    }
  }
}

export type DemoQuotaAction =
  | "asset.upload"
  | "asset.upload_bytes"
  | "asset.update_metadata"
  | "asset.set_hero"
  | "asset.review"
  | "review.submit"
  | "link.mutate"
  | "candidate.resolve"
  | "order.mutate"
  | "asset.delete"
  | "export.read"
  | "payment.mutate"

function friendlyQuotaError(message: string) {
  if (message.includes("Demo upload file is too large")) {
    return "Demo upload is limited to 3MB per file."
  }

  if (message.includes("Demo workspace is in read-only mode")) {
    return "Demo workspace is currently read-only."
  }

  if (message.includes("Demo workspace is temporarily closed")) {
    return "Demo workspace is temporarily closed."
  }

  if (message.includes("Demo quota exceeded")) {
    if (message.includes("upload_bytes_per_day")) return "Demo upload storage quota is used up for today."
    if (message.includes("upload_per_day")) return "Demo upload count is used up for today."
    if (message.includes("review_per_day")) return "Demo review quota is used up for today."
    if (message.includes("link_mutation_per_day")) return "Demo relation edit quota is used up for today."
    if (message.includes("candidate_mutation_per_day")) return "Demo candidate quota is used up for today."
    if (message.includes("asset_metadata_per_day")) return "Demo metadata edit quota is used up for today."
    if (message.includes("hero_mutation_per_day")) return "Demo hero-image quota is used up for today."
    if (message.includes("export_per_day")) return "Demo export quota is used up for today."
    if (message.includes("payment_mutation_per_day")) return "Demo payment quota is used up for today."
    return "Demo quota is used up for today."
  }

  return message
}

export async function assertDemoQuotaForOrder(
  supabase: DemoGuardClient,
  orderId: string,
  action: DemoQuotaAction,
  weight = 1,
  metadata: Record<string, JsonValue> = {},
) {
  const { error } = await supabase.rpc("assert_demo_quota_for_order", {
    p_order_id: orderId,
    p_action: action,
    p_weight: weight,
    p_metadata: metadata,
  })

  if (error) {
    return { success: false as const, error: friendlyQuotaError(error.message) }
  }

  return { success: true as const }
}

export async function assertDemoQuotaForCurrentTenant(
  supabase: DemoGuardClient,
  action: DemoQuotaAction,
  weight = 1,
  metadata: Record<string, JsonValue> = {},
) {
  const { error } = await supabase.rpc("assert_demo_quota_for_current_tenant", {
    p_action: action,
    p_weight: weight,
    p_metadata: metadata,
  })

  if (error) {
    return { success: false as const, error: friendlyQuotaError(error.message) }
  }

  return { success: true as const }
}

export async function assertDemoUploadFileSize(supabase: DemoGuardClient, orderId: string, sizeBytes: number) {
  const { error } = await supabase.rpc("assert_demo_upload_file_size_for_order", {
    p_order_id: orderId,
    p_size_bytes: sizeBytes,
  })

  if (error) {
    return { success: false as const, error: friendlyQuotaError(error.message) }
  }

  return { success: true as const }
}

export async function assertDemoQuotaForAsset(
  supabase: DemoGuardClient,
  assetId: string,
  action: DemoQuotaAction,
  weight = 1,
  metadata: Record<string, JsonValue> = {},
) {
  const { data, error } = await supabase
    .from("image_assets")
    .select("order_id")
    .eq("id", assetId)
    .single()

  if (error || !data?.order_id) {
    return { success: false as const, error: error?.message ?? "Asset not found" }
  }

  return assertDemoQuotaForOrder(supabase, String(data.order_id), action, weight, metadata)
}

export async function assertDemoQuotaForLink(
  supabase: DemoGuardClient,
  linkId: string,
  action: DemoQuotaAction,
  weight = 1,
  metadata: Record<string, JsonValue> = {},
) {
  const { data, error } = await supabase
    .from("order_links")
    .select("source_order_id")
    .eq("id", linkId)
    .single()

  if (error || !data?.source_order_id) {
    return { success: false as const, error: error?.message ?? "Link not found" }
  }

  return assertDemoQuotaForOrder(supabase, String(data.source_order_id), action, weight, metadata)
}

export async function assertDemoQuotaForCandidate(
  supabase: DemoGuardClient,
  candidateId: string,
  action: DemoQuotaAction,
  weight = 1,
  metadata: Record<string, JsonValue> = {},
) {
  const { data, error } = await supabase
    .from("candidates")
    .select("source_order_id")
    .eq("id", candidateId)
    .single()

  if (error || !data?.source_order_id) {
    return { success: false as const, error: error?.message ?? "Candidate not found" }
  }

  return assertDemoQuotaForOrder(supabase, String(data.source_order_id), action, weight, metadata)
}
