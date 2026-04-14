import { type EmailOtpType } from "@supabase/supabase-js"
import { NextResponse } from "next/server"

import { createClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const next = requestUrl.searchParams.get("next") ?? "/"
  const tokenHash = requestUrl.searchParams.get("token_hash")
  const type = requestUrl.searchParams.get("type") as EmailOtpType | null

  const redirectUrl = new URL(next, requestUrl.origin)

  if (tokenHash && type) {
    const supabase = await createClient()
    const { error } = await supabase.auth.verifyOtp({
      type,
      token_hash: tokenHash,
    })

    if (!error) {
      return NextResponse.redirect(redirectUrl)
    }
  }

  const authUrl = new URL("/auth", requestUrl.origin)
  authUrl.searchParams.set("error", "auth_callback_failed")
  authUrl.searchParams.set("message", "The sign-in link was invalid or expired.")
  return NextResponse.redirect(authUrl)
}
