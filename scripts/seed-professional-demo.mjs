import { createHash, randomUUID } from "node:crypto"
import { mkdtempSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { resolve } from "node:path"
import { spawnSync } from "node:child_process"
import { createClient } from "@supabase/supabase-js"

const BUCKET = "image-assets"
const ORDER_PREFIX = "PRO-2026-"
const SEED_VERSION = "professional-demo-v1"
const DEFAULT_DEMO_TENANT_ID = "00000000-0000-4000-8000-000000000001"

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
const demoEmail = process.env.DEMO_USER_EMAIL
const demoPassword = process.env.DEMO_USER_PASSWORD
const demoTenantId = process.env.DEMO_TENANT_ID ?? DEFAULT_DEMO_TENANT_ID
const useRealisticAssets = process.env.DEMO_REALISTIC_ASSETS !== "0"

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.")
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey, {
  auth: {
    autoRefreshToken: false,
    persistSession: false,
  },
})

const remotePngCache = new Map()

const seedMetadata = {
  portfolio_demo_seed: true,
  professional_demo_seed: true,
  seed_version: SEED_VERSION,
  generated_by: "scripts/seed-professional-demo.mjs",
}

const teamBlueprints = [
  { key: "manager", name: "Chloe Tanaka", role: "manager", locale: "ja" },
  { key: "designer", name: "Mika Sato", role: "designer", locale: "ja" },
  { key: "reviewer", name: "Ethan Brooks", role: "reviewer", locale: "en" },
  { key: "producer", name: "Mia Chen", role: "producer", locale: "en" },
  { key: "admin", name: "Noah Williams", role: "admin", locale: "en" },
]

const orderBlueprints = [
  {
    no: "PRO-2026-001",
    title: "Aurora Modular Launch",
    brand: "Hikari Atelier",
    season: "2026 Spring",
    category: "Apparel",
    channel: "Online Store",
    status: "active",
    reviewStatus: "in_review",
    priority: 5,
    assignee: "designer",
    reviewer: "reviewer",
    dueInDays: 2,
    ageDays: 16,
    assetCount: 8,
    heroReviewStatus: "approved",
    issueEvery: 4,
    palette: ["#4f46e5", "#14b8a6", "#f8fafc"],
    tags: ["hero", "modular", "spring", "launch"],
    scenario: "Lead campaign order with approved hero and several details in review.",
  },
  {
    no: "PRO-2026-002",
    title: "Aurora Modular Launch - EU",
    brand: "Hikari Atelier",
    season: "2026 Spring",
    category: "Apparel",
    channel: "Retail Partner",
    status: "active",
    reviewStatus: "in_review",
    priority: 4,
    assignee: "designer",
    reviewer: "reviewer",
    dueInDays: 5,
    ageDays: 14,
    assetCount: 6,
    heroReviewStatus: "approved",
    issueEvery: 0,
    palette: ["#0f766e", "#a78bfa", "#f0fdf4"],
    tags: ["localized", "eu", "retail"],
    scenario: "Same-group regional variant that should appear close to the lead campaign.",
  },
  {
    no: "PRO-2026-003",
    title: "Nocturne Outdoor Campaign",
    brand: "Northline Goods",
    season: "2026 Spring",
    category: "Outdoor",
    channel: "Marketplaces",
    status: "pending",
    reviewStatus: "blocked",
    priority: 5,
    assignee: "producer",
    reviewer: "reviewer",
    dueInDays: 1,
    ageDays: 13,
    assetCount: 7,
    heroReviewStatus: "needs_update",
    issueEvery: 3,
    palette: ["#0f172a", "#f97316", "#e0f2fe"],
    tags: ["night", "outdoor", "blocked"],
    scenario: "Blocked order with night-scene quality concerns and required review reasons.",
  },
  {
    no: "PRO-2026-004",
    title: "Nocturne Outdoor Campaign - Short Video",
    brand: "Northline Goods",
    season: "2026 Spring",
    category: "Video Thumbnail",
    channel: "Social Ads",
    status: "active",
    reviewStatus: "in_review",
    priority: 4,
    assignee: "producer",
    reviewer: "reviewer",
    dueInDays: 4,
    ageDays: 11,
    assetCount: 5,
    heroReviewStatus: "pending",
    issueEvery: 0,
    palette: ["#1d4ed8", "#f59e0b", "#eef2ff"],
    tags: ["social", "thumbnail", "relation"],
    scenario: "Related social creative linked to the outdoor master order.",
  },
  {
    no: "PRO-2026-005",
    title: "Ceramic Tableware Key Visual",
    brand: "Casa Nami",
    season: "2026 Summer",
    category: "Home Goods",
    channel: "Online Store",
    status: "active",
    reviewStatus: "reviewed",
    priority: 3,
    assignee: "designer",
    reviewer: "manager",
    dueInDays: -1,
    ageDays: 18,
    assetCount: 6,
    heroReviewStatus: "approved",
    issueEvery: 0,
    palette: ["#2563eb", "#facc15", "#f8fafc"],
    tags: ["approved", "tableware", "reference"],
    scenario: "Clean approved reference order used by several candidate links.",
  },
  {
    no: "PRO-2026-006",
    title: "Ceramic Tableware Detail Pack",
    brand: "Casa Nami",
    season: "2026 Summer",
    category: "Home Goods",
    channel: "Online Store",
    status: "active",
    reviewStatus: "in_review",
    priority: 3,
    assignee: "designer",
    reviewer: "reviewer",
    dueInDays: 7,
    ageDays: 10,
    assetCount: 9,
    heroReviewStatus: "approved",
    issueEvery: 5,
    palette: ["#0891b2", "#f43f5e", "#f0f9ff"],
    tags: ["detail", "packshot", "same-family"],
    scenario: "High-volume asset pack to make Asset Studio and pagination feel realistic.",
  },
  {
    no: "PRO-2026-007",
    title: "Kids Rainwear Characters",
    brand: "Little Arc",
    season: "2026 Rain",
    category: "Kids",
    channel: "Wholesale",
    status: "active",
    reviewStatus: "in_review",
    priority: 4,
    assignee: "designer",
    reviewer: "producer",
    dueInDays: 3,
    ageDays: 8,
    assetCount: 7,
    heroReviewStatus: "rejected",
    issueEvery: 2,
    palette: ["#7c3aed", "#22c55e", "#fef3c7"],
    tags: ["kids", "character", "rework"],
    scenario: "Rejected hero with comments and review drafts for Review Queue testing.",
  },
  {
    no: "PRO-2026-008",
    title: "Kids Rainwear Marketplace Variant",
    brand: "Little Arc",
    season: "2026 Rain",
    category: "Kids",
    channel: "Marketplaces",
    status: "pending",
    reviewStatus: "new",
    priority: 2,
    assignee: "producer",
    reviewer: "reviewer",
    dueInDays: 10,
    ageDays: 6,
    assetCount: 0,
    heroReviewStatus: "pending",
    issueEvery: 0,
    palette: ["#0284c7", "#84cc16", "#f8fafc"],
    tags: ["missing-assets", "marketplace"],
    scenario: "Intentional missing-assets order for summary cards and guard rails.",
  },
  {
    no: "PRO-2026-009",
    title: "Premium Candle Lifestyle Set",
    brand: "Aroma Lab",
    season: "2026 Holiday",
    category: "Beauty",
    channel: "Online Store",
    status: "completed",
    reviewStatus: "reviewed",
    priority: 2,
    assignee: "designer",
    reviewer: "manager",
    dueInDays: -5,
    ageDays: 25,
    assetCount: 5,
    heroReviewStatus: "approved",
    issueEvery: 0,
    palette: ["#be123c", "#fbbf24", "#fff7ed"],
    tags: ["holiday", "lifestyle", "approved"],
    scenario: "Completed order used for activity-log historical depth.",
  },
  {
    no: "PRO-2026-010",
    title: "Premium Candle Gift Box",
    brand: "Aroma Lab",
    season: "2026 Holiday",
    category: "Beauty",
    channel: "Retail Partner",
    status: "active",
    reviewStatus: "in_review",
    priority: 3,
    assignee: "producer",
    reviewer: "reviewer",
    dueInDays: 6,
    ageDays: 9,
    assetCount: 6,
    heroReviewStatus: "approved",
    issueEvery: 6,
    palette: ["#9333ea", "#06b6d4", "#faf5ff"],
    tags: ["gift-box", "retail", "reference"],
    scenario: "Referencing approved candle lifestyle assets while changing packaging copy.",
  },
  {
    no: "PRO-2026-011",
    title: "Trail Bottle Spec Refresh",
    brand: "Northline Goods",
    season: "2026 Summer",
    category: "Outdoor",
    channel: "Online Store",
    status: "active",
    reviewStatus: "blocked",
    priority: 5,
    assignee: "producer",
    reviewer: "reviewer",
    dueInDays: 0,
    ageDays: 7,
    assetCount: 4,
    heroReviewStatus: "needs_update",
    issueEvery: 2,
    palette: ["#16a34a", "#0ea5e9", "#ecfccb"],
    tags: ["copy-check", "blocked", "spec"],
    scenario: "Spec compliance blocker with dense audit-log events.",
  },
  {
    no: "PRO-2026-012",
    title: "Trail Bottle Marketplace Pack",
    brand: "Northline Goods",
    season: "2026 Summer",
    category: "Outdoor",
    channel: "Marketplaces",
    status: "active",
    reviewStatus: "in_review",
    priority: 4,
    assignee: "designer",
    reviewer: "reviewer",
    dueInDays: 8,
    ageDays: 5,
    assetCount: 10,
    heroReviewStatus: "approved",
    issueEvery: 4,
    palette: ["#15803d", "#4f46e5", "#f1f5f9"],
    tags: ["marketplace", "scale", "pack"],
    scenario: "Large marketplace pack for stress-testing list and review filtering.",
  },
  {
    no: "PRO-2026-013",
    title: "Studio Bag Color Expansion",
    brand: "Hikari Atelier",
    season: "2026 Fall",
    category: "Accessories",
    channel: "Online Store",
    status: "active",
    reviewStatus: "new",
    priority: 3,
    assignee: "designer",
    reviewer: "producer",
    dueInDays: 12,
    ageDays: 4,
    assetCount: 5,
    heroReviewStatus: "pending",
    issueEvery: 0,
    palette: ["#db2777", "#0f766e", "#fff1f2"],
    tags: ["colorways", "new", "accessories"],
    scenario: "Fresh order with mostly pending assets and candidate suggestions.",
  },
  {
    no: "PRO-2026-014",
    title: "Studio Bag Editorial Reference",
    brand: "Hikari Atelier",
    season: "2026 Fall",
    category: "Accessories",
    channel: "Lookbook",
    status: "completed",
    reviewStatus: "reviewed",
    priority: 1,
    assignee: "designer",
    reviewer: "manager",
    dueInDays: -9,
    ageDays: 30,
    assetCount: 4,
    heroReviewStatus: "approved",
    issueEvery: 0,
    palette: ["#334155", "#f97316", "#f8fafc"],
    tags: ["lookbook", "reference", "approved"],
    scenario: "Editorial reference that should appear as reference relation.",
  },
  {
    no: "PRO-2026-015",
    title: "Bento Box Retail Refresh",
    brand: "Casa Nami",
    season: "2026 Fall",
    category: "Home Goods",
    channel: "Retail Partner",
    status: "pending",
    reviewStatus: "in_review",
    priority: 4,
    assignee: "producer",
    reviewer: "reviewer",
    dueInDays: 4,
    ageDays: 6,
    assetCount: 6,
    heroReviewStatus: "approved",
    issueEvery: 3,
    palette: ["#ea580c", "#2563eb", "#fffbeb"],
    tags: ["retail", "home-goods", "refresh"],
    scenario: "Retail copy and image refresh tied to tableware campaign lineage.",
  },
  {
    no: "PRO-2026-016",
    title: "Bento Box Display Ads",
    brand: "Casa Nami",
    season: "2026 Fall",
    category: "Home Goods",
    channel: "Social Ads",
    status: "active",
    reviewStatus: "in_review",
    priority: 3,
    assignee: "designer",
    reviewer: "reviewer",
    dueInDays: 9,
    ageDays: 3,
    assetCount: 8,
    heroReviewStatus: "approved",
    issueEvery: 0,
    palette: ["#dc2626", "#65a30d", "#fef2f2"],
    tags: ["ads", "bento", "scale"],
    scenario: "Ad variant set with enough assets to exercise batch selection.",
  },
  {
    no: "PRO-2026-017",
    title: "Winter Knit Prelaunch",
    brand: "Little Arc",
    season: "2026 Winter",
    category: "Apparel",
    channel: "Online Store",
    status: "active",
    reviewStatus: "new",
    priority: 2,
    assignee: "designer",
    reviewer: "producer",
    dueInDays: 15,
    ageDays: 2,
    assetCount: 3,
    heroReviewStatus: "pending",
    issueEvery: 0,
    palette: ["#0891b2", "#c026d3", "#ecfeff"],
    tags: ["winter", "prelaunch"],
    scenario: "Early-stage order for new/review-start flows.",
  },
  {
    no: "PRO-2026-018",
    title: "Winter Knit Wholesale Set",
    brand: "Little Arc",
    season: "2026 Winter",
    category: "Apparel",
    channel: "Wholesale",
    status: "active",
    reviewStatus: "in_review",
    priority: 3,
    assignee: "producer",
    reviewer: "reviewer",
    dueInDays: 13,
    ageDays: 2,
    assetCount: 5,
    heroReviewStatus: "approved",
    issueEvery: 5,
    palette: ["#0369a1", "#f97316", "#f0f9ff"],
    tags: ["wholesale", "winter", "related"],
    scenario: "Wholesale sibling order linked to the prelaunch order.",
  },
]

