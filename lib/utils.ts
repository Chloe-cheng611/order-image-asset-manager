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
