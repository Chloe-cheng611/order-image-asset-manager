"use client"

import { useSyncExternalStore } from "react"
import { X } from "lucide-react"

interface DemoBannerProps {
  title: string
  description: string
  readOnlyLabel?: string | null
  dismissLabel: string
}

const STORAGE_KEY = "demo-banner-dismissed"
const CHANGE_EVENT = "demo-banner-dismissed-change"

function subscribe(callback: () => void) {
  window.addEventListener("storage", callback)
  window.addEventListener(CHANGE_EVENT, callback)
  return () => {
    window.removeEventListener("storage", callback)
    window.removeEventListener(CHANGE_EVENT, callback)
  }
}

function getSnapshot() {
  try {
    return window.localStorage.getItem(STORAGE_KEY) === "1"
  } catch {
    return false
  }
}

// Always visible during SSR/first hydration; localStorage is read on the client.
function getServerSnapshot() {
  return false
}

export function DemoBanner({ title, description, readOnlyLabel, dismissLabel }: DemoBannerProps) {
  const dismissed = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot)

  if (dismissed) return null

  const handleDismiss = () => {
    try {
      window.localStorage.setItem(STORAGE_KEY, "1")
    } catch {
      /* localStorage unavailable — fall back to a no-op */
    }
    window.dispatchEvent(new Event(CHANGE_EVENT))
  }

  return (
    <div className="rounded-xl border border-[var(--hairline)] bg-white px-3.5 py-2.5 text-sm shadow-[0_1px_2px_rgba(15,17,22,0.03)] sm:px-4 sm:py-3">
      <div className="flex items-start gap-2.5 sm:gap-3">
        <span aria-hidden="true" className="mt-[7px] inline-block h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-medium leading-5 text-[var(--ink-1)]">{title}</p>
          <p className="mt-0.5 text-xs leading-5 text-[var(--ink-4)]">{description}</p>
          {readOnlyLabel ? (
            <span className="mt-1.5 inline-block rounded-full border border-[var(--hairline-strong)] bg-[var(--secondary)] px-2.5 py-0.5 text-[11px] font-medium text-[var(--ink-3)]">
              {readOnlyLabel}
            </span>
          ) : null}
        </div>
        <button
          aria-label={dismissLabel}
          className="ops-focus-ring -mr-1 -mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-[var(--ink-4)] transition hover:bg-[var(--secondary)] hover:text-[var(--ink-1)]"
          onClick={handleDismiss}
          type="button"
        >
          <X className="h-4 w-4" />
        </button>
      </div>
    </div>
  )
}
