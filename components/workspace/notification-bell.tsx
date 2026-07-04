"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Bell } from "lucide-react"
import { createClient } from "@/lib/supabase/client"
import {
  getNotificationsForCurrentUser,
  getUnreadNotificationCount,
  markAllNotificationsRead,
  markNotificationRead,
} from "@/lib/actions"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Button } from "@/components/ui/button"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Badge } from "@/components/ui/badge"
import { useLocale } from "@/components/providers/locale-provider"
import { getIntlLocale } from "@/lib/i18n"
import type { Notification } from "@/lib/types"

export function NotificationBell() {
  const router = useRouter()
  const { locale, messages } = useLocale()
  const notif = messages.workspace.notifications
  const intlLocale = getIntlLocale(locale)
  const [isOpen, setIsOpen] = useState(false)
  const [unreadCount, setUnreadCount] = useState(0)
  const [notifications, setNotifications] = useState<Notification[]>([])
  const [isLoading, setIsLoading] = useState(false)
  const [userId, setUserId] = useState<string | null>(null)

  // Get current user ID on mount
  useEffect(() => {
    const supabase = createClient()
    const getUser = async () => {
      const {
        data: { user },
      } = await supabase.auth.getUser()
      setUserId(user?.id || null)
    }
    getUser()
  }, [])

  // Load initial unread count
  useEffect(() => {
    if (!userId) return

    const loadUnreadCount = async () => {
      const { data, error } = await getUnreadNotificationCount()
      if (!error && typeof data === "number") {
        setUnreadCount(data)
      }
    }

    loadUnreadCount()
  }, [userId])

  // Subscribe to realtime notifications
  useEffect(() => {
    if (!userId) return

    const supabase = createClient()
    const channel = supabase
      .channel(`notifications:${userId}`)
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "notifications",
          filter: `recipient_id=eq.${userId}`,
        },
        () => {
          // When new notification arrives, increment unread count
          setUnreadCount((prev) => prev + 1)
        }
      )
      .subscribe()

    return () => {
      supabase.removeChannel(channel)
    }
  }, [userId])

  // Load notifications when popover opens
  const handleOpenChange = async (open: boolean) => {
    setIsOpen(open)
    if (open) {
      setIsLoading(true)
      const { data, error } = await getNotificationsForCurrentUser()
      if (!error && data) {
        setNotifications(data)
        // Mark all as read when opening popover
        if (unreadCount > 0) {
          const result = await markAllNotificationsRead()
          if (result.success) {
            setUnreadCount(0)
            // Keep the list in sync so the unread dots clear too, not just the badge.
            setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })))
            router.refresh()
          }
        }
      }
      setIsLoading(false)
    }
  }

  const handleNotificationClick = async (notification: Notification) => {
    if (!notification.isRead) {
      await markNotificationRead(notification.id)
      setNotifications((prev) =>
        prev.map((n) => (n.id === notification.id ? { ...n, isRead: true } : n))
      )
    }
  }

  return (
    <Popover open={isOpen} onOpenChange={handleOpenChange}>
      <PopoverTrigger asChild>
        <Button variant="ghost" size="icon" className="relative h-8 w-8">
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <Badge
              variant="destructive"
              className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full px-1 py-0 text-[10px] leading-none tabular-nums"
            >
              {unreadCount > 9 ? "9+" : unreadCount}
            </Badge>
          )}
          <span className="sr-only">{notif.srLabel}</span>
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-80 p-0">
        <div className="flex max-h-[min(400px,70vh)] flex-col">
          <div className="shrink-0 border-b px-4 py-3 bg-white">
            <h3 className="font-semibold text-sm">{notif.title}</h3>
          </div>

          {isLoading ? (
            <div className="flex items-center justify-center h-32">
              <p className="text-sm text-zinc-500">{notif.loading}</p>
            </div>
          ) : notifications.length === 0 ? (
            <div className="flex items-center justify-center h-32">
              <p className="text-sm text-zinc-500">{notif.empty}</p>
            </div>
          ) : (
            <ScrollArea className="min-h-0 flex-1">
              <div className="divide-y">
                {notifications.map((notification) => (
                  <Link
                    key={notification.id}
                    href={`/orders/${notification.orderNo}/activity`}
                    onClick={() => handleNotificationClick(notification)}
                  >
                    <div
                      className={`px-4 py-3 hover:bg-zinc-50 transition-colors cursor-pointer ${
                        !notification.isRead ? "bg-blue-50" : ""
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex-1 min-w-0">
                          <p className="text-sm font-medium truncate">
                            {notification.authorName || notification.authorEmail}
                          </p>
                          <p className="text-xs text-zinc-600 line-clamp-2 mt-1">
                            {notif.mentionedIn(notification.orderNo ?? "")}
                          </p>
                          <p className="text-xs text-zinc-500 mt-1">
                            {new Date(notification.createdAt).toLocaleString(intlLocale, {
                              month: "short",
                              day: "numeric",
                              hour: "2-digit",
                              minute: "2-digit",
                            })}
                          </p>
                        </div>
                        {!notification.isRead && (
                          <div className="h-2 w-2 rounded-full bg-blue-500 flex-shrink-0 mt-1.5" />
                        )}
                      </div>
                    </div>
                  </Link>
                ))}
              </div>
            </ScrollArea>
          )}
        </div>
      </PopoverContent>
    </Popover>
  )
}
