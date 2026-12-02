"use client"

import Link from "next/link"
import { useSession } from "next-auth/react"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  Plus,
  Package,
  ShoppingBag,
  TrendingUp,
  IndianRupee,
  CalendarDays,
  Truck,
  Bell,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Sparkles,
  BadgeIndianRupee,
  Boxes,
  QrCode,
  Recycle,
  ArrowRight,
  MapPin,
  Store,
  Loader2,
} from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"
import { toast } from "sonner"
import type { FarmerDashboardPayload } from "@/lib/farmer-analytics"

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to load dashboard")
    return res.json()
  })

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-300",
  PREPARING: "bg-blue-100 text-blue-800 border-blue-300",
  OUT_FOR_DELIVERY: "bg-indigo-100 text-indigo-800 border-indigo-300",
  DELIVERED: "bg-emerald-100 text-emerald-800 border-emerald-300",
  CANCELLED: "bg-rose-100 text-rose-800 border-rose-300",
}

export default function FarmerDashboardPage() {
  const { data: session, status } = useSession()
  const { t } = useLanguage()

  const role = session?.user?.role
  const isSeller = role === "FARMER" || role === "ARTISAN" || role === "ADMIN"

  const {
    data: dashboard,
    error,
    isLoading,
    mutate,
  } = useSWR<FarmerDashboardPayload>(
    status === "authenticated" && isSeller ? "/api/farmer/dashboard" : null,
    fetcher
  )

  const handleMarkNotificationRead = async (notificationId: number) => {
    try {
      const res = await fetch("/api/notifications", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ notificationId }),
      })
      if (res.ok) {
        mutate()
      }
    } catch {
      toast.error("Could not update notification")
    }
  }

  if (status === "loading") {
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
      </div>
    )
  }

  // Unauthenticated onboarding card
  if (status === "unauthenticated" || !session) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 lg:px-8">
        <Card className="border-[#6B8E23] bg-[#FDFBF7] shadow-sm">
          <CardHeader className="text-center pb-4">
            <div className="mx-auto mb-3 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#354024] text-[#E5D7C4]">
              <Store className="h-7 w-7" />
            </div>
            <CardTitle className="text-2xl font-bold text-[#354024]">
              Sell Directly on DirectRoots 2.1
            </CardTitle>
            <CardDescription className="max-w-xl mx-auto">
              Join Karnataka&apos;s direct-to-consumer farm &amp; artisan marketplace. Zero middlemen, 100% transparent pricing control, and route-optimized deliveries.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col sm:flex-row justify-center gap-3 pb-8">
            <Link href="/login">
              <Button className="w-full sm:w-auto bg-[#6B8E23] hover:bg-[#58761c] text-white px-6">
                Sign In to Your Account
              </Button>
            </Link>
            <Link href="/register">
              <Button variant="outline" className="w-full sm:w-auto border-[#6B8E23] text-[#354024]">
                Create Farmer / Artisan Account
              </Button>
            </Link>
          </CardContent>
        </Card>
      </div>
    )
  }

  // Customers are strictly denied access to the Farmer Suite and redirected to Customer Dashboard
  if (!isSeller) {
    if (typeof window !== "undefined") {
      window.location.replace("/customer/dashboard?denied=farmer-access-restricted")
    }
    return (
      <div className="flex min-h-[70vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center px-4">
        <Loader2 className="h-9 w-9 animate-spin text-[#6B8E23] mb-3" />
        <p className="text-sm text-muted-foreground">Loading verified business metrics...</p>
      </div>
    )
  }

  if (error || !dashboard) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-amber-500 mb-3" />
        <h2 className="text-lg font-bold text-[#354024]">Unable to load dashboard metrics</h2>
        <p className="mt-1 text-sm text-muted-foreground">Please refresh to reconnect to the database.</p>
        <Button onClick={() => mutate()} className="mt-4 bg-[#6B8E23] hover:bg-[#58761c] text-white">
          Retry
        </Button>
      </div>
    )
  }

  const { profile, kpis, lowStockList, recentOrders, recentSales, recentNotifications, upcomingCropTasks } =
    dashboard

  const quickActions = [
    { href: "/farmer/products/new", label: "Add Product", icon: Plus, tone: "bg-[#6B8E23] text-white hover:bg-[#58761c]" },
    { href: "/farmer/pricing", label: "Fix Product Rate", icon: BadgeIndianRupee, tone: "bg-[#E5D7C4]/50 text-[#354024] hover:bg-[#E5D7C4]" },
    { href: "/farmer/orders", label: "Manage Orders", icon: ShoppingBag, tone: "bg-[#E5D7C4]/50 text-[#354024] hover:bg-[#E5D7C4]" },
    { href: "/farmer/inventory", label: "Update Stock", icon: Boxes, tone: "bg-[#E5D7C4]/50 text-[#354024] hover:bg-[#E5D7C4]" },
    { href: "/farmer/delivery-map", label: "Route Map", icon: Truck, tone: "bg-[#E5D7C4]/50 text-[#354024] hover:bg-[#E5D7C4]" },
    { href: "/farmer/crop-calendar", label: "Crop Calendar", icon: CalendarDays, tone: "bg-[#E5D7C4]/50 text-[#354024] hover:bg-[#E5D7C4]" },
    { href: "/farmer/surplus", label: "Surplus Rescue", icon: Recycle, tone: "bg-[#E5D7C4]/50 text-[#354024] hover:bg-[#E5D7C4]" },
    { href: "/farmer/traceability", label: "QR Batch Passport", icon: QrCode, tone: "bg-[#E5D7C4]/50 text-[#354024] hover:bg-[#E5D7C4]" },
  ]

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Executive Banner */}
      <div
        className="rounded-2xl border border-[#6B8E23]/40 bg-[#354024] p-6 text-[#E5D7C4] shadow-sm"
        style={{ background: "linear-gradient(135deg, #354024 0%, #475631 100%)" }}
      >
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <p className="text-xs font-bold uppercase tracking-wider text-[#E5D7C4]/80">
              {t("Welcome back")} • {profile.role} BUSINESS OVERVIEW
            </p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-white tracking-tight">
              {profile.farmName}
            </h1>
            <p className="mt-1 text-sm text-[#E5D7C4]/90">
              Zero platform commission • 100% farmer price control • Real-time PostgreSQL order &amp; inventory tracking
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Link href={`/producers/${profile.id}`}>
              <Button size="sm" className="bg-[#E5D7C4] hover:bg-white text-[#354024] font-semibold gap-1.5">
                <Store className="h-4 w-4" />
                View Storefront
              </Button>
            </Link>
            <Link href="/farmer/insights">
              <Button size="sm" className="bg-[#6B8E23] hover:bg-[#58761c] text-white gap-1.5">
                <Sparkles className="h-4 w-4" />
                AI Business Insights
              </Button>
            </Link>
          </div>
        </div>

        {/* Setup Warning if Farm Location Unconfirmed */}
        {!profile.locationConfirmed && (
          <div className="mt-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-300/40 bg-amber-500/20 px-4 py-3 text-xs text-amber-100">
            <div className="flex items-center gap-2">
              <MapPin className="h-4 w-4 shrink-0 text-amber-200" />
              <span>
                Your exact farm GPS coordinates are not yet confirmed. Customers within 50 km find you accurately once set on your profile map.
              </span>
            </div>
            <Link href="/profile" className="shrink-0 font-semibold text-white underline underline-offset-2">
              Confirm Location
            </Link>
          </div>
        )}
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Total Sales (Active)
            </CardTitle>
            <IndianRupee className="h-4 w-4 text-[#6B8E23]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#354024] dark:text-foreground">
              ₹{kpis.totalSales.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Settled: <span className="font-semibold text-emerald-700">₹{kpis.settledEarnings.toLocaleString("en-IN")}</span> • Pending: ₹{kpis.pendingSettlement.toLocaleString("en-IN")}
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Today&apos;s &amp; Monthly Earnings
            </CardTitle>
            <TrendingUp className="h-4 w-4 text-[#6B8E23]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#354024] dark:text-foreground">
              ₹{kpis.monthlyEarnings.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
              <span className="ml-1.5 text-xs font-normal text-muted-foreground">/ mo</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              Today: <span className="font-semibold text-[#354024]">₹{kpis.todayEarnings.toLocaleString("en-IN", { minimumFractionDigits: 2 })}</span> • 7d: ₹{kpis.weeklyEarnings.toLocaleString("en-IN")}
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Catalog &amp; Stock Health
            </CardTitle>
            <Package className="h-4 w-4 text-[#6B8E23]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#354024] dark:text-foreground">
              {kpis.activeProducts} <span className="text-sm font-normal text-muted-foreground">/ {kpis.totalProducts} Active</span>
            </div>
            <p className="mt-1 text-xs">
              {kpis.lowStockProducts > 0 ? (
                <span className="font-semibold text-amber-700">{kpis.lowStockProducts} low-stock (&le;5 units)</span>
              ) : (
                <span className="text-emerald-700 font-medium">All active stock levels healthy</span>
              )}
              {kpis.inactiveProducts > 0 && (
                <span className="text-muted-foreground"> • {kpis.inactiveProducts} inactive</span>
              )}
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
              Orders Pipeline
            </CardTitle>
            <ShoppingBag className="h-4 w-4 text-[#6B8E23]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#354024] dark:text-foreground">
              {kpis.pendingOrders} <span className="text-sm font-normal text-muted-foreground">Pending</span>
            </div>
            <p className="mt-1 text-xs text-muted-foreground">
              <span className="font-semibold text-emerald-700">{kpis.completedOrders} Completed</span> • {kpis.preparingOrders + kpis.outForDeliveryOrders} In Progress
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Actions Strip */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader className="pb-3">
          <CardTitle className="text-sm font-bold text-[#354024]">Quick Business Actions</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-4 xl:grid-cols-8">
            {quickActions.map((act) => {
              const Icon = act.icon
              return (
                <Link
                  key={act.href}
                  href={act.href}
                  className={`flex flex-col items-center justify-center gap-1.5 rounded-xl px-3 py-3 text-center text-xs font-semibold transition-colors ${act.tone}`}
                >
                  <Icon className="h-4 w-4" />
                  <span className="leading-tight">{act.label}</span>
                </Link>
              )
            })}
          </div>
        </CardContent>
      </Card>

      {/* Main Workspace Split: Recent Customer Orders & Recent Sales */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Recent Customer Orders */}
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base font-bold text-[#354024]">Recent Customer Orders</CardTitle>
              <CardDescription className="text-xs">Live orders requiring preparation or delivery</CardDescription>
            </div>
            <Link href="/farmer/orders">
              <Button variant="ghost" size="sm" className="text-xs text-[#6B8E23] hover:text-[#354024] gap-1">
                All Orders <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {recentOrders.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E5D7C4] py-10 text-center">
                <ShoppingBag className="mx-auto h-8 w-8 text-muted-foreground/50 mb-2" />
                <p className="text-sm font-medium text-muted-foreground">No customer orders yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  List fresh produce or artisan crafts so local customers can order.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentOrders.map((ord) => (
                  <div
                    key={ord.orderId}
                    className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 rounded-xl border border-[#E5D7C4]/80 bg-white dark:bg-card p-3.5"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <span className="text-sm font-bold text-[#354024]">Order #{ord.orderId}</span>
                        <span
                          className={`inline-flex rounded-full border px-2 py-0.5 text-[10px] font-semibold ${
                            STATUS_BADGE[ord.status] || "bg-muted text-muted-foreground"
                          }`}
                        >
                          {ord.status.replaceAll("_", " ")}
                        </span>
                      </div>
                      <p className="mt-1 text-xs text-muted-foreground truncate">
                        {ord.customerName} • {ord.items.map((it) => `${it.productName} × ${it.quantity}`).join(", ")}
                      </p>
                      <p className="text-[11px] text-muted-foreground">
                        {new Date(ord.createdAt).toLocaleDateString("en-IN", { day: "2-digit", month: "short", year: "numeric" })} • {ord.deliveryType === "PICKUP_POINT" ? `Pickup (${ord.pickupPointName || "Hub"})` : "Home Delivery"}
                      </p>
                    </div>
                    <div className="text-left sm:text-right shrink-0">
                      <p className="text-sm font-bold text-[#354024]">₹{ord.farmerSubtotal.toFixed(2)}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {ord.paymentProvider} • {ord.paymentStatus.replaceAll("_", " ")}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Recent Sales & Settlements */}
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <div>
              <CardTitle className="text-base font-bold text-[#354024]">Recent Sales &amp; Settlements</CardTitle>
              <CardDescription className="text-xs">Verified direct-to-farm revenue ledger</CardDescription>
            </div>
            <Link href="/farmer/earnings">
              <Button variant="ghost" size="sm" className="text-xs text-[#6B8E23] hover:text-[#354024] gap-1">
                Full Ledger <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </CardHeader>
          <CardContent>
            {recentSales.length === 0 ? (
              <div className="rounded-xl border border-dashed border-[#E5D7C4] py-10 text-center">
                <IndianRupee className="mx-auto h-8 w-8 text-muted-foreground/50 mb-2" />
                <p className="text-sm font-medium text-muted-foreground">No completed or active sales yet</p>
                <p className="text-xs text-muted-foreground mt-1">
                  Sales settlements appear here automatically when customers check out.
                </p>
              </div>
            ) : (
              <div className="space-y-3">
                {recentSales.map((sale) => (
                  <div
                    key={sale.orderId}
                    className="flex items-center justify-between gap-3 rounded-xl border border-[#E5D7C4]/80 bg-white dark:bg-card p-3.5"
                  >
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#354024] truncate">
                        #{sale.orderId} — {sale.items[0]?.productName}
                        {sale.items.length > 1 ? ` +${sale.items.length - 1} more` : ""}
                      </p>
                      <p className="text-xs text-muted-foreground">
                        {sale.itemCount} unit(s) • Net 100% yours (₹0 platform fee)
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-bold text-[#354024]">₹{sale.farmerSubtotal.toFixed(2)}</p>
                      {sale.settlementStatus === "SETTLED" ? (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700">
                          <CheckCircle2 className="h-3 w-3" /> Settled
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                          <Clock className="h-3 w-3" /> Pending Settlement
                        </span>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>

      {/* Bottom Operational Alerts Grid: Notifications, Low Stock & Crop Tasks */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Notifications */}
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-sm font-bold text-[#354024] flex items-center gap-2">
              <Bell className="h-4 w-4 text-[#6B8E23]" />
              Important Notifications
            </CardTitle>
            {kpis.unreadNotificationsCount > 0 && (
              <span className="rounded-full bg-[#6B8E23] px-2 py-0.5 text-[10px] font-bold text-white">
                {kpis.unreadNotificationsCount} Unread
              </span>
            )}
          </CardHeader>
          <CardContent>
            {recentNotifications.length === 0 ? (
              <p className="py-6 text-center text-xs text-muted-foreground">
                No notifications at this time.
              </p>
            ) : (
              <div className="space-y-2.5">
                {recentNotifications.slice(0, 4).map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border p-3 text-xs ${
                      n.isRead ? "border-border bg-muted/20" : "border-[#6B8E23]/40 bg-[#6B8E23]/8"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="font-semibold text-[#354024]">{n.title}</p>
                      {!n.isRead && (
                        <button
                          type="button"
                          onClick={() => handleMarkNotificationRead(n.id)}
                          className="text-[10px] font-semibold text-[#6B8E23] hover:underline shrink-0"
                        >
                          Mark read
                        </button>
                      )}
                    </div>
                    <p className="mt-1 text-muted-foreground line-clamp-2">{n.message}</p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Low Stock Warnings */}
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-sm font-bold text-[#354024] flex items-center gap-2">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              Low-Stock Alerts
            </CardTitle>
            <Link href="/farmer/inventory" className="text-xs font-semibold text-[#6B8E23] hover:underline">
              Manage Inventory
            </Link>
          </CardHeader>
          <CardContent>
            {lowStockList.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                <CheckCircle2 className="mx-auto h-6 w-6 text-emerald-600 mb-1.5" />
                No products are critically low (&le;5 units).
              </div>
            ) : (
              <div className="space-y-2.5">
                {lowStockList.slice(0, 5).map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/60 px-3 py-2.5 text-xs"
                  >
                    <div className="min-w-0 pr-2">
                      <p className="font-semibold text-[#354024] truncate">{item.name}</p>
                      <p className="text-[11px] text-muted-foreground">{item.category}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="font-bold text-amber-800">
                        {item.stock} {item.unit} left
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Upcoming Crop Activities */}
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-3">
            <CardTitle className="text-sm font-bold text-[#354024] flex items-center gap-2">
              <CalendarDays className="h-4 w-4 text-[#6B8E23]" />
              Crop Schedule Tasks
            </CardTitle>
            <Link href="/farmer/crop-calendar" className="text-xs font-semibold text-[#6B8E23] hover:underline">
              Open Calendar
            </Link>
          </CardHeader>
          <CardContent>
            {upcomingCropTasks.length === 0 ? (
              <div className="py-6 text-center text-xs text-muted-foreground">
                No upcoming crop activities scheduled. Add your active crops in Crop Calendar.
              </div>
            ) : (
              <div className="space-y-2.5">
                {upcomingCropTasks.map((task) => (
                  <div
                    key={task.id}
                    className={`rounded-lg border px-3 py-2.5 text-xs ${
                      task.isOverdue
                        ? "border-rose-200 bg-rose-50/60"
                        : "border-[#E5D7C4] bg-white"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="font-semibold text-[#354024] truncate">{task.title}</p>
                      <span
                        className={`shrink-0 rounded px-1.5 py-0.5 text-[10px] font-bold ${
                          task.isOverdue
                            ? "bg-rose-100 text-rose-800"
                            : "bg-[#E5D7C4]/60 text-[#354024]"
                        }`}
                      >
                        {task.isOverdue
                          ? "Overdue"
                          : new Date(task.dueDate).toLocaleDateString("en-IN", { day: "2-digit", month: "short" })}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted-foreground">
                      {task.cropName} • {task.stage.replaceAll("_", " ")}
                    </p>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