const linkBlueprints = [
  ["PRO-2026-001", "PRO-2026-002", "same", "Aurora regional launch", 0.98, "Regional storefront variant"],
  ["PRO-2026-003", "PRO-2026-004", "relations", "Nocturne campaign system", 0.92, "Social thumbnail depends on master outdoor visuals"],
  ["PRO-2026-005", "PRO-2026-006", "same", "Casa Nami tableware", 0.96, "Detail pack belongs to the key visual order"],
  ["PRO-2026-007", "PRO-2026-008", "relations", "Little Arc rainwear", 0.88, "Marketplace variant is waiting for the rejected hero rework"],
  ["PRO-2026-009", "PRO-2026-010", "references", "Aroma Lab holiday", 0.81, "Gift box references approved candle lifestyle direction"],
  ["PRO-2026-011", "PRO-2026-012", "same", "Trail bottle refresh", 0.94, "Marketplace pack and spec refresh share SKU family"],
  ["PRO-2026-013", "PRO-2026-014", "references", "Studio bag editorial", 0.86, "Color expansion references approved editorial framing"],
  ["PRO-2026-015", "PRO-2026-016", "relations", "Bento retail ads", 0.9, "Display ads depend on retail refresh copy"],
  ["PRO-2026-017", "PRO-2026-018", "relations", "Winter knit launch", 0.83, "Wholesale set follows prelaunch image direction"],
  ["PRO-2026-001", "PRO-2026-013", "relations", "Hikari accessories/apparel", 0.72, "Same brand seasonal handoff"],
  ["PRO-2026-003", "PRO-2026-011", "references", "Northline outdoor", 0.78, "Bottle refresh reuses outdoor lighting rules"],
  ["PRO-2026-006", "PRO-2026-015", "references", "Casa Nami home goods", 0.76, "Bento retail refresh references tableware detail style"],
]

const candidateBlueprints = [
  ["PRO-2026-001", "PRO-2026-014", "references", "Brand/editorial language overlap with Hikari campaign", "medium", "pending"],
  ["PRO-2026-002", "PRO-2026-013", "relations", "Same brand and adjacent launch season", "high", "pending"],
  ["PRO-2026-003", "PRO-2026-012", "same", "Northline outdoor product line and shared marketplace needs", "high", "pending"],
  ["PRO-2026-004", "PRO-2026-010", "references", "Both use short social copy and thumbnail-safe composition", "low", "dismissed"],
  ["PRO-2026-005", "PRO-2026-015", "relations", "Casa Nami retail/home-goods family", "high", "accepted"],
  ["PRO-2026-007", "PRO-2026-017", "relations", "Little Arc seasonal apparel handoff", "medium", "pending"],
  ["PRO-2026-008", "PRO-2026-018", "relations", "Wholesale/marketplace variant pairing", "medium", "pending"],
  ["PRO-2026-009", "PRO-2026-014", "references", "Approved lifestyle framing may help editorial review", "low", "pending"],
  ["PRO-2026-011", "PRO-2026-003", "references", "Lighting/copy constraints detected from blocked orders", "medium", "rejected"],
  ["PRO-2026-016", "PRO-2026-005", "references", "Home-goods detail pack similarity", "medium", "pending"],
]

const savedViewBlueprints = [
  {
    scope: "order_list",
    name: "Portfolio review hotspots",
    filters: { status: ["blocked", "in_review"], priority: [4, 5], source: SEED_VERSION },
  },
  {
    scope: "order_list",
    name: "Approved references",
    filters: { reviewStatus: ["reviewed"], assetStatus: ["ready"], source: SEED_VERSION },
  },
  {
    scope: "asset_studio",
    name: "Needs metadata pass",
    filters: { reviewStatus: ["pending", "needs_update"], assetRole: ["detail", "lifestyle"], source: SEED_VERSION },
  },
  {
    scope: "activity_log",
    name: "Compliance trace",
    filters: { eventTypes: ["review", "comment", "link"], source: SEED_VERSION },
  },
]

