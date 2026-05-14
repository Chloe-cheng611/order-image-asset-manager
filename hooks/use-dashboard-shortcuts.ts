"use client"

import { RefObject, useEffect } from "react"

interface UseDashboardShortcutsOptions {
  searchInputRef: RefObject<HTMLInputElement | null>
  onEscape?: () => void
  onToggleDisplayMode?: () => void
}

function isEditableTarget(target: EventTarget | null) {
  if (!(target instanceof HTMLElement)) {
    return false
  }

  if (target.isContentEditable) {
    return true
  }

  const tagName = target.tagName
  return tagName === "INPUT" || tagName === "TEXTAREA" || tagName === "SELECT"
}

export function useDashboardShortcuts({
  searchInputRef,
  onEscape,
  onToggleDisplayMode,
}: UseDashboardShortcutsOptions) {
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      const isEditable = isEditableTarget(event.target)

      if (event.key === "/" && !event.ctrlKey && !event.metaKey && !event.altKey && !isEditable) {
        event.preventDefault()
        searchInputRef.current?.focus()
        searchInputRef.current?.select()
        return
      }

      if (event.key === "Escape") {
        onEscape?.()
        return
      }

      if (
        (event.key === "d" || event.key === "D") &&
        !event.ctrlKey &&
        !event.metaKey &&
        !event.altKey &&
        !isEditable
      ) {
        event.preventDefault()
        onToggleDisplayMode?.()
      }
    }

    window.addEventListener("keydown", handleKeyDown)
    return () => window.removeEventListener("keydown", handleKeyDown)
  }, [onEscape, onToggleDisplayMode, searchInputRef])
}
