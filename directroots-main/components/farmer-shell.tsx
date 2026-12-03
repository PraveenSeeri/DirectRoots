"use client"

import React, { useState } from "react"
import Link from "next/link"
import { usePathname } from "next/navigation"
import { useSession, signOut } from "next-auth/react"
import useSWR from "swr"
import {
  LayoutDashboard,
  Package,
  BadgeIndianRupee,
  ShoppingBag,
  Boxes,
  IndianRupee,
  BarChart3,
  CalendarDays,
  Sparkles,
  CloudSun,
  Truck,
  QrCode,
  Star,
  Store,
  UserCog,
  Settings,
  LogOut,
  Leaf,
  Bell,
  Plus,
  Menu,
  X,
  CheckCheck,
  Languages,
  ChevronRight,
  ExternalLink,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/LanguageContext"
import { toast } from "sonner"

type NotificationItem = {
  id: number
  type: string
  title: string
  message: string
  link: string | null
  isRead: boolean
  createdAt: string
}

type NotificationsResponse = {
  notifications: NotificationItem[]
  unreadCount: number
}

type QuickCountsResponse = {
  kpis?: {
    pendingOrders: number
    lowStockProducts: number
  }
  profile?: {
    farmName?: string
    locationConfirmed?: boolean
  }
}

const jsonFetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Request failed")
    return res.json()
  })