const UNSPLASH_LICENSE = "Unsplash License"
const UNSPLASH_LICENSE_URL = "https://unsplash.com/license"
const PHOTO_QUERY = "auto=format&fit=crop&w=1600&h=1200&q=85"

function unsplashPhoto(id, photoId, title) {
  return {
    id,
    title,
    url: `https://images.unsplash.com/photo-${photoId}?${PHOTO_QUERY}`,
    license: UNSPLASH_LICENSE,
    licenseUrl: UNSPLASH_LICENSE_URL,
  }
}

// Editorial-grade commercial product photography curated from Unsplash.
// Each category mixes hero / detail / lifestyle / flat-lay shots so seeded
// orders get visual variety instead of repeating the same frame.
const realisticPhotoCatalog = {
  apparel: [
    unsplashPhoto("apparel-rack", "1523381294911-8d3cead13475", "Apparel studio rack"),
    unsplashPhoto("apparel-blank-tee", "1521572163474-6864f9cf17ab", "Blank tee lifestyle crop"),
    unsplashPhoto("apparel-flatlay", "1489987707025-afc232f7ea0f", "Folded knit flatlay"),
    unsplashPhoto("apparel-knit-closeup", "1515886657613-9f3515b0c78f", "Knit texture closeup"),
    unsplashPhoto("apparel-boutique-bag", "1483985988355-763728e1935b", "Boutique shopping editorial"),
    unsplashPhoto("apparel-folded-stack", "1551488831-00ddcb6c6bd3", "Folded shirt stack"),
  ],
  outdoor: [
    unsplashPhoto("outdoor-backpack", "1553062407-98eeb64c6a62", "Outdoor backpack still life"),
    unsplashPhoto("outdoor-trail-figure", "1501555088652-021faa106b9b", "Mountain trail figure"),
    unsplashPhoto("outdoor-landscape", "1517022812141-23620dba5c23", "Alpine landscape campaign"),
    unsplashPhoto("outdoor-forest", "1454496522488-7a8e488e8606", "Forest lifestyle scene"),
    unsplashPhoto("outdoor-campsite", "1504280390367-361c6d9f38f4", "Campsite gear flat-lay"),
    unsplashPhoto("outdoor-hiker", "1464822759023-fed622ff2c3b", "Hiker editorial portrait"),
  ],
  home: [
    unsplashPhoto("home-tableware", "1544787219-7f47ccb76574", "Tableware lifestyle setting"),
    unsplashPhoto("home-interior-styling", "1556228720-195a672e8a03", "Interior styling vignette"),
    unsplashPhoto("home-ceramic-vessels", "1556910103-1c02745aae4d", "Ceramic vessels arrangement"),
    unsplashPhoto("home-kitchen-flatlay", "1565538810643-b5bdb714032a", "Kitchen tools flat-lay"),
    unsplashPhoto("home-soft-textiles", "1567538096630-e0c55bd6374c", "Soft textiles still life"),
    unsplashPhoto("home-flat-lay-composition", "1594938298603-c8148c4dae35", "Composed flat-lay styling"),
  ],
  beauty: [
    unsplashPhoto("beauty-flatlay", "1596462502278-27bfdc403348", "Beauty product flatlay"),
    unsplashPhoto("beauty-skincare-bottles", "1571781926291-c477ebfd024b", "Skincare bottles arrangement"),
    unsplashPhoto("beauty-serum-still", "1620916566398-39f1143ab7be", "Serum still life on stone"),
    unsplashPhoto("beauty-glass-droppers", "1556228453-efd6c1ff04f6", "Glass dropper composition"),
    unsplashPhoto("beauty-perfume-bottle", "1559056199-641a0ac8b55e", "Perfume bottle close-up"),
  ],
  accessories: [
    unsplashPhoto("accessory-watch-book", "1523275335684-37898b6baf30", "Minimal watch on book"),
    unsplashPhoto("accessory-sunglasses", "1547949003-9792a18a2601", "Sunglasses still life"),
    unsplashPhoto("accessory-leather-wallet", "1599643477877-530eb83abc8e", "Leather wallet hero"),
    unsplashPhoto("accessory-jewelry-flat", "1622434641406-a158123450f9", "Jewelry editorial flat"),
  ],
  ad: [
    unsplashPhoto("ad-headphones-color", "1505740420928-5e560c06d30e", "Color-background headphones"),
    unsplashPhoto("ad-editorial-bag", "1483985988355-763728e1935b", "Editorial bag campaign"),
    unsplashPhoto("ad-vibrant-tabletop", "1542838132-92c53300491e", "Vibrant tabletop hero"),
    unsplashPhoto("ad-soft-light-portrait", "1490481651871-ab68de25d43d", "Soft-light portrait ad"),
    unsplashPhoto("ad-color-block", "1556909114-f6e7ad7d3136", "Color-block composition"),
  ],
}

