import { readFileSync } from "node:fs"
import { resolve } from "node:path"
import { createClient } from "@supabase/supabase-js"

function loadEnvFile(path) {
  try {
    const content = readFileSync(path, "utf8")
    for (const line of content.split(/\r?\n/)) {
      const trimmed = line.trim()
      if (!trimmed || trimmed.startsWith("#")) continue
      const separatorIndex = trimmed.indexOf("=")
      if (separatorIndex === -1) continue
      const key = trimmed.slice(0, separatorIndex).trim()
      const value = trimmed.slice(separatorIndex + 1).trim().replace(/^['"]|['"]$/g, "")
      if (!(key in process.env)) process.env[key] = value
    }
  } catch {
    // Optional env file.
  }
}

loadEnvFile(resolve(process.cwd(), ".env.local"))
loadEnvFile(resolve(process.cwd(), ".env.cli"))

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY
const demoTenantId = process.env.DEMO_TENANT_ID ?? "00000000-0000-4000-8000-000000000001"

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.")
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey)

const resetRun = await supabase
  .from("demo_reset_runs")
  .insert({
    tenant_id: demoTenantId,
    status: "started",
    details: { source: "reset-demo-tenant" },
  })
  .select("id")
  .single()

if (resetRun.error) throw resetRun.error

const runId = resetRun.data.id
const summary = {
  quotaEventsDeleted: 0,
  uploadedAssetsDeleted: 0,
  storageObjectsDeleted: 0,
  auditLogsDeleted: 0,
}

try {
  const { count: quotaCount, error: quotaDeleteError } = await supabase
    .from("demo_quota_events")
    .delete({ count: "exact" })
    .eq("tenant_id", demoTenantId)

  if (quotaDeleteError) throw quotaDeleteError
  summary.quotaEventsDeleted = quotaCount ?? 0

  const { data: demoOrders, error: orderError } = await supabase
    .from("orders")
    .select("id")
    .eq("tenant_id", demoTenantId)

  if (orderError) throw orderError

  const orderIds = (demoOrders ?? []).map((order) => order.id)

  if (orderIds.length > 0) {
    const { data: transientAssets, error: assetReadError } = await supabase
      .from("image_assets")
      .select("id, storage_path")
      .in("order_id", orderIds)
      .or("metadata->>portfolio_demo_seed.is.null,metadata->>portfolio_demo_seed.neq.true")

    if (assetReadError) throw assetReadError

    const storagePaths = (transientAssets ?? [])
      .map((asset) => asset.storage_path)
      .filter(Boolean)

    if (storagePaths.length > 0) {
      const { data: removedObjects, error: storageError } = await supabase.storage
        .from("image-assets")
        .remove(storagePaths)

      if (storageError) throw storageError
      summary.storageObjectsDeleted = removedObjects?.length ?? 0
    }

    const assetIds = (transientAssets ?? []).map((asset) => asset.id)
    if (assetIds.length > 0) {
      const { count: assetDeleteCount, error: assetDeleteError } = await supabase
        .from("image_assets")
        .delete({ count: "exact" })
        .in("id", assetIds)

      if (assetDeleteError) throw assetDeleteError
      summary.uploadedAssetsDeleted = assetDeleteCount ?? 0
    }

    const { count: auditDeleteCount, error: auditDeleteError } = await supabase
      .from("audit_logs")
      .delete({ count: "exact" })
      .in("order_id", orderIds)
      .or("metadata->>portfolio_demo_seed.is.null,metadata->>portfolio_demo_seed.neq.true")

    if (auditDeleteError) throw auditDeleteError
    summary.auditLogsDeleted = auditDeleteCount ?? 0
  }

  const { error: completeError } = await supabase
    .from("demo_reset_runs")
    .update({
      status: "completed",
      details: summary,
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId)

  if (completeError) throw completeError

  console.log(JSON.stringify({ ok: true, tenantId: demoTenantId, ...summary }, null, 2))
} catch (error) {
  await supabase
    .from("demo_reset_runs")
    .update({
      status: "failed",
      details: { error: error instanceof Error ? error.message : String(error), summary },
      completed_at: new Date().toISOString(),
    })
    .eq("id", runId)

  throw error
}