const MAIN_NAV = [
  { href: "/farmer", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { href: "/farmer/products", label: "My Products", icon: Package },
  { href: "/farmer/pricing", label: "Fix Product Rate", icon: BadgeIndianRupee },
  { href: "/farmer/orders", label: "Orders", icon: ShoppingBag, badgeKey: "pendingOrders" as const },
  { href: "/farmer/inventory", label: "Inventory", icon: Boxes, badgeKey: "lowStockProducts" as const },
  { href: "/farmer/earnings", label: "Earnings & Payments", icon: IndianRupee },
  { href: "/farmer/analytics", label: "Sales Analytics", icon: BarChart3 },
  { href: "/farmer/crop-calendar", label: "Crop Calendar", icon: CalendarDays },
  { href: "/farmer/insights", label: "AI Farmer Insights", icon: Sparkles },
  { href: "/farmer/advisory", label: "Weather & Crop Advisory", icon: CloudSun },
  { href: "/farmer/delivery-map", label: "Delivery & Pickup", icon: Truck },
  { href: "/farmer/traceability", label: "QR Traceability", icon: QrCode },
  { href: "/farmer/reviews", label: "Customer Reviews", icon: Star },
]

export function FarmerShell({ children }: { children: React.ReactNode }) {
  const { data: session, status } = useSession()
  const pathname = usePathname()
  const { language, setLanguage, t, locale } = useLanguage()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [notifOpen, setNotifOpen] = useState(false)
  const [markingNotifs, setMarkingNotifs] = useState(false)

  const role = session?.user?.role
  const isSeller =
    status === "authenticated" &&
    (role === "FARMER" || role === "ARTISAN" || role === "ADMIN")

  const { data: dashMeta } = useSWR<QuickCountsResponse>(
    isSeller ? "/api/farmer/dashboard" : null,
    jsonFetcher,
    { refreshInterval: 60000 }
  )

  const { data: notifData, mutate: mutateNotifs } = useSWR<NotificationsResponse>(
    isSeller ? "/api/notifications" : null,
    jsonFetcher,
    { refreshInterval: 45000 }
  )

  const isRouteActive = (href: string, exact?: boolean) => {
    if (!pathname) return false
    if (exact) return pathname === href
    return pathname === href || pathname.startsWith(`${href}/`)
  }

  const handleMarkNotificationRead = async (notificationId: number) => {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      })
      if (res.ok) mutateNotifs()
    } catch {
      toast.error(t("Could not update notification"))
    }
  }

  const handleMarkAllRead = async () => {
    setMarkingNotifs(true)
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ markAllAsRead: true }),
      })
      if (res.ok) {
        await mutateNotifs()
        toast.success(t("All notifications marked as read"))
      }
    } catch {
      toast.error(t("Failed to mark notifications read"))
    } finally {
      setMarkingNotifs(false)
    }
  }

  // Show loading screen cleanly while session initializes
  if (status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FDFBF7]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#354024] text-[#E5D7C4] shadow-md">
            <Leaf className="h-6 w-6 animate-pulse" />
          </div>
          <p className="text-sm font-medium text-[#354024]">{t("Loading DirectRoots Seller Suite...")}</p>
        </div>
      </div>
    )
  }

  // Customer role must NEVER access the farmer dashboard or seller suite
  if (!isSeller) {
    if (typeof window !== "undefined") {
      if (status === "unauthenticated") {
        window.location.replace(`/login?callbackUrl=${encodeURIComponent(pathname || "/farmer")}`)
      } else {
        window.location.replace("/customer/dashboard?denied=farmer-access-restricted")
      }
    }
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FDFBF7]">
        <div className="flex flex-col items-center gap-3">
          <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#354024] text-[#E5D7C4] shadow-md animate-pulse">
            <Leaf className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-[#354024]">{t("Redirecting to Customer Dashboard...")}</p>
        </div>
      </div>
    )
  }

  const unreadCount = notifData?.unreadCount ?? 0
  const notifications = notifData?.notifications ?? []
  const pendingOrdersCount = dashMeta?.kpis?.pendingOrders ?? 0
  const lowStockCount = dashMeta?.kpis?.lowStockProducts ?? 0
  const farmLabel = dashMeta?.profile?.farmName || session.user.name || "Seller Studio"
  const storefrontHref = `/producers/${session.user.id}`

  const activeNavLabel =
    MAIN_NAV.find((item) => isRouteActive(item.href, item.exact))?.label ||
    (pathname?.startsWith("/farmer/products/new")
      ? "Add Product"
      : pathname?.includes("/edit")
      ? "Edit Product"
      : pathname?.startsWith("/farmer/surplus")
      ? "Surplus Rescue"
      : pathname?.startsWith("/farmer/settings")
      ? "Settings"
      : "Farmer Workspace")

  const sidebarContent = (
    <div className="flex h-full w-full flex-col bg-[#354024] text-[#E5D7C4]">
      {/* Brand Header */}
      <div className="flex items-center justify-between border-b border-[#E5D7C4]/15 px-4 py-3">
        <Link href="/farmer" onClick={() => setMobileOpen(false)} className="flex items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-[#6B8E23] text-white shadow-sm">
            <Leaf className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold tracking-tight text-white leading-tight">{t("DirectRoots")}</p>
            <p className="text-[11px] font-medium text-[#E5D7C4]/75 truncate">
              {role === "ARTISAN" ? t("Artisan Business Suite") : t("Farmer Business Suite")}
            </p>
          </div>
        </Link>
        <button
          onClick={() => setMobileOpen(false)}
          className="rounded-md p-1 text-[#E5D7C4]/80 hover:bg-white/10 hover:text-white lg:hidden"
          aria-label={t("Close navigation drawer")}
        >
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Scrollable Navigation Sections */}
      <div className="flex-1 overflow-y-auto px-2.5 py-2.5 space-y-3">
        <div>
          <p className="px-3 mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#E5D7C4]/60">
            {t("MAIN")} </p>
          <nav className="space-y-0.5" aria-label={t("Farmer Business Navigation")}>
            {MAIN_NAV.map((item) => {
              const Icon = item.icon
              const active = isRouteActive(item.href, item.exact)
              const badgeVal =
                item.badgeKey === "pendingOrders"
                  ? pendingOrdersCount
                  : item.badgeKey === "lowStockProducts"
                  ? lowStockCount
                  : 0

              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    "flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                    active
                      ? "bg-[#6B8E23] text-white shadow-xs font-semibold"
                      : "text-[#E5D7C4]/85 hover:bg-[#6B8E23]/25 hover:text-white"
                  )}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate flex-1">{t(item.label)}</span>
                  {badgeVal > 0 && (
                    <span
                      className={cn(
                        "ml-auto inline-flex min-w-5 h-5 items-center justify-center rounded-full px-1.5 text-[10px] font-bold",
                        item.badgeKey === "pendingOrders"
                          ? "bg-amber-400 text-[#354024]"
                          : "bg-[#E5D7C4] text-[#354024]"
                      )}
                    >
                      {badgeVal}
                    </span>
                  )}
                  {active && badgeVal === 0 && <ChevronRight className="ml-auto h-3.5 w-3.5 opacity-80" />}
                </Link>
              )
            })}
          </nav>
        </div>

        <div className="border-t border-[#E5D7C4]/15 pt-2.5">
          <p className="px-3 mb-1 text-[10px] font-bold uppercase tracking-[0.14em] text-[#E5D7C4]/60">
            {t("ACCOUNT")} </p>
          <nav className="space-y-0.5" aria-label={t("Account Navigation")}>
            <Link
              href={storefrontHref}
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-[#E5D7C4]/85 hover:bg-[#6B8E23]/25 hover:text-white transition-colors"
            >
              <Store className="h-4 w-4 shrink-0" />
              <span className="truncate flex-1">{t("My Storefront")}</span>
              <ExternalLink className="h-3.5 w-3.5 opacity-60" />
            </Link>

            <Link
              href="/profile"
              onClick={() => setMobileOpen(false)}
              className="flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium text-[#E5D7C4]/85 hover:bg-[#6B8E23]/25 hover:text-white transition-colors"
            >
              <UserCog className="h-4 w-4 shrink-0" />
              <span className="truncate flex-1">{t("Farmer Profile")}</span>
            </Link>

            <Link
              href="/farmer/settings"
              onClick={() => setMobileOpen(false)}
              className={cn(
                "flex items-center gap-2.5 rounded-lg px-3 py-1.5 text-[12.5px] font-medium transition-colors",
                isRouteActive("/farmer/settings")
                  ? "bg-[#6B8E23] text-white shadow-xs font-semibold"
                  : "text-[#E5D7C4]/85 hover:bg-[#6B8E23]/25 hover:text-white"
              )}
            >
              <Settings className="h-4 w-4 shrink-0" />
              <span className="truncate flex-1">{t("Settings")}</span>
            </Link>

            <button
              type="button"
              onClick={() => signOut({ callbackUrl: "/login" })}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-1.5 text-left text-[12.5px] font-medium text-red-200 hover:bg-red-500/20 hover:text-white transition-colors"
            >
              <LogOut className="h-4 w-4 shrink-0" />
              <span>{t("Logout")}</span>
            </button>
          </nav>
        </div>
      </div>

      {/* Logged-in Seller Summary Footer */}
      <div className="border-t border-[#E5D7C4]/15 bg-[#2a341b] px-3.5 py-2.5">
        <div className="flex items-center gap-2.5">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#6B8E23] text-xs font-bold text-white">
            {(session.user.name || "F").charAt(0).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">{farmLabel}</p>
            <p className="truncate text-[10px] text-[#E5D7C4]/70">{session.user.email}</p>
          </div>
        </div>
        <div className="mt-2 flex items-center justify-between text-[11px]">
          <Link
            href="/marketplace"
            className="text-[#E5D7C4]/80 hover:text-white underline-offset-2 hover:underline"
          >
            {t("Customer Marketplace")} </Link>
          <span
            className={cn(
              "inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold",
              dashMeta?.profile?.locationConfirmed
                ? "bg-[#6B8E23]/35 text-[#E5D7C4]"
                : "bg-amber-500/30 text-amber-200"
            )}
          >
            {dashMeta?.profile?.locationConfirmed ? t("GPS Verified") : t("Location Unset")}
          </span>
        </div>
      </div>
    </div>
  )

  return (
    <div className="min-h-screen bg-[#FDFBF7] dark:bg-background lg:flex">
      {/* Desktop Sticky Flex Sidebar — prevents fixed overlay collision */}
      <aside className="hidden lg:flex lg:w-64 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen shadow-xl z-40">
        {sidebarContent}
      </aside>

      {/* Mobile Drawer Overlay */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/50 backdrop-blur-xs"
            onClick={() => setMobileOpen(false)}
          />
          <aside className="relative z-10 w-72 max-w-[85vw] shadow-2xl">
            {sidebarContent}
          </aside>
        </div>
      )}

      {/* Main Content Area */}
      <div className="flex min-h-screen flex-1 min-w-0 flex-col">
        {/* Top Utility Header */}
        <header className="sticky top-0 z-30 border-b border-[#E5D7C4] bg-white/95 backdrop-blur-md dark:border-border dark:bg-card/95">
          <div className="flex h-16 items-center justify-between gap-3 px-4 sm:px-6 lg:px-8">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setMobileOpen(true)}
                className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5D7C4] text-[#354024] hover:bg-[#E5D7C4]/30 lg:hidden"
                aria-label={t("Open farmer navigation")}
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="truncate text-sm font-bold text-[#354024] dark:text-foreground">
                    {t(activeNavLabel)}
                  </span>
                  <span className="hidden sm:inline-flex items-center rounded-full bg-[#E5D7C4]/60 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-[#354024]">
                    {t(role ?? "FARMER")}
                  </span>
                </div>
                <p className="hidden sm:block truncate text-xs text-muted-foreground">
                  {farmLabel} {t("— Direct-to-Customer Farm Operations")} </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {/* Language Switch */}
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => setLanguage(language === "en" ? "kn" : "en")}
                className="h-8 gap-1.5 border-[#E5D7C4] text-xs font-semibold text-[#354024] hover:bg-[#E5D7C4]/30"
                title={t("Switch interface language (English / Kannada)")}
              >
                <Languages className="h-3.5 w-3.5 text-[#6B8E23]" />
                <span>{language === "en" ? t("EN / ಕನ್ನಡ") : t("ಕನ್ನಡ / EN")}</span>
              </Button>

              {/* Notification Center Bell */}
              <div className="relative">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setNotifOpen((prev) => !prev)}
                  className="relative h-8 w-8 p-0 border-[#E5D7C4] text-[#354024] hover:bg-[#E5D7C4]/30"
                  aria-label={t("Notifications")}
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6B8E23] px-1 text-[10px] font-bold text-white">
                      {unreadCount > 9 ? "9+" : unreadCount}
                    </span>
                  )}
                </Button>

                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-[#E5D7C4] bg-white dark:bg-card shadow-xl z-50 overflow-hidden">
                    <div className="flex items-center justify-between border-b border-border px-4 py-3 bg-[#E5D7C4]/25">
                      <div>
                        <p className="text-xs font-bold text-[#354024] dark:text-foreground">
                          {t("Notifications (")}{unreadCount} {t("unread)")} </p>
                        <p className="text-[11px] text-muted-foreground">{t("Live order & stock alerts")}</p>
                      </div>
                      {unreadCount > 0 && (
                        <button
                          type="button"
                          disabled={markingNotifs}
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#6B8E23] hover:underline disabled:opacity-50"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          {t("Mark all read")} </button>
                      )}
                    </div>

                    <div className="max-h-72 overflow-y-auto divide-y divide-border">
                      {notifications.length === 0 ? (
                        <div className="px-4 py-8 text-center text-xs text-muted-foreground">
                          {t("No notifications yet. Order and low-stock alerts appear here.")} </div>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <div
                            key={n.id}
                            className={cn(
                              "px-4 py-3 text-xs transition-colors",
                              !n.isRead ? "bg-[#6B8E23]/8" : "hover:bg-muted/40"
                            )}
                          >
                            <div className="flex items-start justify-between gap-2">
                              <Link
                                href={n.link || "/farmer/orders"}
                                onClick={() => {
                                  setNotifOpen(false)
                                  if (!n.isRead) handleMarkNotificationRead(n.id)
                                }}
                                className="flex-1"
                              >
                                <p className="font-semibold text-foreground">{n.title}</p>
                                <p className="mt-0.5 text-muted-foreground line-clamp-2">{n.message}</p>
                                <p className="mt-1 text-[10px] text-muted-foreground">
                                  {new Date(n.createdAt).toLocaleString(locale)}
                                </p>
                              </Link>
                              {!n.isRead && (
                                <button
                                  type="button"
                                  onClick={() => handleMarkNotificationRead(n.id)}
                                  className="shrink-0 rounded px-1.5 py-0.5 text-[10px] font-semibold text-[#6B8E23] hover:bg-[#6B8E23]/15"
                                >
                                   {t("Read")} </button>
                              )}
                            </div>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Quick Add Product CTA */}
              <Link href="/farmer/products/new">
                <Button
                  size="sm"
                  className="h-8 gap-1.5 bg-[#6B8E23] hover:bg-[#58761c] text-white text-xs font-semibold"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">{t("Add Product")}</span>
                </Button>
              </Link>
            </div>
          </div>
        </header>

        {/* Page Content */}
        <div className="flex-1">{children}</div>
      </div>
    </div>
  )
}
