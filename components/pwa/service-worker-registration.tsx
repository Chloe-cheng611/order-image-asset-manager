"use client"

import { useEffect } from "react"

/**
 * Registers the PWA service worker. Production-only: a service worker in dev
 * would fight Next.js hot reloading and serve stale chunks.
 */
export function ServiceWorkerRegistration() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production") return
    if (!("serviceWorker" in navigator)) return

    const register = () => {
      navigator.serviceWorker.register("/sw.js").catch(() => {
        // Registration failure (private mode, unsupported) degrades to a normal web app.
      })
    }

    if (document.readyState === "complete") {
      register()
      return
    }

    window.addEventListener("load", register, { once: true })
    return () => window.removeEventListener("load", register)
  }, [])

  return null
}
