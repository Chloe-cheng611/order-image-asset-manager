export const supportedLocales = ["en", "ja"] as const

export type Locale = (typeof supportedLocales)[number]

export const defaultLocale: Locale = "en"
export const localeCookieName = "dashboard-locale"

export function isSupportedLocale(value: string | null | undefined): value is Locale {
  return supportedLocales.includes(value as Locale)
}

export function resolveLocale(value: string | null | undefined): Locale {
  if (isSupportedLocale(value)) {
    return value
  }

  return defaultLocale
}

export function detectLocaleFromAcceptLanguage(headerValue: string | null | undefined): Locale {
  if (!headerValue) {
    return defaultLocale
  }

  const normalized = headerValue.toLowerCase()

  if (normalized.includes("ja")) {
    return "ja"
  }

  return defaultLocale
}

export function getIntlLocale(locale: Locale) {
  return locale === "ja" ? "ja-JP" : "en-US"
}