function stableUuid(label) {
  const hex = createHash("sha1").update(`order-image-asset-manager:${label}`).digest("hex")
  const variant = ((Number.parseInt(hex[16], 16) & 0x3) | 0x8).toString(16)
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-4${hex.slice(13, 16)}-${variant}${hex.slice(17, 20)}-${hex.slice(20, 32)}`
}

function assertNoError(result, context) {
  if (result.error) {
    throw new Error(`${context}: ${result.error.message}`)
  }
  return result.data
}

function daysFromNow(days, hourOffset = 0) {
  const ms = (days * 24 + hourOffset) * 60 * 60 * 1000
  return new Date(Date.now() + ms).toISOString()
}

function daysAgo(days, hourOffset = 0) {
  return daysFromNow(-days, -hourOffset)
}

function chunk(values, size = 100) {
  const chunks = []
  for (let index = 0; index < values.length; index += size) {
    chunks.push(values.slice(index, index + size))
  }
  return chunks
}

function escapeXml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
}

function asTag(value) {
  return value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
}

function getTeamEmail(key) {
  if (!demoEmail) return `portfolio.demo+${key}@example.com`
  const [local, domain] = demoEmail.split("@")
  if (!local || !domain) return `portfolio.demo+${key}@example.com`
  return `${local.replace(/\+.*$/, "")}+seed-${key}@${domain}`
}

async function listAllAuthUsers() {
  const users = []
  const perPage = 100
  for (let page = 1; page < 100; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage })
    if (error) throw error
    users.push(...data.users)
    if (data.users.length < perPage) return users
  }
  return users
}

async function upsertAuthUser({ email, password, name }) {
  const authUsers = await listAllAuthUsers()
  const existing = authUsers.find((user) => user.email?.toLowerCase() === email.toLowerCase())
  const attributes = {
    email_confirm: true,
    user_metadata: { name, seeded_by: SEED_VERSION },
  }

  if (existing) {
    const { data, error } = await supabase.auth.admin.updateUserById(existing.id, {
      ...attributes,
      password: password ?? randomUUID(),
    })
    if (error) throw error
    return data.user
  }

  const { data, error } = await supabase.auth.admin.createUser({
    email,
    password: password ?? randomUUID(),
    ...attributes,
  })
  if (error) throw error
  return data.user
}

async function ensureBucket() {
  const { error } = await supabase.storage.getBucket(BUCKET)
  if (!error) return

  const create = await supabase.storage.createBucket(BUCKET, {
    public: false,
    fileSizeLimit: 10 * 1024 * 1024,
    allowedMimeTypes: ["image/png", "image/jpeg", "image/webp", "image/gif", "image/svg+xml"],
  })
  if (create.error && !/already exists/i.test(create.error.message)) {
    throw new Error(`Create storage bucket: ${create.error.message}`)
  }
}

async function ensureDemoWorkspace() {
  assertNoError(
    await supabase.from("tenants").upsert({
      id: demoTenantId,
      slug: "portfolio-demo",
      name: "Portfolio Demo Workspace",
      mode: "normal",
      is_demo: true,
      demo_limits: {
        upload_per_day: 5,
        upload_bytes_per_day: 20 * 1024 * 1024,
        upload_file_bytes: 3 * 1024 * 1024,
        review_per_day: 50,
        link_mutation_per_day: 30,
        candidate_mutation_per_day: 30,
        asset_metadata_per_day: 50,
        hero_mutation_per_day: 20,
        order_mutation_per_day: 3,
        asset_delete_per_day: 0,
        export_per_day: 20,
      },
      metadata: { ...seedMetadata, reset_policy: "daily" },
    }),
    "Upsert demo tenant",
  )

  const team = {}
  const mainUser =
    demoEmail && demoPassword
      ? await upsertAuthUser({ email: demoEmail, password: demoPassword, name: "Portfolio Demo" })
      : null

  for (const member of teamBlueprints) {
    const email = member.key === "manager" && demoEmail ? demoEmail : getTeamEmail(member.key)
    const user =
      member.key === "manager" && mainUser
        ? mainUser
        : await upsertAuthUser({ email, password: undefined, name: member.name })

    team[member.key] = {
      ...member,
      id: user.id,
      email,
    }
  }

  const profiles = Object.values(team).map((member) => ({
    id: member.id,
    email: member.email,
    display_name: member.name,
    role: member.role,
    locale: member.locale,
    tenant_id: demoTenantId,
    is_demo_user: true,
    is_active: true,
  }))
  assertNoError(await supabase.from("profiles").upsert(profiles, { onConflict: "id" }), "Upsert demo profiles")

  const members = Object.values(team).map((member) => ({
    tenant_id: demoTenantId,
    user_id: member.id,
    role: member.role,
    is_active: true,
  }))
  assertNoError(
    await supabase.from("tenant_members").upsert(members, { onConflict: "tenant_id,user_id" }),
    "Upsert demo tenant members",
  )

  return team
}

async function selectSeedOrders() {
  const { data, error } = await supabase
    .from("orders")
    .select("id, order_no")
    .eq("tenant_id", demoTenantId)
    .like("order_no", `${ORDER_PREFIX}%`)
  if (error) throw error
  return data ?? []
}

async function removeStorageObjects(paths) {
  const uniquePaths = [...new Set(paths.filter(Boolean))]
  for (const batch of chunk(uniquePaths, 100)) {
    const { error } = await supabase.storage.from(BUCKET).remove(batch)
    if (error && !/not found/i.test(error.message)) {
      throw new Error(`Remove storage objects: ${error.message}`)
    }
  }
}

async function deleteByIds(table, column, ids) {
  if (ids.length === 0) return
  for (const batch of chunk(ids, 100)) {
    const { error } = await supabase.from(table).delete().in(column, batch)
    if (error) throw new Error(`Delete ${table}.${column}: ${error.message}`)
  }
}

async function cleanPreviousSeed() {
  const seedOrders = await selectSeedOrders()
  const orderIds = seedOrders.map((order) => order.id)
  if (orderIds.length === 0) return { orders: 0, storageObjects: 0 }

  const { data: assets, error: assetError } = await supabase
    .from("image_assets")
    .select("id, storage_path")
    .in("order_id", orderIds)
  if (assetError) throw assetError

  await removeStorageObjects((assets ?? []).map((asset) => asset.storage_path))

  const savedViewNames = savedViewBlueprints.map((view) => view.name)
  const { error: savedViewError } = await supabase.from("saved_views").delete().in("name", savedViewNames)
  if (savedViewError) throw new Error(`Delete saved_views: ${savedViewError.message}`)

  await deleteByIds("notifications", "order_id", orderIds)
  await deleteByIds("comments", "order_id", orderIds)
  await deleteByIds("review_drafts", "order_id", orderIds)
  await deleteByIds("asset_reviews", "order_id", orderIds)
  await deleteByIds("candidates", "source_order_id", orderIds)
  await deleteByIds("candidates", "target_order_id", orderIds)
  await deleteByIds("order_links", "source_order_id", orderIds)
  await deleteByIds("order_links", "target_order_id", orderIds)
  await deleteByIds("audit_logs", "order_id", orderIds)
  await deleteByIds("image_assets", "order_id", orderIds)
  await deleteByIds("orders", "id", orderIds)

  return { orders: orderIds.length, storageObjects: assets?.length ?? 0 }
}

function assetStatusFor(order, index) {
  if (index === 0) return order.heroReviewStatus
  if (order.issueEvery > 0 && index % order.issueEvery === 0) {
    return index % 2 === 0 ? "needs_update" : "rejected"
  }
  if (order.reviewStatus === "reviewed") return "approved"
  if (index % 5 === 0) return "approved"
  return "pending"
}

function assetRoleFor(index) {
  return ["hero", "detail", "lifestyle", "reference", "detail", "lifestyle", "reference", "detail", "lifestyle", "reference"][
    index
  ]
}

function statusColors(reviewStatus) {
  if (reviewStatus === "approved") return { fill: "#dcfce7", text: "#166534", stroke: "#86efac" }
  if (reviewStatus === "needs_update") return { fill: "#ffedd5", text: "#9a3412", stroke: "#fdba74" }
  if (reviewStatus === "rejected") return { fill: "#fee2e2", text: "#991b1b", stroke: "#fca5a5" }
  return { fill: "#eef2ff", text: "#3730a3", stroke: "#c7d2fe" }
}

function seededNumber(seed, start, length, min, max) {
  const span = max - min + 1
  return min + (Number.parseInt(seed.slice(start, start + length), 16) % span)
}

function campaignKind(order) {
  const label = `${order.category} ${order.title}`.toLowerCase()
  if (label.includes("outdoor") || label.includes("trail")) return "outdoor"
  if (label.includes("home") || label.includes("ceramic") || label.includes("bento")) return "home"
  if (label.includes("beauty") || label.includes("candle")) return "beauty"
  if (label.includes("kids") || label.includes("rainwear") || label.includes("knit")) return "apparel"
  if (label.includes("accessories") || label.includes("bag")) return "accessories"
  if (label.includes("video") || label.includes("ads")) return "ad"
  return "apparel"
}

function renderSceneBackdrop(kind, primary, accent, paper, seed) {
  if (kind === "outdoor") {
    const sunX = seededNumber(seed, 0, 2, 520, 650)
    return `
      <rect x="0" y="0" width="760" height="580" rx="34" fill="#e0f2fe"/>
      <path d="M0 355 L152 214 L258 318 L430 146 L760 372 L760 580 L0 580Z" fill="${primary}" opacity="0.22"/>
      <path d="M0 423 C118 344 214 454 350 352 C492 244 560 402 760 306 L760 580 L0 580Z" fill="${accent}" opacity="0.35"/>
      <path d="M0 470 C132 426 220 506 356 452 C514 388 594 500 760 438 L760 580 L0 580Z" fill="#0f172a" opacity="0.11"/>
      <circle cx="${sunX}" cy="126" r="58" fill="#fef3c7"/>
      <path d="M84 505 C182 468 316 506 424 478 C536 448 650 462 724 424" fill="none" stroke="#ffffff" stroke-opacity="0.58" stroke-width="8"/>
    `
  }

  if (kind === "home") {
    return `
      <rect x="0" y="0" width="760" height="580" rx="34" fill="${paper}"/>
      <rect x="56" y="100" width="648" height="338" rx="42" fill="#ffffff" stroke="#e2e8f0" stroke-width="4"/>
      <rect x="56" y="406" width="648" height="96" rx="36" fill="${primary}" opacity="0.1"/>
      <circle cx="254" cy="282" r="112" fill="#ffffff" stroke="${primary}" stroke-width="18"/>
      <circle cx="254" cy="282" r="52" fill="${accent}" opacity="0.24"/>
      <circle cx="444" cy="276" r="94" fill="#ffffff" stroke="${accent}" stroke-width="16"/>
      <rect x="478" y="190" width="118" height="172" rx="36" fill="${primary}" opacity="0.86"/>
      <path d="M92 454 C214 420 312 486 438 444 C538 410 624 420 694 384" fill="none" stroke="#ffffff" stroke-opacity="0.78" stroke-width="10"/>
    `
  }

  if (kind === "beauty") {
    return `
      <rect x="0" y="0" width="760" height="580" rx="34" fill="#fff7ed"/>
      <circle cx="156" cy="128" r="130" fill="${accent}" opacity="0.16"/>
      <circle cx="638" cy="396" r="170" fill="${primary}" opacity="0.12"/>
      <rect x="140" y="140" width="210" height="304" rx="36" fill="#ffffff" stroke="#fed7aa" stroke-width="4"/>
      <rect x="176" y="104" width="138" height="64" rx="24" fill="${primary}"/>
      <rect x="430" y="174" width="172" height="264" rx="22" fill="${primary}" opacity="0.92"/>
      <rect x="462" y="214" width="108" height="76" rx="18" fill="#ffffff" opacity="0.24"/>
      <path d="M516 174 L516 438" stroke="#ffffff" stroke-opacity="0.32" stroke-width="4"/>
      <path d="M430 302 L602 302" stroke="#ffffff" stroke-opacity="0.32" stroke-width="4"/>
      <ellipse cx="246" cy="458" rx="138" ry="24" fill="#0f172a" opacity="0.08"/>
      <ellipse cx="516" cy="452" rx="116" ry="22" fill="#0f172a" opacity="0.10"/>
    `
  }

  if (kind === "accessories") {
    return `
      <rect x="0" y="0" width="760" height="580" rx="34" fill="#f8fafc"/>
      <rect x="76" y="72" width="608" height="436" rx="38" fill="${paper}" stroke="#e2e8f0" stroke-width="4"/>
      <path d="M260 218 C266 130 494 130 500 218" fill="none" stroke="${primary}" stroke-width="26" stroke-linecap="round"/>
      <rect x="202" y="202" width="356" height="248" rx="52" fill="${primary}" opacity="0.94"/>
      <rect x="250" y="254" width="260" height="72" rx="24" fill="#ffffff" opacity="0.18"/>
      <path d="M202 386 C288 338 410 450 558 354 L558 450 L202 450Z" fill="#0f172a" opacity="0.08"/>
      <circle cx="244" cy="232" r="16" fill="#ffffff" opacity="0.72"/>
      <circle cx="516" cy="232" r="16" fill="#ffffff" opacity="0.72"/>
      <rect x="106" y="116" width="120" height="160" rx="26" fill="${accent}" opacity="0.18"/>
      <rect x="540" y="344" width="110" height="112" rx="24" fill="${accent}" opacity="0.22"/>
    `
  }

  if (kind === "ad") {
    return `
      <rect x="0" y="0" width="760" height="580" rx="34" fill="#f8fafc"/>
      <rect x="78" y="70" width="262" height="438" rx="36" fill="${primary}" opacity="0.95"/>
      <rect x="420" y="70" width="262" height="438" rx="36" fill="#ffffff" stroke="#e2e8f0" stroke-width="4"/>
      <rect x="112" y="112" width="194" height="230" rx="30" fill="#ffffff" opacity="0.18"/>
      <circle cx="210" cy="226" r="68" fill="${accent}" opacity="0.78"/>
      <rect x="112" y="372" width="168" height="24" rx="12" fill="#ffffff" opacity="0.7"/>
      <rect x="112" y="414" width="118" height="20" rx="10" fill="#ffffff" opacity="0.42"/>
      <rect x="454" y="112" width="194" height="230" rx="30" fill="${accent}" opacity="0.18"/>
      <path d="M470 310 C522 250 594 356 648 286 L648 342 L470 342Z" fill="${primary}" opacity="0.28"/>
      <rect x="454" y="372" width="168" height="24" rx="12" fill="${primary}" opacity="0.8"/>
      <rect x="454" y="414" width="118" height="20" rx="10" fill="${primary}" opacity="0.26"/>
    `
  }

  return `
    <rect x="0" y="0" width="760" height="580" rx="34" fill="${paper}"/>
    <rect x="90" y="78" width="580" height="424" rx="42" fill="#ffffff" stroke="#e2e8f0" stroke-width="4"/>
    <path d="M306 148 C334 108 426 108 454 148 L508 232 L464 264 L432 220 L432 440 L328 440 L328 220 L296 264 L252 232Z" fill="${primary}" opacity="0.92"/>
    <path d="M328 318 C374 284 412 358 464 310 L464 440 L328 440Z" fill="#ffffff" opacity="0.14"/>
    <rect x="126" y="136" width="146" height="220" rx="34" fill="${accent}" opacity="0.16"/>
    <rect x="488" y="304" width="142" height="148" rx="32" fill="${accent}" opacity="0.22"/>
    <path d="M126 424 C222 386 298 472 404 426 C510 380 574 432 648 386" fill="none" stroke="${primary}" stroke-opacity="0.22" stroke-width="12"/>
  `
}

function renderRoleOverlay(role, reviewStatus, primary, accent) {
  if (role === "detail") {
    return `
      <g opacity="0.96">
        <line x1="192" y1="142" x2="418" y2="142" stroke="${primary}" stroke-width="4" stroke-dasharray="12 10"/>
        <line x1="192" y1="142" x2="192" y2="368" stroke="${primary}" stroke-width="4" stroke-dasharray="12 10"/>
        <circle cx="192" cy="142" r="12" fill="#ffffff" stroke="${primary}" stroke-width="5"/>
        <rect x="438" y="102" width="198" height="74" rx="22" fill="#ffffff" stroke="${primary}" stroke-width="3"/>
        <text x="462" y="147" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="800" fill="#0f172a">detail crop</text>
      </g>
    `
  }

  if (role === "lifestyle") {
    return `
      <g opacity="0.94">
        <rect x="80" y="88" width="168" height="52" rx="26" fill="#ffffff" fill-opacity="0.88"/>
        <circle cx="116" cy="114" r="14" fill="${accent}"/>
        <text x="144" y="122" font-family="Inter, Arial, sans-serif" font-size="20" font-weight="800" fill="#0f172a">lifestyle set</text>
        <rect x="526" y="410" width="138" height="48" rx="24" fill="${primary}" fill-opacity="0.9"/>
        <text x="595" y="442" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="800" fill="#ffffff">social safe</text>
      </g>
    `
  }

  if (role === "reference") {
    return `
      <g opacity="0.96">
        <rect x="72" y="74" width="172" height="128" rx="24" fill="#ffffff" stroke="#e2e8f0" stroke-width="4"/>
        <rect x="108" y="108" width="100" height="58" rx="16" fill="${primary}" opacity="0.32"/>
        <rect x="516" y="350" width="168" height="120" rx="24" fill="#ffffff" stroke="#e2e8f0" stroke-width="4"/>
        <rect x="548" y="384" width="104" height="52" rx="14" fill="${accent}" opacity="0.38"/>
        <line x1="244" y1="138" x2="516" y2="392" stroke="#64748b" stroke-width="4" stroke-dasharray="10 10"/>
      </g>
    `
  }

  return `
    <g opacity="${reviewStatus === "rejected" ? "0.74" : "0.96"}">
      <rect x="72" y="72" width="228" height="64" rx="32" fill="#ffffff" fill-opacity="0.88"/>
      <text x="102" y="113" font-family="Inter, Arial, sans-serif" font-size="23" font-weight="900" fill="#0f172a">key visual</text>
      <path d="M588 84 L644 138 L588 192 L532 138Z" fill="${accent}" opacity="0.86"/>
    </g>
  `
}

function renderSyntheticSvg({ order, asset, index, role, reviewStatus }) {
  const [primary, accent, paper] = order.palette
  const escapedTitle = escapeXml(order.title)
  const escapedNo = escapeXml(order.no)
  const escapedRole = escapeXml(role.toUpperCase())
  const escapedStatus = escapeXml(reviewStatus.replace("_", " ").toUpperCase())
  const seed = createHash("sha1").update(asset.id).digest("hex")
  const kind = campaignKind(order)
  const stripeOffset = seededNumber(seed, 0, 2, 0, 80)
  const circleX = seededNumber(seed, 2, 2, 220, 470)
  const circleY = seededNumber(seed, 4, 2, 140, 360)
  const badge = statusColors(reviewStatus)
  const scene = renderSceneBackdrop(kind, primary, accent, paper, seed)
  const overlay = renderRoleOverlay(role, reviewStatus, primary, accent)
  const qualityScore = reviewStatus === "approved" ? 96 : reviewStatus === "pending" ? 72 : reviewStatus === "needs_update" ? 64 : 38
  const reviewBar = Math.max(36, qualityScore * 2.62)

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="1400" height="1000" viewBox="0 0 1400 1000" role="img" aria-label="${escapedNo} ${escapedTitle}">
  <defs>
    <linearGradient id="bg" x1="0" x2="1" y1="0" y2="1">
      <stop offset="0%" stop-color="${paper}"/>
      <stop offset="58%" stop-color="#ffffff"/>
      <stop offset="100%" stop-color="${accent}" stop-opacity="0.2"/>
    </linearGradient>
    <pattern id="grid" width="72" height="72" patternUnits="userSpaceOnUse" patternTransform="translate(${stripeOffset} 0)">
      <path d="M 72 0 L 0 0 0 72" fill="none" stroke="#0f172a" stroke-opacity="0.07" stroke-width="2"/>
    </pattern>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="24" stdDeviation="28" flood-color="#0f172a" flood-opacity="0.18"/>
    </filter>
    <filter id="soft" x="-10%" y="-10%" width="120%" height="120%">
      <feDropShadow dx="0" dy="12" stdDeviation="18" flood-color="#0f172a" flood-opacity="0.12"/>
    </filter>
  </defs>
  <rect width="1400" height="1000" rx="0" fill="url(#bg)"/>
  <rect width="1400" height="1000" fill="url(#grid)"/>
  <circle cx="${circleX}" cy="${circleY}" r="180" fill="${primary}" opacity="0.10"/>
  <circle cx="${circleX + 590}" cy="${circleY + 230}" r="230" fill="${accent}" opacity="0.14"/>
  <rect x="86" y="70" width="1228" height="860" rx="46" fill="#ffffff" opacity="0.94" filter="url(#shadow)"/>
  <rect x="130" y="112" width="1140" height="104" rx="28" fill="${primary}" opacity="0.08"/>
  <text x="168" y="160" font-family="Inter, Arial, sans-serif" font-size="30" font-weight="900" fill="#0f172a">${escapedNo}</text>
  <text x="168" y="195" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="700" fill="#334155">${escapedTitle}</text>
  <rect x="1034" y="136" width="188" height="56" rx="28" fill="${badge.fill}" stroke="${badge.stroke}" stroke-width="2"/>
  <text x="1128" y="172" text-anchor="middle" font-family="Inter, Arial, sans-serif" font-size="20" font-weight="900" fill="${badge.text}">${escapedStatus}</text>

  <g transform="translate(130 250)" filter="url(#soft)">
    ${scene}
    ${overlay}
    <rect x="36" y="500" width="688" height="48" rx="24" fill="#ffffff" fill-opacity="0.88"/>
    <text x="68" y="532" font-family="Inter, Arial, sans-serif" font-size="20" font-weight="900" fill="#0f172a">${escapedRole} ASSET ${index + 1}</text>
    <text x="692" y="532" text-anchor="end" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="800" fill="#64748b">${escapeXml(kind.toUpperCase())}</text>
  </g>

  <g transform="translate(936 250)">
    <rect x="0" y="0" width="334" height="580" rx="30" fill="#f8fafc" stroke="#e2e8f0" stroke-width="3"/>
    <text x="30" y="52" font-family="Inter, Arial, sans-serif" font-size="24" font-weight="900" fill="#0f172a">Asset brief</text>
    <rect x="30" y="82" width="274" height="70" rx="20" fill="#ffffff" stroke="#e2e8f0"/>
    <text x="54" y="112" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="800" fill="#64748b">BRAND</text>
    <text x="54" y="136" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="900" fill="#0f172a">${escapeXml(order.brand)}</text>
    <rect x="30" y="170" width="274" height="70" rx="20" fill="#ffffff" stroke="#e2e8f0"/>
    <text x="54" y="200" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="800" fill="#64748b">CHANNEL</text>
    <text x="54" y="224" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="900" fill="#0f172a">${escapeXml(order.channel)}</text>
    <rect x="30" y="258" width="274" height="70" rx="20" fill="#ffffff" stroke="#e2e8f0"/>
    <text x="54" y="288" font-family="Inter, Arial, sans-serif" font-size="16" font-weight="800" fill="#64748b">SEASON</text>
    <text x="54" y="312" font-family="Inter, Arial, sans-serif" font-size="22" font-weight="900" fill="#0f172a">${escapeXml(order.season)}</text>
    <text x="30" y="374" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="900" fill="#0f172a">Palette</text>
    <rect x="30" y="394" width="72" height="54" rx="18" fill="${primary}"/>
    <rect x="116" y="394" width="72" height="54" rx="18" fill="${accent}"/>
    <rect x="202" y="394" width="72" height="54" rx="18" fill="${paper}" stroke="#cbd5e1"/>
    <text x="30" y="492" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="900" fill="#0f172a">Review readiness</text>
    <rect x="30" y="512" width="274" height="20" rx="10" fill="#e2e8f0"/>
    <rect x="30" y="512" width="${reviewBar}" height="20" rx="10" fill="${primary}"/>
    <text x="304" y="558" text-anchor="end" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="900" fill="${badge.text}">${qualityScore}%</text>
  </g>

  <g transform="translate(130 858)">
    <rect x="0" y="0" width="1140" height="44" rx="22" fill="#f8fafc" stroke="#e2e8f0"/>
    <text x="28" y="29" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="800" fill="#475569">Synthetic portfolio asset</text>
    <text x="1112" y="29" text-anchor="end" font-family="Inter, Arial, sans-serif" font-size="18" font-weight="800" fill="#64748b">${escapeXml(asset.filename)}</text>
  </g>
</svg>`
}

