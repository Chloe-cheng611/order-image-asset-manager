"use client"

import { useRealtimeRefresh } from "@/hooks/use-realtime-refresh"

export function WorkbenchRealtimeSync({ orderId }: { orderId: string }) {
  useRealtimeRefresh("audit_logs", `order_id=eq.${orderId}`)
  useRealtimeRefresh("image_assets", `order_id=eq.${orderId}`)
  return null
}
