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
const demoEmail = process.env.DEMO_USER_EMAIL
const demoPassword = process.env.DEMO_USER_PASSWORD
const demoTenantId = process.env.DEMO_TENANT_ID ?? "00000000-0000-4000-8000-000000000001"

if (!supabaseUrl || !serviceRoleKey) {
  console.error("Missing NEXT_PUBLIC_SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY.")
  process.exit(1)
}

if (!demoEmail || !demoPassword) {
  console.error("Missing DEMO_USER_EMAIL or DEMO_USER_PASSWORD.")
  process.exit(1)
}

const supabase = createClient(supabaseUrl, serviceRoleKey)

async function findAuthUserByEmail(email) {
  const perPage = 100
  for (let page = 1; page < 100; page += 1) {
    const { data, error } = await supabase.auth.admin.listUsers({ page, perPage })
    if (error) throw error
    const user = data.users.find((item) => item.email?.toLowerCase() === email.toLowerCase())
    if (user) return user
    if (data.users.length < perPage) return null
  }
  return null
}

const existingUser = await findAuthUserByEmail(demoEmail)
const authResult = existingUser
  ? await supabase.auth.admin.updateUserById(existingUser.id, {
      password: demoPassword,
      email_confirm: true,
      user_metadata: { name: "Portfolio Demo" },
    })
  : await supabase.auth.admin.createUser({
      email: demoEmail,
      password: demoPassword,
      email_confirm: true,
      user_metadata: { name: "Portfolio Demo" },
    })

if (authResult.error) {
  throw authResult.error
}

const user = authResult.data.user
if (!user) {
  throw new Error("Demo user was not returned by Supabase Auth.")
}

const { error: tenantError } = await supabase
  .from("tenants")
  .upsert({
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
    },
    metadata: { source: "setup-demo-user" },
  })

if (tenantError) throw tenantError

const { error: profileError } = await supabase
  .from("profiles")
  .upsert({
    id: user.id,
    email: demoEmail,
    display_name: "Portfolio Demo",
    role: "manager",
    tenant_id: demoTenantId,
    is_demo_user: true,
    is_active: true,
  })

if (profileError) throw profileError

const { error: memberError } = await supabase
  .from("tenant_members")
  .upsert({
    tenant_id: demoTenantId,
    user_id: user.id,
    role: "manager",
    is_active: true,
  })

if (memberError) throw memberError

console.log(JSON.stringify({
  ok: true,
  demoEmail,
  userId: user.id,
  tenantId: demoTenantId,
}, null, 2))
