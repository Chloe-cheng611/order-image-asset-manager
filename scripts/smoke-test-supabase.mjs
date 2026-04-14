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

      if (!(key in process.env)) {
        process.env[key] = value
      }
    }
  } catch {
    // Ignore missing .env.local and fall back to already-exported vars.
  }
}

loadEnvFile(resolve(process.cwd(), ".env.local"))

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

if (!supabaseUrl || !supabaseAnonKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or NEXT_PUBLIC_SUPABASE_ANON_KEY.")
  process.exit(1)
}

const supabase = createClient(supabaseUrl, supabaseAnonKey)

const summary = {
  read: null,
  addLink: null,
  addAuditLog: null,
  addCandidate: null,
  uploadStorage: null,
  addImageAsset: null,
  cleanup: {},
}

let tempLinkId = null
let tempAuditId = null
let tempCandidateId = null
let tempAssetId = null
let tempStoragePath = null

try {
  const { data: orders, error: ordersError } = await supabase
    .from("orders")
    .select("id, order_no")
    .limit(5)

  if (ordersError) {
    throw new Error(`Failed to read orders: ${ordersError.message}`)
  }

  if (!orders || orders.length < 3) {
    throw new Error("Need at least 3 orders in the database to run the smoke test.")
  }

  const sourceOrder = orders[0]
  const secondOrder = orders[1]
  const thirdOrder = orders[2]

  summary.read = {
    ok: true,
    sourceOrder: sourceOrder.order_no,
    totalSampled: orders.length,
  }

  const linkInsert = await supabase
    .from("order_links")
    .insert({
      source_order_id: sourceOrder.id,
      target_order_id: thirdOrder.id,
      link_type: "same",
      group_name: "smoke-test",
    })
    .select("id")
    .single()

  summary.addLink = {
    ok: !linkInsert.error,
    error: linkInsert.error?.message ?? null,
  }
  tempLinkId = linkInsert.data?.id ?? null

  const auditInsert = await supabase
    .from("audit_logs")
    .insert({
      order_id: sourceOrder.id,
      action: "updated",
      entry_type: "tag",
      target_order_no: sourceOrder.order_no,
      details: "smoke test",
    })
    .select("id")
    .single()

  summary.addAuditLog = {
    ok: !auditInsert.error,
    error: auditInsert.error?.message ?? null,
  }
  tempAuditId = auditInsert.data?.id ?? null

  const candidateInsert = await supabase
    .from("candidates")
    .insert({
      source_order_id: secondOrder.id,
      target_order_id: thirdOrder.id,
      reason: "smoke test",
      confidence: "low",
      suggested_column: "references",
    })
    .select("id")
    .single()

  summary.addCandidate = {
    ok: !candidateInsert.error,
    error: candidateInsert.error?.message ?? null,
  }
  tempCandidateId = candidateInsert.data?.id ?? null

  tempStoragePath = `${sourceOrder.id}/smoke-test-${Date.now()}.txt`
  const file = new File(["smoke test"], "smoke-test.txt", { type: "text/plain" })
  const upload = await supabase.storage.from("image-assets").upload(tempStoragePath, file)

  summary.uploadStorage = {
    ok: !upload.error,
    error: upload.error?.message ?? null,
  }

  if (!upload.error) {
    const imageInsert = await supabase
      .from("image_assets")
      .insert({
        order_id: sourceOrder.id,
        storage_path: tempStoragePath,
        filename: "smoke-test.txt",
        tags: ["smoke-test"],
        note: "temporary validation",
      })
      .select("id")
      .single()

    summary.addImageAsset = {
      ok: !imageInsert.error,
      error: imageInsert.error?.message ?? null,
    }
    tempAssetId = imageInsert.data?.id ?? null
  }
} finally {
  if (tempAssetId) {
    const { error } = await supabase.from("image_assets").delete().eq("id", tempAssetId)
    summary.cleanup.imageAsset = error?.message ?? null
  }

  if (tempStoragePath) {
    const { error } = await supabase.storage.from("image-assets").remove([tempStoragePath])
    summary.cleanup.storage = error?.message ?? null
  }

  if (tempCandidateId) {
    const { error } = await supabase.from("candidates").delete().eq("id", tempCandidateId)
    summary.cleanup.candidate = error?.message ?? null
  }

  if (tempAuditId) {
    const { error } = await supabase.from("audit_logs").delete().eq("id", tempAuditId)
    summary.cleanup.auditLog = error?.message ?? null
  }

  if (tempLinkId) {
    const { error } = await supabase.from("order_links").delete().eq("id", tempLinkId)
    summary.cleanup.link = error?.message ?? null
  }
}

console.log(JSON.stringify(summary, null, 2))
