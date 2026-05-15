import { createClient } from "@/lib/supabase/server"
import type { ProfileRole, ProfileSummary } from "@/lib/types"

export async function getCurrentUser() {
  const supabase = await createClient()
  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims()

  if (claimsError || !claimsData?.claims) {
    // Fallback to getUser if getClaims fails
    const { data: userData, error: userError } = await supabase.auth.getUser()
    
    if (userError || !userData?.user) {
      return null
    }
    return userData.user
  }

  const { data: userData, error: userError } = await supabase.auth.getUser()

  if (userError) {
    return null
  }

  return userData.user
}

export async function getCurrentProfile(): Promise<ProfileSummary | null> {
  const user = await getCurrentUser()
  if (!user) return null

  const supabase = await createClient()
  const { data } = await supabase
    .from("profiles")
    .select(`
      id,
      email,
      display_name,
      role,
      avatar_url,
      tenant_id,
      is_demo_user,
      tenant:tenants (
        name,
        mode,
        is_demo
      )
    `)
    .eq("id", user.id)
    .eq("is_active", true)
    .maybeSingle()

  if (!data) return null
  const tenant = data.tenant as
    | { name?: string | null; mode?: ProfileSummary["tenantMode"]; is_demo?: boolean | null }
    | Array<{ name?: string | null; mode?: ProfileSummary["tenantMode"]; is_demo?: boolean | null }>
    | null
    | undefined
  const tenantRecord = Array.isArray(tenant) ? tenant[0] : tenant

  return {
    id: data.id as string,
    email: (data.email as string | null) ?? user.email ?? "",
    displayName: (data.display_name as string | null) ?? user.email?.split("@")[0] ?? "User",
    role: ((data.role as string | null) ?? "designer") as ProfileRole,
    avatarUrl: (data.avatar_url as string | null) ?? null,
    tenantId: (data.tenant_id as string | null) ?? null,
    tenantName: tenantRecord?.name ?? null,
    tenantMode: tenantRecord?.mode ?? null,
    isDemoUser: Boolean(data.is_demo_user),
    isDemoTenant: Boolean(tenantRecord?.is_demo),
  }
}