function buildOrders(team) {
  return orderBlueprints.map((order) => {
    const id = stableUuid(`order:${order.no}`)
    const createdAt = daysAgo(order.ageDays)
    const reviewedAt = order.reviewStatus === "reviewed" ? daysAgo(Math.max(1, Math.floor(order.ageDays / 3))) : null
    return {
      id,
      order_no: order.no,
      title: order.title,
      status: order.status,
      asset_status: "missing",
      review_status: order.reviewStatus,
      assignee_id: team[order.assignee]?.id ?? team.manager.id,
      reviewer_id: team[order.reviewer]?.id ?? team.reviewer.id,
      priority: order.priority,
      brand: order.brand,
      season: order.season,
      category: order.category,
      channel: order.channel,
      due_at: daysFromNow(order.dueInDays),
      reviewed_by: reviewedAt ? team[order.reviewer]?.id ?? team.reviewer.id : null,
      reviewed_at: reviewedAt,
      created_at: createdAt,
      updated_at: daysAgo(Math.max(0.2, order.ageDays / 4)),
      tenant_id: demoTenantId,
      metadata: {
        ...seedMetadata,
        scenario: order.scenario,
        tags: order.tags,
        source_kind: "synthetic-business-demo",
      },
    }
  })
}

function buildAssets(team, ordersByNo) {
  const assets = []
  for (const order of orderBlueprints) {
    const orderRow = ordersByNo.get(order.no)
    for (let index = 0; index < order.assetCount; index += 1) {
      const role = assetRoleFor(index)
      const reviewStatus = assetStatusFor(order, index)
      const id = stableUuid(`asset:${order.no}:${index + 1}`)
      const filename = `${order.no.toLowerCase()}_${role}_${String(index + 1).padStart(2, "0")}.png`
      const uploadedAt = daysAgo(Math.max(0.1, order.ageDays - index * 0.38))
      assets.push({
        id,
        order_id: orderRow.id,
        storage_path: `professional-demo/${order.no}/${filename}`,
        filename,
        tags: [...new Set([...order.tags.map(asTag), role, reviewStatus, asTag(order.brand)])],
        note:
          reviewStatus === "needs_update"
            ? "Needs copy/metadata alignment before final approval."
            : reviewStatus === "rejected"
              ? "Rejected in seed data to exercise review reason and comment flows."
              : `${role} asset generated for professional portfolio demo.`,
        uploaded_at: uploadedAt,
        asset_role: role,
        review_status: reviewStatus,
        is_hero: index === 0 && role === "hero",
        uploaded_by: team[order.assignee]?.id ?? team.designer.id,
        reviewed_by: reviewStatus === "pending" ? null : team[order.reviewer]?.id ?? team.reviewer.id,
        reviewed_at:
          reviewStatus === "pending" ? null : daysAgo(Math.max(0.05, order.ageDays - index * 0.2 - 1)),
        file_size_bytes: 1,
        mime_type: "image/png",
        width: 1600,
        height: 1200,
        metadata: {
          ...seedMetadata,
          license: "Unsplash License",
          role,
          review_status: reviewStatus,
          order_no: order.no,
          realistic_png: true,
          visual_seed: createHash("sha1").update(id).digest("hex").slice(0, 12),
        },
      })
    }
  }
  return assets
}

