import { cookies, headers } from "next/headers"

import { defaultLocale, detectLocaleFromAcceptLanguage, localeCookieName, resolveLocale, type Locale } from "@/lib/i18n"

export async function getRequestLocale(): Promise<Locale> {
  try {
    const cookieStore = await cookies()
    const cookieLocale = cookieStore.get(localeCookieName)?.value

    if (cookieLocale) {
      return resolveLocale(cookieLocale)
    }
  } catch {}

  try {
    const headerStore = await headers()
    return detectLocaleFromAcceptLanguage(headerStore.get("accept-language"))
  } catch {}

  return defaultLocale
}
