import { clsx, type ClassValue } from "clsx"
import { twMerge } from "tailwind-merge"

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function fuzzySearch(query: string, target: string): boolean {
  const normalizedQuery = query.toLowerCase().trim()
  const normalizedTarget = target.toLowerCase().trim()

  if (normalizedTarget.includes(normalizedQuery)) {
    return true
  }

  // Check if all characters in query appear in order in target
  let queryIndex = 0
  for (let i = 0; i < normalizedTarget.length && queryIndex < normalizedQuery.length; i++) {
    if (normalizedTarget[i] === normalizedQuery[queryIndex]) {
      queryIndex++
    }
  }

  return queryIndex === normalizedQuery.length
}

export function generateId(prefix: string): string {
  return `${prefix}-${Date.now()}-${Math.random().toString(36).substr(2, 9)}`
}

// Business dates in the payment domain are JST calendar dates (design doc
// DP-09): the server and Postgres both run in UTC, so "today" must be computed
// against Asia/Tokyo explicitly — toISOString() would be a day behind between
// 00:00 and 09:00 JST.
export function todayInTokyo(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Tokyo" }).format(new Date())
}

// Amounts are stored in the smallest currency unit (JPY: 1 yen), so no
// decimal conversion is needed for the v1 JPY-only scope.
export function formatMoney(amount: number, currency = "JPY", locale = "ja-JP"): string {
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency,
    maximumFractionDigits: 0,
  }).format(amount)
}
