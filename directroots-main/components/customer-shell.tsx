"use client"

import React, { useEffect, useRef, useState, Suspense } from "react"
import Link from "next/link"
import { usePathname, useRouter, useSearchParams } from "next/navigation"
import { signOut, useSession } from "next-auth/react"
import useSWR from "swr"
import {
  LayoutDashboard,
  Store,
  ShoppingBag,
  Truck,
  Heart,
  TrendingDown,
  ShoppingCart,
  CreditCard,
  Star,
  Sparkles,
  ChefHat,
  QrCode,
  Wallet,
  User,
  MapPin,
  Bell,
  ShieldCheck,
  Sprout,
  LogOut,
  Search,
  Menu,
  X,
  Leaf,
  Scale,
  Users,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldAlert,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { useCart } from "@/lib/cart-context"
import { useLanguage } from "@/lib/LanguageContext"
import { cn } from "@/lib/utils"
import { toast } from "sonner"

interface NavItem {
  label: string
  href: string
  icon: React.ComponentType<{ className?: string }>
  badgeKey?: "cart" | "notifications"
  exact?: boolean
}

/**
 * DirectRoots 2.1 — 20 Verified Customer Navigation Features
 * Strictly separates Customer and Farmer experiences.
 */
const MAIN_NAV: NavItem[] = [
  { label: "Dashboard", href: "/customer/dashboard", icon: LayoutDashboard, exact: true },
  { label: "Marketplace", href: "/marketplace", icon: Store },
  { label: "My Cart", href: "/cart", icon: ShoppingCart, badgeKey: "cart" },
  { label: "My Orders", href: "/customer/orders", icon: ShoppingBag, exact: true },
  { label: "Order Tracking", href: "/customer/orders?tab=active", icon: Truck },
  { label: "Wishlist", href: "/customer/wishlist", icon: Heart },
  { label: "Price Watch", href: "/customer/price-watch", icon: TrendingDown },
  { label: "Payments & Refunds", href: "/customer/payments", icon: CreditCard },
  { label: "AI Shopping Assistant", href: "/customer/ai-assistant", icon: Sparkles },
  { label: "Recipe to Cart", href: "/customer/recipe-to-cart", icon: ChefHat },
  { label: "Product Comparison", href: "/customer/compare", icon: Scale },
  { label: "Grocery Budget", href: "/customer/budget", icon: Wallet },
  { label: "Group Ordering", href: "/customer/group-orders", icon: Users },
  { label: "QR Traceability", href: "/customer/traceability", icon: QrCode },
  { label: "My Reviews", href: "/customer/reviews", icon: Star },
]

const ACCOUNT_NAV: NavItem[] = [
  { label: "Notifications", href: "/customer/notifications", icon: Bell, badgeKey: "notifications" },
  { label: "My Addresses", href: "/customer/addresses", icon: MapPin },
  { label: "My Profile", href: "/customer/profile", icon: User },
  { label: "Settings", href: "/customer/security", icon: ShieldCheck },
  { label: "Become a Farmer", href: "/customer/become-farmer", icon: Sprout },
]

const jsonFetcher = (url: string) =>
  fetch(url).then((res) => (res.ok ? res.json() : null))

function AccessDeniedBanner() {
  const { t } = useLanguage()
  const searchParams = useSearchParams()
  const hasDenied = searchParams?.get("denied") === "farmer-access-restricted"

  useEffect(() => {
    if (hasDenied) {
      toast.error(
        t("Access Denied: Farmer Business Suite is restricted to registered producer accounts. You have been redirected to your Customer Dashboard."),
        { id: "farmer-access-denied", duration: 6000 }
      )
    }
  }, [hasDenied])

  if (!hasDenied) return null

  return (
    <div className="mb-5 rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-800 flex items-start gap-3 shadow-xs">
      <ShieldAlert className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
      <div className="space-y-1">
        <p className="font-bold text-sm text-rose-900">{t("Access Restricted — Producer Accounts Only")}</p>
        <p>
          {t("The Farmer Business Dashboard and seller management tools are strictly restricted to verified farmers and artisans. You have been safely redirected to your Customer Dashboard. If you are an agricultural grower or rural artisan, apply anytime via")}{" "}
          <Link href="/customer/become-farmer" className="font-semibold underline text-rose-900 hover:text-rose-950">
            {t("Become a Farmer")} </Link>.
        </p>
      </div>
    </div>
  )
}

export function CustomerShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  const router = useRouter()
  const { data: session, status } = useSession()
  const { items } = useCart()
  const { language, setLanguage, t } = useLanguage()

  const [mobileDrawerOpen, setMobileDrawerOpen] = useState(false)
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false)
  const [searchQuery, setSearchQuery] = useState("")
  const mainContainerRef = useRef<HTMLDivElement>(null)
  const closeDrawerBtnRef = useRef<HTMLButtonElement>(null)

  const cartCount = items.reduce((sum, item) => sum + item.quantity, 0)

  const isCustomer = session?.user?.role === "CUSTOMER"

  const { data: headerSummary } = useSWR<{
    customer?: { address?: string | null; name?: string; profileImage?: string | null }
    kpis?: { unreadNotifications?: number }
  }>(status === "authenticated" && isCustomer ? "/api/customer/dashboard" : null, jsonFetcher, {
    revalidateOnFocus: false,
  })

  const { data: unreadData } = useSWR<{ notifications?: unknown[] }>(
    status === "authenticated" && isCustomer ? "/api/notifications?unreadOnly=true" : null,
    jsonFetcher,
    { refreshInterval: 60000 }
  )

  const unreadCount = Array.isArray(unreadData?.notifications)
    ? unreadData.notifications.length
    : headerSummary?.kpis?.unreadNotifications ?? 0

  useEffect(() => {
    if (status === "unauthenticated") {
      router.replace(`/login?callbackUrl=${encodeURIComponent(pathname || "/customer/dashboard")}`)
    } else if (status === "authenticated" && !isCustomer) {
      if (session?.user?.role === "ADMIN") router.replace("/admin")
      else router.replace("/farmer")
    }
  }, [status, isCustomer, session?.user?.role, pathname, router])

  // Manage mobile drawer keyboard dismissal & inert background per WCAG/modern-web-guidance
  useEffect(() => {
    const el = mainContainerRef.current as (HTMLDivElement & { inert?: boolean }) | null
    if (el) {
      el.inert = mobileDrawerOpen
    }
    if (!mobileDrawerOpen) return

    closeDrawerBtnRef.current?.focus()
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileDrawerOpen(false)
      }
    }
    window.addEventListener("keydown", onKeyDown)
    return () => {
      window.removeEventListener("keydown", onKeyDown)
      if (el) el.inert = false
    }
  }, [mobileDrawerOpen])

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    const q = searchQuery.trim()
    router.push(q ? `/marketplace?search=${encodeURIComponent(q)}` : "/marketplace")
  }

  const isItemActive = (item: NavItem) => {
    const cleanHref = item.href.split("?")[0]
    if (item.exact) {
      if (cleanHref === "/customer/dashboard" || cleanHref === "/customer") {
        return pathname === "/customer/dashboard" || pathname === "/customer"
      }
      return pathname === cleanHref
    }
    return pathname === cleanHref || pathname?.startsWith(`${cleanHref}/`)
  }

  const userName = headerSummary?.customer?.name || session?.user?.name || "Customer"
  const initials = userName
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((s) => s[0]?.toUpperCase())
    .join("")

  if (status === "loading" || (status === "authenticated" && !isCustomer)) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#F8F5F0]">
        <div className="text-center space-y-2">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#354024] text-[#E5D7C4] animate-pulse">
            <Leaf className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-[#354024]">{t("Loading DirectRoots Customer Hub...")}</p>
        </div>
      </div>
    )
  }

  const renderNavSection = (title: string, navItems: NavItem[], compact: boolean) => (
    <div className="space-y-1">
      {!compact && (
        <p className="px-3 pb-1 pt-2 text-[11px] font-bold uppercase tracking-wider text-[#E5D7C4]/60">
          {t(title)}
        </p>
      )}
      {navItems.map((item) => {
        const Icon = item.icon
        const active = isItemActive(item)
        const badgeValue =
          item.badgeKey === "cart"
            ? cartCount
            : item.badgeKey === "notifications"
            ? unreadCount
            : 0

        return (
          <Link
            key={item.href + item.label}
            href={item.href}
            onClick={() => setMobileDrawerOpen(false)}
            title={compact ? t(item.label) : undefined}
            className={cn(
              "group flex items-center justify-between rounded-xl px-3 py-2 text-sm font-medium transition-colors",
              active
                ? "bg-[#6B8E23] text-white shadow-sm"
                : "text-[#E5D7C4]/90 hover:bg-white/10 hover:text-white"
            )}
          >
            <span className={cn("flex items-center gap-3 min-w-0", compact && "justify-center w-full")}>
              <Icon className="h-4 w-4 shrink-0" />
              {!compact && <span className="truncate">{t(item.label)}</span>}
            </span>
            {!compact && badgeValue > 0 && (
              <span
                className={cn(
                  "ml-2 inline-flex min-w-5 items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold",
                  active ? "bg-white text-[#354024]" : "bg-[#6B8E23] text-white"
                )}
              >
                {badgeValue > 99 ? "99+" : badgeValue}
              </span>
            )}
          </Link>
        )
      })}
    </div>
  )

  return (
    <div className="flex min-h-screen w-full max-w-full overflow-x-clip bg-[#F8F5F0] text-[#1D2816]">
      {/* Desktop Collapsible Sidebar */}
      <aside
        aria-label={t("Customer account navigation")}
        className={cn(
          "hidden lg:flex lg:flex-col lg:shrink-0 bg-[#354024] text-[#E5D7C4] border-r border-[#273019] transition-all duration-200 sticky top-0 h-screen",
          sidebarCollapsed ? "lg:w-20" : "lg:w-68"
        )}
      >
        {/* Brand Header */}
        <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
          <Link href="/customer/dashboard" className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#6B8E23] text-white">
              <Leaf className="h-5 w-5" />
            </div>
            {!sidebarCollapsed && (
              <div className="min-w-0">
                <p className="text-base font-bold tracking-tight text-white truncate">{t("DirectRoots")}</p>
                <p className="text-[11px] text-[#E5D7C4]/70 truncate">{t("Customer Hub 2.1")}</p>
              </div>
            )}
          </Link>
          <button
            type="button"
            onClick={() => setSidebarCollapsed((c) => !c)}
            aria-label={sidebarCollapsed ? t("Expand sidebar") : t("Collapse sidebar")}
            className="rounded-lg p-1.5 text-[#E5D7C4]/80 hover:bg-white/10 hover:text-white"
          >
            {sidebarCollapsed ? <PanelLeftOpen className="h-4 w-4" /> : <PanelLeftClose className="h-4 w-4" />}
          </button>
        </div>

        {/* Scrollable Navigation Links (All 20 Customer Items) */}
        <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
          {renderNavSection("Main Shopping", MAIN_NAV, sidebarCollapsed)}
          <div className="border-t border-white/10 pt-2">
            {renderNavSection("Account & Settings", ACCOUNT_NAV, sidebarCollapsed)}
          </div>
        </nav>

        {/* Footer / Logout */}
        <div className="border-t border-white/10 p-3">
          <button
            type="button"
            onClick={() => signOut({ callbackUrl: "/login" })}
            className={cn(
              "flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#E5D7C4] hover:bg-rose-500/20 hover:text-rose-200 transition-colors",
              sidebarCollapsed && "justify-center"
            )}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!sidebarCollapsed && <span>{t("Logout")}</span>}
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Drawer */}
      {mobileDrawerOpen && (
        <div className="fixed inset-0 z-50 flex lg:hidden">
          <button
            type="button"
            aria-label={t("Close navigation menu")}
            onClick={() => setMobileDrawerOpen(false)}
            className="fixed inset-0 bg-black/50 backdrop-blur-[1px]"
          />
          <aside
            id="customer-mobile-drawer"
            role="dialog"
            aria-modal="true"
            aria-label={t("Customer navigation menu")}
            className="relative z-10 flex w-72 max-w-[85vw] flex-col bg-[#354024] text-[#E5D7C4] h-full shadow-2xl"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-4 py-4">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#6B8E23] text-white">
                  <Leaf className="h-5 w-5" />
                </div>
                <div>
                  <p className="font-bold text-white">{t("DirectRoots")}</p>
                  <p className="text-[11px] text-[#E5D7C4]/70">{t("Customer Account")}</p>
                </div>
              </div>
              <button
                ref={closeDrawerBtnRef}
                type="button"
                onClick={() => setMobileDrawerOpen(false)}
                aria-label={t("Close menu")}
                className="rounded-lg p-1.5 text-[#E5D7C4] hover:bg-white/10"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <nav className="flex-1 overflow-y-auto px-3 py-3 space-y-4">
              {renderNavSection("Main Shopping", MAIN_NAV, false)}
              <div className="border-t border-white/10 pt-2">
                {renderNavSection("Account & Settings", ACCOUNT_NAV, false)}
              </div>
            </nav>

            <div className="border-t border-white/10 p-3">
              <button
                type="button"
                onClick={() => signOut({ callbackUrl: "/login" })}
                className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium text-[#E5D7C4] hover:bg-rose-500/20"
              >
                <LogOut className="h-4 w-4" />
                <span>{t("Logout")}</span>
              </button>
            </div>
          </aside>
        </div>
      )}

      {/* Main Content Shell */}
      <div ref={mainContainerRef} className="flex min-w-0 max-w-full flex-1 flex-col overflow-x-clip">
        {/* Top Bar */}
        <header className="sticky top-0 z-30 w-full max-w-full border-b border-[#E5D7C4] bg-white/95 backdrop-blur-sm">
          <div className="flex flex-wrap items-center justify-between gap-2.5 px-3 py-3 sm:gap-3 sm:px-4 lg:px-8">
            <div className="flex items-center gap-2.5 min-w-0">
              <Button
                type="button"
                variant="outline"
                size="icon"
                aria-expanded={mobileDrawerOpen}
                aria-controls="customer-mobile-drawer"
                aria-label={t("Open customer navigation menu")}
                onClick={() => setMobileDrawerOpen(true)}
                className="lg:hidden border-[#E5D7C4] text-[#354024]"
              >
                <Menu className="h-5 w-5" />
              </Button>

              <Link
                href="/customer/addresses"
                className="hidden sm:inline-flex items-center gap-1.5 rounded-full border border-[#E5D7C4] bg-[#F8F5F0] px-3 py-1.5 text-xs font-medium text-[#354024] hover:border-[#6B8E23] max-w-[260px]"
              >
                <MapPin className="h-3.5 w-3.5 shrink-0 text-[#6B8E23]" />
                <span className="truncate">
                  {headerSummary?.customer?.address || "Set delivery location"}
                </span>
              </Link>
            </div>

            {/* Header Search Bar */}
            <form onSubmit={handleSearchSubmit} className="order-3 w-full min-w-0 md:order-2 md:max-w-md md:flex-1">
              <div className="relative min-w-0">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <label htmlFor="customer-header-search" className="sr-only">
                  {t("Search farm products")} </label>
                <Input
                  id="customer-header-search"
                  name="q"
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder={t("Search tomatoes, millets, organic honey, dairy...")}
                  className="h-9 w-full min-w-0 bg-[#F8F5F0] pl-9 pr-20 border-[#E5D7C4] focus-visible:ring-[#6B8E23]"
                />
                <button
                  type="submit"
                  className="absolute right-1 top-1/2 -translate-y-1/2 rounded-md bg-[#6B8E23] px-2.5 py-1 text-xs font-semibold text-white hover:bg-[#55731b]"
                >
                  {t("Search")} </button>
              </div>
            </form>

            {/* Quick Utilities */}
            <div className="order-2 md:order-3 flex shrink-0 items-center gap-1.5 sm:gap-2">
              <div className="hidden sm:flex items-center rounded-lg border border-[#E5D7C4] overflow-hidden text-xs font-semibold">
                <button
                  type="button"
                  onClick={() => setLanguage("en")}
                  className={cn(
                    "px-2 py-1 transition-colors",
                    language === "en" ? "bg-[#354024] text-white" : "text-[#354024] hover:bg-[#F8F5F0]"
                  )}
                >
                  EN </button>
                <button
                  type="button"
                  onClick={() => setLanguage("kn")}
                  className={cn(
                    "px-2 py-1 transition-colors",
                    language === "kn" ? "bg-[#354024] text-white" : "text-[#354024] hover:bg-[#F8F5F0]"
                  )}
                >
                  ಕನ್ನಡ
                </button>
              </div>

              <Link
                href="/customer/notifications"
                aria-label={t("Notifications")}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5D7C4] text-[#354024] hover:bg-[#F8F5F0]"
              >
                <Bell className="h-4 w-4" />
                {unreadCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#6B8E23] px-1 text-[10px] font-bold text-white">
                    {unreadCount > 9 ? "9+" : unreadCount}
                  </span>
                )}
              </Link>

              <Link
                href="/cart"
                aria-label={t("Shopping cart")}
                className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg border border-[#E5D7C4] text-[#354024] hover:bg-[#F8F5F0]"
              >
                <ShoppingCart className="h-4 w-4" />
                {cartCount > 0 && (
                  <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#354024] px-1 text-[10px] font-bold text-white">
                    {cartCount > 9 ? "9+" : cartCount}
                  </span>
                )}
              </Link>

              <Link
                href="/customer/profile"
                className="flex items-center gap-2 rounded-full border border-[#E5D7C4] bg-[#F8F5F0] py-1 pl-1 pr-2.5 hover:border-[#6B8E23]"
              >
                {headerSummary?.customer?.profileImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={headerSummary.customer.profileImage}
                    alt={userName}
                    className="h-7 w-7 rounded-full object-cover"
                  />
                ) : (
                  <span className="flex h-7 w-7 items-center justify-center rounded-full bg-[#6B8E23] text-xs font-bold text-white">
                    {initials || "C"}
                  </span>
                )}
                <span className="hidden sm:inline text-xs font-semibold text-[#354024] max-w-[110px] truncate">
                  {userName}
                </span>
              </Link>
            </div>
          </div>
        </header>

        {/* Page Body with Suspended Access Denied Notifier */}
        <div className="min-w-0 max-w-full flex-1 px-3 py-5 pb-24 sm:px-4 sm:py-6 lg:px-8 lg:pb-10">
          <Suspense fallback={null}>
            <AccessDeniedBanner />
          </Suspense>
          {children}
        </div>

        {/* Mobile Bottom Quick Nav */}
        <nav
          aria-label={t("Quick customer mobile navigation")}
          className="fixed bottom-0 left-0 right-0 z-30 flex items-center justify-around border-t border-[#E5D7C4] bg-white py-2 shadow-lg md:hidden"
        >
          <Link
            href="/customer/dashboard"
            className={cn(
              "flex flex-col items-center gap-0.5 text-[11px] font-medium",
              pathname === "/customer/dashboard" || pathname === "/customer" ? "text-[#6B8E23]" : "text-[#5e6b54]"
            )}
          >
            <LayoutDashboard className="h-5 w-5" />
            <span>{t("Home")}</span>
          </Link>
          <Link
            href="/marketplace"
            className={cn(
              "flex flex-col items-center gap-0.5 text-[11px] font-medium",
              pathname?.startsWith("/marketplace") ? "text-[#6B8E23]" : "text-[#5e6b54]"
            )}
          >
            <Store className="h-5 w-5" />
            <span>{t("Shop")}</span>
          </Link>
          <Link
            href="/customer/orders"
            className={cn(
              "flex flex-col items-center gap-0.5 text-[11px] font-medium",
              pathname?.startsWith("/customer/orders") ? "text-[#6B8E23]" : "text-[#5e6b54]"
            )}
          >
            <ShoppingBag className="h-5 w-5" />
            <span>{t("Orders")}</span>
          </Link>
          <Link
            href="/customer/ai-assistant"
            className={cn(
              "flex flex-col items-center gap-0.5 text-[11px] font-medium",
              pathname?.startsWith("/customer/ai-assistant") ? "text-[#6B8E23]" : "text-[#5e6b54]"
            )}
          >
            <Sparkles className="h-5 w-5" />
            <span>{t("AI Help")}</span>
          </Link>
          <Link
            href="/customer/profile"
            className={cn(
              "flex flex-col items-center gap-0.5 text-[11px] font-medium",
              pathname?.startsWith("/customer/profile") ? "text-[#6B8E23]" : "text-[#5e6b54]"
            )}
          >
            <User className="h-5 w-5" />
            <span>{t("Profile")}</span>
          </Link>
        </nav>
      </div>
    </div>
  )
}