function chooseRealisticPhotoSource(order, assetIndex) {
  const kind = campaignKind(order)
  const catalog = realisticPhotoCatalog[kind] ?? realisticPhotoCatalog.ad
  return catalog[assetIndex % catalog.length]
}

async function downloadRealisticPng({ order, assetIndex }) {
  if (!useRealisticAssets) return null

  const source = chooseRealisticPhotoSource(order, assetIndex)
  if (remotePngCache.has(source.id)) {
    return remotePngCache.get(source.id)
  }

  const tempDir = mkdtempSync(resolve(tmpdir(), "oia-demo-asset-"))
  try {
    const response = await fetch(source.url)
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`)
    }

    const sourceBytes = Buffer.from(await response.arrayBuffer())
    const inputPath = resolve(tempDir, `${source.id}.jpg`)
    const outputPath = resolve(tempDir, `${source.id}.png`)
    writeFileSync(inputPath, sourceBytes)

    const conversion = spawnSync("sips", ["-s", "format", "png", inputPath, "--out", outputPath], {
      encoding: "utf8",
    })
    if (conversion.status !== 0) {
      throw new Error(conversion.stderr || conversion.stdout || "sips conversion failed")
    }

    const pngBytes = readFileSync(outputPath)
    const result = {
      bytes: pngBytes,
      source,
      fileSizeBytes: statSync(outputPath).size,
      width: 1600,
      height: 1200,
      mimeType: "image/png",
    }
    remotePngCache.set(source.id, result)
    return result
  } finally {
    rmSync(tempDir, { recursive: true, force: true })
  }
}

function buildSvgFallbackAsset({ order, asset, index }) {
  const svg = renderSyntheticSvg({
    order,
    asset,
    index,
    role: asset.asset_role,
    reviewStatus: asset.review_status,
  })
  const bytes = Buffer.from(svg, "utf8")
  return {
    bytes,
    source: null,
    fileSizeBytes: bytes.byteLength,
    width: 1600,
    height: 1200,
    mimeType: "image/svg+xml",
  }
}

async function uploadAssets(assets) {
  for (const [index, asset] of assets.entries()) {
    const order = orderBlueprints.find((item) => item.no === asset.metadata.order_no)
    let assetFile
    try {
      assetFile = await downloadRealisticPng({ order, assetIndex: index })
    } catch (error) {
      console.warn(`Falling back to SVG for ${asset.filename}: ${error.message}`)
      assetFile = null
    }
    assetFile ??= buildSvgFallbackAsset({ order, asset, index: index % 10 })

    const extension = assetFile.mimeType === "image/png" ? ".png" : ".svg"
    asset.filename = asset.filename.replace(/\.[^.]+$/, extension)
    asset.storage_path = asset.storage_path.replace(/\.[^.]+$/, extension)
    asset.file_size_bytes = assetFile.fileSizeBytes
    asset.mime_type = assetFile.mimeType
    asset.width = assetFile.width
    asset.height = assetFile.height
    asset.metadata = {
      ...asset.metadata,
      license: assetFile.source?.license ?? "synthetic-generated",
      license_url: assetFile.source?.licenseUrl ?? null,
      source_url: assetFile.source?.url ?? null,
      source_title: assetFile.source?.title ?? "Synthetic portfolio SVG fallback",
      visual_source: assetFile.source ? "unsplash-realistic-png" : "synthetic-svg-fallback",
      realistic_png: Boolean(assetFile.source),
    }

    const { error } = await supabase.storage.from(BUCKET).upload(asset.storage_path, assetFile.bytes, {
      contentType: asset.mime_type,
      cacheControl: "3600",
      upsert: true,
    })
    if (error) throw new Error(`Upload ${asset.storage_path}: ${error.message}`)
  }
}

function buildReviews(team, assets) {
  return assets
    .filter((asset) => asset.review_status !== "pending")
    .map((asset) => {
      const judgment =
        asset.review_status === "approved"
          ? "approved"
          : asset.review_status === "needs_update"
            ? "needs_update"
            : "rejected"
      return {
        id: stableUuid(`review:${asset.id}`),
        asset_id: asset.id,
        order_id: asset.order_id,
        reviewer_id: asset.reviewed_by ?? team.reviewer.id,
        judgment,
        reason_id: null,
        reason_text:
          judgment === "approved"
            ? null
            : judgment === "needs_update"
              ? "Metadata and crop need another pass before launch."
              : "Hero image direction does not match the approved order context.",
        comment_text:
          judgment === "approved"
            ? "Approved for the portfolio seed set."
            : "Please check brand context, tags, and related order notes.",
        asset_snapshot: {
          filename: asset.filename,
          role: asset.asset_role,
          review_status: asset.review_status,
          seed_version: SEED_VERSION,
        },
        created_at: asset.reviewed_at ?? daysAgo(1),
      }
    })
}

function buildLinks(team, ordersByNo) {
  return linkBlueprints.map(([sourceNo, targetNo, linkType, groupName, confidence, note]) => ({
    id: stableUuid(`link:${sourceNo}:${targetNo}:${linkType}`),
    source_order_id: ordersByNo.get(sourceNo).id,
    target_order_id: ordersByNo.get(targetNo).id,
    link_type: linkType,
    group_name: groupName,
    created_by: team.manager.id,
    source: "manual",
    confidence,
    note,
    created_at: daysAgo(4 + (sourceNo.charCodeAt(sourceNo.length - 1) % 8)),
    metadata: {
      ...seedMetadata,
      source_order_no: sourceNo,
      target_order_no: targetNo,
    },
  }))
}

function buildCandidates(team, ordersByNo) {
  return candidateBlueprints.map(([sourceNo, targetNo, suggestedColumn, reason, confidence, status]) => ({
    id: stableUuid(`candidate:${sourceNo}:${targetNo}`),
    source_order_id: ordersByNo.get(sourceNo).id,
    target_order_id: ordersByNo.get(targetNo).id,
    reason,
    confidence,
    suggested_column: suggestedColumn,
    status,
    resolved_by: status === "pending" ? null : team.manager.id,
    resolved_at: status === "pending" ? null : daysAgo(2),
    model_version: "portfolio-seed-rules-v1",
    created_at: daysAgo(3 + (targetNo.charCodeAt(targetNo.length - 1) % 5)),
    metadata: {
      ...seedMetadata,
      source_order_no: sourceNo,
      target_order_no: targetNo,
      explanation: "Synthetic candidate produced to exercise relation-map decision flows.",
    },
  }))
}

// Rotating mention copy so the notification feed reads like real teammates,
// not eight copies of the same sentence.
const SUMMARY_COMMENT_TEMPLATES = [
  (m, o) => `${m.name}, please confirm the ${o.channel} crop before the next review pass.`,
  (m, o) => `${m.name}, the hero on ${o.no} still needs a tag cleanup — can you take a look?`,
  (m, o) => `${m.name}, color on the ${o.channel} assets looks off; flagging for your review.`,
  (m, o) => `${m.name}, ${o.no} is ready for sign-off once the variants are linked.`,
  (m, o) => `${m.name}, two link candidates are pending on ${o.no} — your call on the match.`,
  (m, o) => `${m.name}, copy deck updated; please re-check the ${o.channel} captions.`,
]

function buildComments(team, ordersByNo, assetsByOrderId, reviewsByAssetId, links) {
  const comments = []
  const authors = [team.manager, team.designer, team.reviewer, team.producer]

  for (const [index, order] of orderBlueprints.entries()) {
    const orderId = ordersByNo.get(order.no).id
    const author = authors[index % authors.length]
    const mention = authors[(index + 1) % authors.length]
    const summaryTemplate = SUMMARY_COMMENT_TEMPLATES[index % SUMMARY_COMMENT_TEMPLATES.length]
    comments.push({
      id: stableUuid(`comment:order:${order.no}:summary`),
      order_id: orderId,
      entity_type: "order",
      entity_id: orderId,
      author_id: author.id,
      content: summaryTemplate(mention, order),
      mention_ids: [mention.id],
      mention_text: [mention.name],
      rejection_reason_id: null,
      created_at: daysAgo(Math.max(0.1, order.ageDays / 3)),
    })

    const assets = assetsByOrderId.get(orderId) ?? []
    const issueAsset = assets.find((asset) => ["needs_update", "rejected"].includes(asset.review_status))
    if (issueAsset) {
      comments.push({
        id: stableUuid(`comment:asset:${issueAsset.id}:issue`),
        order_id: orderId,
        entity_type: "asset",
        entity_id: issueAsset.id,
        author_id: team.reviewer.id,
        content: "Review note: crop, tags, or channel-specific copy needs a second look before approval.",
        mention_ids: [team.designer.id],
        mention_text: [team.designer.name],
        rejection_reason_id: null,
        created_at: daysAgo(Math.max(0.1, order.ageDays / 4)),
      })
    }

    const reviewedAsset = assets.find((asset) => asset.review_status !== "pending")
    const review = reviewedAsset ? reviewsByAssetId.get(reviewedAsset.id) : null
    if (review) {
      comments.push({
        id: stableUuid(`comment:review:${review.id}:handoff`),
        order_id: orderId,
        entity_type: "review",
        entity_id: review.id,
        author_id: team.manager.id,
        content: "Decision captured in the review history. Keep the relation map aligned if the source order changes.",
        mention_ids: [],
        mention_text: [],
        rejection_reason_id: null,
        created_at: daysAgo(Math.max(0.1, order.ageDays / 5)),
      })
    }
  }

  for (const [index, link] of links.slice(0, 8).entries()) {
    comments.push({
      id: stableUuid(`comment:link:${link.id}`),
      order_id: link.source_order_id,
      entity_type: "link",
      entity_id: link.id,
      author_id: team.producer.id,
      content: "Relation-map seed note: this link is intentionally visible for graph layout and audit-log testing.",
      mention_ids: index % 2 === 0 ? [team.manager.id] : [],
      mention_text: index % 2 === 0 ? [team.manager.name] : [],
      rejection_reason_id: null,
      created_at: daysAgo(1 + index * 0.2),
    })
  }

  return comments
}

function buildReviewDrafts(team, assets) {
  return assets
    .filter((asset) => ["pending", "needs_update"].includes(asset.review_status))
    .slice(0, 10)
    .map((asset, index) => ({
      id: stableUuid(`draft:${asset.id}`),
      asset_id: asset.id,
      order_id: asset.order_id,
      reviewer_id: team.reviewer.id,
      judgment: index % 3 === 0 ? "needs_update" : "approved",
      reason_id: null,
      reason_text: index % 3 === 0 ? "Draft: check marketplace-safe crop and alt text." : null,
      comment_text: "Seeded draft comment for review queue autosave behavior.",
      created_at: daysAgo(0.7 + index * 0.1),
      updated_at: daysAgo(0.2 + index * 0.05),
    }))
}

function buildAuditLogs(team, ordersByNo, assetsByOrderId, links, candidates, comments) {
  const logs = []
  for (const order of orderBlueprints) {
    const orderId = ordersByNo.get(order.no).id
    logs.push({
      id: stableUuid(`audit:order:${order.no}:created`),
      order_id: orderId,
      action: "added",
      entry_type: "order",
      target_order_no: order.no,
      column_name: null,
      details: `Created professional demo order: ${order.title}`,
      created_at: daysAgo(order.ageDays),
      actor_user_id: team.manager.id,
      event_name: "order.created",
      entity_type: "order",
      entity_id: orderId,
      metadata: { ...seedMetadata, priority: order.priority },
      before: null,
      after: { status: order.status, review_status: order.reviewStatus },
      actor_ip: "127.0.0.1",
      actor_user_agent: "professional-demo-seed",
    })

    for (const asset of (assetsByOrderId.get(orderId) ?? []).slice(0, 4)) {
      logs.push({
        id: stableUuid(`audit:asset:${asset.id}:uploaded`),
        order_id: orderId,
        action: "added",
        entry_type: "asset",
        target_order_no: order.no,
        column_name: null,
        details: `Uploaded ${asset.filename}`,
        created_at: asset.uploaded_at,
        actor_user_id: asset.uploaded_by,
        event_name: "asset.uploaded",
        entity_type: "asset",
        entity_id: asset.id,
        metadata: { ...seedMetadata, filename: asset.filename, role: asset.asset_role },
        before: null,
        after: { filename: asset.filename, review_status: asset.review_status },
        actor_ip: "127.0.0.1",
        actor_user_agent: "professional-demo-seed",
      })

      if (asset.review_status !== "pending") {
        logs.push({
          id: stableUuid(`audit:asset:${asset.id}:reviewed`),
          order_id: orderId,
          action: "updated",
          entry_type: "review",
          target_order_no: order.no,
          column_name: null,
          details: `Review status changed to ${asset.review_status}`,
          created_at: asset.reviewed_at ?? daysAgo(1),
          actor_user_id: asset.reviewed_by,
          event_name: "asset.reviewed",
          entity_type: "asset",
          entity_id: asset.id,
          metadata: { ...seedMetadata, filename: asset.filename },
          before: { review_status: "pending" },
          after: { review_status: asset.review_status },
          actor_ip: "127.0.0.1",
          actor_user_agent: "professional-demo-seed",
        })
      }
    }
  }

  for (const link of links) {
    const sourceNo = orderBlueprints.find((order) => ordersByNo.get(order.no).id === link.source_order_id)?.no ?? ORDER_PREFIX
    logs.push({
      id: stableUuid(`audit:link:${link.id}:added`),
      order_id: link.source_order_id,
      action: "added",
      entry_type: "link",
      target_order_no: sourceNo,
      column_name: link.link_type,
      details: `Added ${link.link_type} link: ${link.note}`,
      created_at: link.created_at,
      actor_user_id: link.created_by,
      event_name: "link.added",
      entity_type: "link",
      entity_id: link.id,
      metadata: { ...seedMetadata, confidence: link.confidence, group_name: link.group_name },
      before: null,
      after: { link_type: link.link_type, confidence: link.confidence },
      actor_ip: "127.0.0.1",
      actor_user_agent: "professional-demo-seed",
    })
  }

  for (const candidate of candidates) {
    const sourceNo =
      orderBlueprints.find((order) => ordersByNo.get(order.no).id === candidate.source_order_id)?.no ?? ORDER_PREFIX
    logs.push({
      id: stableUuid(`audit:candidate:${candidate.id}:suggested`),
      order_id: candidate.source_order_id,
      action: candidate.status === "accepted" ? "updated" : "added",
      entry_type: "candidate",
      target_order_no: sourceNo,
      column_name: candidate.suggested_column,
      details: `Candidate ${candidate.status}: ${candidate.reason}`,
      created_at: candidate.created_at,
      actor_user_id: candidate.resolved_by ?? team.producer.id,
      event_name: "candidate.suggested",
      entity_type: "candidate",
      entity_id: candidate.id,
      metadata: { ...seedMetadata, confidence: candidate.confidence, status: candidate.status },
      before: null,
      after: { status: candidate.status, suggested_column: candidate.suggested_column },
      actor_ip: "127.0.0.1",
      actor_user_agent: "professional-demo-seed",
    })
  }

  for (const comment of comments.slice(0, 28)) {
    const orderNo = orderBlueprints.find((order) => ordersByNo.get(order.no).id === comment.order_id)?.no ?? ORDER_PREFIX
    logs.push({
      id: stableUuid(`audit:comment:${comment.id}:created`),
      order_id: comment.order_id,
      action: "added",
      entry_type: "comment",
      target_order_no: orderNo,
      column_name: null,
      details: `Comment added on ${comment.entity_type}`,
      created_at: comment.created_at,
      actor_user_id: comment.author_id,
      event_name: "comment.created",
      entity_type: comment.entity_type,
      entity_id: comment.entity_id,
      metadata: { ...seedMetadata, mention_count: comment.mention_ids.length },
      before: null,
      after: { entity_type: comment.entity_type, content_length: comment.content.length },
      actor_ip: "127.0.0.1",
      actor_user_agent: "professional-demo-seed",
    })
  }

  return logs
}

function buildSavedViews(team, ordersByNo) {
  const primaryOrderId = ordersByNo.get("PRO-2026-001").id
  return savedViewBlueprints.map((view) => ({
    id: stableUuid(`saved-view:${team.manager.id}:${view.scope}:${view.name}`),
    tenant_id: demoTenantId,
    user_id: team.manager.id,
    scope: view.scope,
    order_id: view.scope === "order_list" ? null : primaryOrderId,
    name: view.name,
    filters: {
      ...view.filters,
      seed_version: SEED_VERSION,
    },
    is_default: view.name === "Portfolio review hotspots",
    created_at: daysAgo(1),
    updated_at: daysAgo(0.1),
  }))
}

async function insertBatch(table, rows, size = 100) {
  if (rows.length === 0) return
  for (const batch of chunk(rows, size)) {
    assertNoError(await supabase.from(table).insert(batch), `Insert ${table}`)
  }
}

async function recalculateOrderStatuses(orderIds) {
  for (const orderId of orderIds) {
    const { error } = await supabase.rpc("recalculate_order_asset_status", { p_order_id: orderId })
    if (error) throw new Error(`Recalculate ${orderId}: ${error.message}`)
  }
}

async function main() {
  await ensureBucket()
  const team = await ensureDemoWorkspace()
  const cleaned = await cleanPreviousSeed()

  const orders = buildOrders(team)
  const ordersByNo = new Map(orders.map((order) => [order.order_no, order]))
  const assets = buildAssets(team, ordersByNo)
  const assetsByOrderId = new Map()
  for (const asset of assets) {
    if (!assetsByOrderId.has(asset.order_id)) assetsByOrderId.set(asset.order_id, [])
    assetsByOrderId.get(asset.order_id).push(asset)
  }

  await insertBatch("orders", orders)
  await uploadAssets(assets)
  await insertBatch("image_assets", assets)

  const reviews = buildReviews(team, assets)
  const reviewsByAssetId = new Map(reviews.map((review) => [review.asset_id, review]))
  await insertBatch("asset_reviews", reviews)

  const links = buildLinks(team, ordersByNo)
  await insertBatch("order_links", links)

  const candidates = buildCandidates(team, ordersByNo)
  await insertBatch("candidates", candidates)

  const comments = buildComments(team, ordersByNo, assetsByOrderId, reviewsByAssetId, links)
  await insertBatch("comments", comments)

  const reviewDrafts = buildReviewDrafts(team, assets)
  await insertBatch("review_drafts", reviewDrafts)

  const auditLogs = buildAuditLogs(team, ordersByNo, assetsByOrderId, links, candidates, comments)
  await insertBatch("audit_logs", auditLogs)

  const savedViews = buildSavedViews(team, ordersByNo)
  await insertBatch("saved_views", savedViews)

  await recalculateOrderStatuses(orders.map((order) => order.id))

  const { count: notificationCount, error: notificationError } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("recipient_id", team.manager.id)
  if (notificationError) throw notificationError
  const realisticPngAssets = assets.filter((asset) => asset.metadata.realistic_png === true).length
  const svgFallbackAssets = assets.length - realisticPngAssets

  console.log(
    JSON.stringify(
      {
        ok: true,
        seedVersion: SEED_VERSION,
        tenantId: demoTenantId,
        cleaned,
        inserted: {
          teamUsers: Object.keys(team).length,
          orders: orders.length,
          assets: assets.length,
          reviews: reviews.length,
          links: links.length,
          candidates: candidates.length,
          comments: comments.length,
          reviewDrafts: reviewDrafts.length,
          auditLogs: auditLogs.length,
          savedViews: savedViews.length,
          managerNotifications: notificationCount ?? 0,
          realisticPngAssets,
          svgFallbackAssets,
        },
        demoLoginConfigured: Boolean(demoEmail && demoPassword),
        note:
          realisticPngAssets > 0
            ? "Visual assets were uploaded as realistic PNG product-photo packs with per-asset source/license metadata."
            : "Visual assets fell back to deterministic synthetic SVGs.",
      },
      null,
      2,
    ),
  )
}

main().catch((error) => {
  console.error(error)
  process.exit(1)
})
