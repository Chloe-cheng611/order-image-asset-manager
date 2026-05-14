import { type EmailOtpType } from "@supabase/supabase-js"
import { NextResponse } from "next/server"

import { detectLocaleFromAcceptLanguage, localeCookieName, resolveLocale } from "@/lib/i18n"
import { getMessages } from "@/lib/i18n/messages"
import { createClient } from "@/lib/supabase/server"

export async function GET(request: Request) {
  const requestUrl = new URL(request.url)
  const rawNext = requestUrl.searchParams.get("next") ?? "/"
  const next = rawNext.startsWith("/") && !rawNext.startsWith("//") ? rawNext : "/"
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

  const cookieHeader = request.headers.get("cookie")
  const cookieMatch = cookieHeader?.match(new RegExp(`${localeCookieName}=([^;]+)`))
  const locale = cookieMatch?.[1]
    ? resolveLocale(cookieMatch[1])
    : detectLocaleFromAcceptLanguage(request.headers.get("accept-language"))
  const messages = getMessages(locale)
  const authUrl = new URL("/auth", requestUrl.origin)
  authUrl.searchParams.set("error", "auth_callback_failed")
  authUrl.searchParams.set("message", messages.auth.messages.invalidOrExpired)
  return NextResponse.redirect(authUrl)
}
