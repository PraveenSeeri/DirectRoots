"use client"

import Link from "next/link"
import useSWR from "swr"
import { Bell, CheckCheck, Trash2, Loader2, AlertCircle, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/LanguageContext"

interface NotificationItem {
  id: number
  title: string
  message: string
  type: string
  isRead: boolean
  link: string | null
  createdAt: string
}

interface NotificationsPayload {
  notifications: NotificationItem[]
  unreadCount: number
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to fetch notifications")
    return r.json()
  })

export default function CustomerNotificationsPage() {
  const { t, locale } = useLanguage()
  const { data, error, isLoading, mutate } = useSWR<NotificationsPayload>("/api/notifications", fetcher)

  const notifications = data?.notifications || []
  const unreadCount = data?.unreadCount || 0

  const markRead = async (notificationId?: number) => {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(notificationId ? { notificationId } : { markAllAsRead: true }),
      })
      if (!res.ok) throw new Error("Failed")
      await mutate()
      if (!notificationId) toast.success(t("All notifications marked as read."))
    } catch {
      toast.error(t("Could not update notifications."))
    }
  }

  const removeNotification = async (id?: number) => {
    try {
      const res = await fetch(id ? `/api/notifications?id=${id}` : "/api/notifications", {
        method: "DELETE",
      })
      if (!res.ok) throw new Error("Delete failed")
      await mutate()
      toast.success(id ? "Notification dismissed." : "Cleared read notifications.")
    } catch {
      toast.error(t("Could not delete notification."))
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading notifications...")} </div>
    )
  }

  if (error) {
    return (
      <Card className="border-rose-200 bg-white">
        <CardContent className="p-8 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="font-semibold text-[#1D2816]">{t("Failed to load notifications")}</p>
          <Button onClick={() => mutate()} variant="outline">{t("Retry")}</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1D2816]">{t("Notifications Centre")}</h1>
          <p className="text-sm text-[#5e6b54]">
            {unreadCount} {unreadCount === 1 ? t("unread alert") : t("unread alerts")} {t("for orders, refunds, price drops, and security.")} </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="outline"
            disabled={unreadCount === 0}
            onClick={() => markRead()}
            className="gap-1.5 border-[#6B8E23] text-[#354024]"
          >
            <CheckCheck className="h-4 w-4" /> {t("Mark all as read")} </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={notifications.every((n) => !n.isRead)}
            onClick={() => removeNotification()}
            className="gap-1.5 border-[#E5D7C4]"
          >
            <Trash2 className="h-4 w-4" /> {t("Clear read")} </Button>
        </div>
      </div>

      {notifications.length === 0 ? (
        <Card className="border-dashed border-[#d7c6b0] bg-white">
          <CardContent className="p-10 text-center space-y-2">
            <Bell className="mx-auto h-10 w-10 text-[#6B8E23]" />
            <h2 className="text-lg font-bold text-[#1D2816]">{t("You're all caught up")}</h2>
            <p className="text-sm text-[#5e6b54]">
              {t("Real order updates, refund notifications, and price alerts appear here when events occur.")} </p>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {notifications.map((notif) => (
            <Card
              key={notif.id}
              className={cn(
                "border-[#E5D7C4] transition-colors",
                notif.isRead ? "bg-white/80" : "bg-[#FDFBF7] border-l-4 border-l-[#6B8E23]"
              )}
            >
              <CardContent className="p-4 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-sm text-[#1D2816]">{notif.title}</span>
                    {!notif.isRead && (
                      <span className="rounded-full bg-[#6B8E23] px-2 py-0.5 text-[10px] font-bold text-white">
                         {t("NEW")} </span>
                    )}
                    <span className="rounded-full bg-[#F8F5F0] px-2 py-0.5 text-[10px] font-medium text-[#5e6b54]">
                      {notif.type.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-sm text-[#5e6b54]">{notif.message}</p>
                  <p className="text-[11px] text-[#8a947d]">
                    {new Date(notif.createdAt).toLocaleString(locale)}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  {notif.link && (
                    <Link href={notif.link} onClick={() => !notif.isRead && markRead(notif.id)}>
                      <Button size="sm" variant="outline" className="gap-1 border-[#E5D7C4] text-xs h-8">
                         {t("Open")} <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  )}
                  {!notif.isRead && (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => markRead(notif.id)}
                      className="text-xs h-8 text-[#354024]"
                    >
                       {t("Mark read")} </Button>
                  )}
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t("Dismiss notification")}
                    onClick={() => removeNotification(notif.id)}
                    className="h-8 w-8 p-0 text-[#5e6b54] hover:text-rose-600"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
