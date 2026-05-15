"use client"

import { useEffect } from "react"
import { useRouter } from "next/navigation"
import { createClient } from "@/lib/supabase/client"

/**
 * Subscribes to Supabase postgres_changes for a given table/filter and calls
 * router.refresh() on any event so the server component re-fetches fresh data.
 * Cleans up the channel on unmount.
 */
export function useRealtimeRefresh(table: string, filter?: string) {
  const router = useRouter()

  useEffect(() => {
    const supabase = createClient()
    const channelId = `rt:${table}:${filter ?? "*"}`

    const channel = supabase
      .channel(channelId)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table,
          ...(filter ? { filter } : {}),
        },
        () => {
          router.refresh()
        },
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [router, table, filter])
}
