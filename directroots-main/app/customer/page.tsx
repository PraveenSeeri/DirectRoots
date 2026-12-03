"use client"

import Link from "next/link"
import useSWR from "swr"
import {
  ShoppingBag,
  Truck,
  Heart,
  IndianRupee,
  MapPin,
  Sparkles,
  ChefHat,
  Scale,
  Wallet,
  ArrowRight,
  Clock,
  Store,
  TrendingUp,
  Leaf,
  Eye,
  AlertCircle,
  Loader2,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { CustomerProductTile, type CustomerDashboardProduct } from "@/components/customer-product-tile"
import { useLanguage } from "@/lib/LanguageContext"

interface DashboardResponse {
  customer: {
    id: number
    name: string
    email: string
    profileImage: string | null
    address: string | null
    hasConfirmedLocation: boolean
  }
  kpis: {
    totalOrders: number
    activeOrders: number
    deliveredOrders: number
    cancelledOrders: number
    wishlistCount: number
    wishlistPriceDropsCount: number
    potentialWishlistSavings: number
    cartItemsCount: number
    unreadNotifications: number
    monthlySpend: number
    monthlyBudgetLimit: number
  }
  activeOrders: Array<{
    id: number
    total: number
    status: string
    deliveryType: string
    createdAt: string
    pickupPoint?: { name: string } | null
    items: Array<{
      id: number
      quantity: number
      price: number
      product?: { id: number; name: string; unit: string } | null
    }>
  }>
  sections: {
    recentlyPurchased: CustomerDashboardProduct[]
    recommended: CustomerDashboardProduct[]
    trending: Array<CustomerDashboardProduct & { orderUnitsSold?: number }>
    nearbyLocationSet: boolean
    nearby: CustomerDashboardProduct[]
    seasonal: CustomerDashboardProduct[]
    recentlyViewed: CustomerDashboardProduct[]
    surplusOffers: Array<{
      id: number
      title: string
      category: string
      unit: string
      quantityRemaining: number
      discountPrice: number
      expiresAt: string
      farmerName: string
    }>
  }
}

const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) {
    const err = await res.json().catch(() => ({}))
    throw new Error(err.error || "Unable to load customer dashboard.")
  }
  return res.json()
}

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-200",
  PREPARING: "bg-blue-100 text-blue-800 border-blue-200",
  OUT_FOR_DELIVERY: "bg-emerald-100 text-emerald-800 border-emerald-200",
  DELIVERED: "bg-[#eaf3e9] text-[#354024] border-[#c8dcc2]",
  CANCELLED: "bg-rose-100 text-rose-800 border-rose-200",
}

function ProductSection({
  title,
  subtitle,
  icon: Icon,
  items,
  emptyMessage,
  actionHref,
  actionLabel,
}: {
  title: string
  subtitle: string
  icon: React.ComponentType<{ className?: string }>
  items: CustomerDashboardProduct[]
  emptyMessage: string
  actionHref?: string
  actionLabel?: string
}) {
  const { t } = useLanguage()
  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#354024] text-[#E5D7C4]">
            <Icon className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-lg font-bold text-[#1D2816]">{title}</h2>
            <p className="text-xs text-[#5e6b54]">{subtitle}</p>
          </div>
        </div>
        {actionHref && actionLabel && (
          <Link
            href={actionHref}
            className="inline-flex items-center gap-1 text-xs font-semibold text-[#6B8E23] hover:text-[#354024]"
          >
            {actionLabel} <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        )}
      </div>

      {items.length > 0 ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {items.slice(0, 4).map((product) => (
            <CustomerProductTile key={product.id} product={product} />
          ))}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-[#d7c6b0] bg-white/80 p-6 text-center text-sm text-[#5e6b54]">
          {emptyMessage}
        </div>
      )}
    </section>
  )
}

export default function CustomerDashboardPage() {
  const { t, locale } = useLanguage()
  const { data, error, isLoading, mutate } = useSWR<DashboardResponse>(
    "/api/customer/dashboard",
    fetcher
  )

  if (isLoading) {
    return (
      <div className="space-y-6">
        <div className="h-36 rounded-3xl bg-[#354024]/10 animate-pulse" />
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[1, 2, 3, 4].map((n) => (
            <div key={n} className="h-28 rounded-2xl bg-white border border-[#E5D7C4] animate-pulse" />
          ))}
        </div>
        <div className="flex items-center justify-center py-10 text-sm text-[#5e6b54] gap-2">
          <Loader2 className="h-4 w-4 animate-spin text-[#6B8E23]" />
          {t("Loading your personalized farm marketplace...")} </div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <Card className="border-rose-200 bg-white">
        <CardContent className="flex flex-col items-center justify-center py-12 text-center space-y-3">
          <AlertCircle className="h-10 w-10 text-rose-500" />
          <h1 className="text-lg font-bold text-[#1D2816]">{t("Could not load customer dashboard")}</h1>
          <p className="text-sm text-[#5e6b54] max-w-md">
            {error instanceof Error ? error.message : t("An unexpected error occurred.")}
          </p>
          <Button onClick={() => mutate()} className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
            <RefreshCw className="h-4 w-4" /> {t("Retry")} </Button>
        </CardContent>
      </Card>
    )
  }

  const { customer, kpis, activeOrders, sections } = data

  return (
    <div className="min-w-0 space-y-8">
      {/* Welcome Banner */}
      <section className="rounded-3xl bg-[#354024] p-6 text-[#E5D7C4] shadow-md lg:p-8">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-center lg:justify-between">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#E5D7C4]">
              <Leaf className="h-3.5 w-3.5 text-[#9FD356]" />
              {t("Direct-from-Farm Customer Hub")} </div>
            <h1 className="text-2xl font-bold tracking-tight text-white sm:text-3xl">
              {t("Welcome back,")} {customer.name}
            </h1>
            <p className="flex flex-wrap items-center gap-2 text-sm text-[#E5D7C4]/85">
              <MapPin className="h-4 w-4 shrink-0 text-[#9FD356]" />
              {customer.address ? (
                <span>{t("Delivering to:")} {customer.address}</span>
              ) : (
                <span>{t("No default delivery address saved yet.")}</span>
              )}
              <Link
                href="/customer/addresses"
                className="underline underline-offset-2 text-white hover:text-[#9FD356] font-medium"
              >
                {t("Manage addresses")} </Link>
            </p>
          </div>

          <div className="flex flex-wrap gap-2.5">
            <Link href="/marketplace">
              <Button className="gap-2 bg-[#6B8E23] hover:bg-[#5b7a1d] text-white">
                <Store className="h-4 w-4" /> {t("Explore Marketplace")} </Button>
            </Link>
            <Link href="/customer/ai-assistant">
              <Button variant="outline" className="gap-2 border-[#E5D7C4]/40 bg-white/10 text-white hover:bg-white/20">
                <Sparkles className="h-4 w-4" /> {t("AI Assistant")} </Button>
            </Link>
            <Link href="/customer/recipe-to-cart">
              <Button variant="outline" className="gap-2 border-[#E5D7C4]/40 bg-white/10 text-white hover:bg-white/20">
                <ChefHat className="h-4 w-4" /> {t("Recipe-to-Cart")} </Button>
            </Link>
          </div>
        </div>
      </section>

      {/* Real Database KPI Cards */}
      <section aria-label={t("Account summary metrics")} className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#5e6b54]">{t("Total Orders")}</p>
              <p className="mt-1 text-2xl font-bold text-[#1D2816]">{kpis.totalOrders}</p>
              <p className="text-xs text-[#5e6b54] mt-0.5">{kpis.deliveredOrders} {t("delivered")}</p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F8F5F0] text-[#354024]">
              <ShoppingBag className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#5e6b54]">{t("Active Orders")}</p>
              <p className="mt-1 text-2xl font-bold text-[#6B8E23]">{kpis.activeOrders}</p>
              <Link href="/customer/orders?tab=active" className="text-xs text-[#354024] underline mt-0.5 inline-block">
                {t("Track active orders")} </Link>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#eaf3e9] text-[#6B8E23]">
              <Truck className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#5e6b54]">{t("Wishlist Products")}</p>
              <p className="mt-1 text-2xl font-bold text-[#1D2816]">{kpis.wishlistCount}</p>
              <p className="text-xs text-[#5e6b54] mt-0.5">
                {kpis.wishlistPriceDropsCount > 0
                  ? `${kpis.wishlistPriceDropsCount} price drop(s) active`
                  : t("Price alerts ready")}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-rose-50 text-rose-600">
              <Heart className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-5 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-[#5e6b54]">
                {kpis.potentialWishlistSavings > 0 ? t("Price-Watch Drop Savings") : t("Monthly Spend")}
              </p>
              <p className="mt-1 text-2xl font-bold text-[#354024]">
                ₹{(kpis.potentialWishlistSavings > 0 ? kpis.potentialWishlistSavings : kpis.monthlySpend).toFixed(0)}
              </p>
              <p className="text-xs text-[#5e6b54] mt-0.5">
                {kpis.potentialWishlistSavings > 0
                  ? t("Live drop on saved wishlist items")
                  : `of ₹${kpis.monthlyBudgetLimit.toLocaleString(locale)} monthly budget`}
              </p>
            </div>
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-[#F8F5F0] text-[#6B8E23]">
              <IndianRupee className="h-5 w-5" />
            </div>
          </CardContent>
        </Card>
      </section>

      {/* Active Order Tracking */}
      <section className="space-y-3">
        <div className="flex items-center justify-between">
          <h2 className="text-lg font-bold text-[#1D2816] flex items-center gap-2">
            <Truck className="h-5 w-5 text-[#6B8E23]" /> {t("Active Order Tracking")} </h2>
          <Link href="/customer/orders" className="text-xs font-semibold text-[#6B8E23] hover:underline">
            {t("View all orders")} </Link>
        </div>

        {activeOrders.length > 0 ? (
          <div className="grid gap-4 md:grid-cols-2">
            {activeOrders.map((order) => (
              <Card key={order.id} className="border-[#E5D7C4] bg-white">
                <CardContent className="p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <p className="font-bold text-[#1D2816]">{t("Order #")}{order.id}</p>
                      <p className="text-xs text-[#5e6b54] flex items-center gap-1">
                        <Clock className="h-3 w-3" />
                        {new Date(order.createdAt).toLocaleDateString(locale, {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        })}
                        {" · "}
                        {order.deliveryType === "PICKUP_POINT"
                          ? `Pickup: ${order.pickupPoint?.name || "Community Hub"}`
                          : t("Home Delivery")}
                      </p>
                    </div>
                    <span
                      className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${
                        STATUS_BADGE[order.status] || "bg-gray-100 text-gray-800"
                      }`}
                    >
                      {order.status.replace(/_/g, " ")}
                    </span>
                  </div>

                  <p className="text-xs text-[#5e6b54] truncate">
                    {order.items.map((i) => `${i.product?.name || "Item"} × ${i.quantity}`).join(", ")}
                  </p>

                  <div className="flex items-center justify-between pt-2 border-t border-[#F0EAE0]">
                    <span className="font-bold text-[#354024]">₹{order.total.toFixed(2)}</span>
                    <Link href={`/customer/orders/${order.id}/track`}>
                      <Button size="sm" variant="outline" className="gap-1.5 border-[#6B8E23] text-[#354024] hover:bg-[#eaf3e9]">
                         {t("Track Progress")} <ArrowRight className="h-3.5 w-3.5" />
                      </Button>
                    </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        ) : (
          <Card className="border-dashed border-[#d7c6b0] bg-white/80">
            <CardContent className="p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="text-sm text-[#5e6b54]">
                {t("No orders currently in transit. Ready to order fresh farm produce?")} </div>
              <Link href="/marketplace">
                <Button size="sm" className="bg-[#6B8E23] hover:bg-[#57751c] text-white">
                  {t("Shop Marketplace")} </Button>
              </Link>
            </CardContent>
          </Card>
        )}
      </section>

      {/* Smart Shopping Shortcuts */}
      <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[
          {
            title: "AI Shopping Assistant",
            desc: "Budget baskets, organic picks & Kannada/English voice help.",
            href: "/customer/ai-assistant",
            icon: Sparkles,
          },
          {
            title: "Recipe-to-Cart",
            desc: "Pick a dish and add matched fresh farm ingredients in one click.",
            href: "/customer/recipe-to-cart",
            icon: ChefHat,
          },
          {
            title: "Smart Price Compare",
            desc: "Compare normalized price per kg/litre across local farms.",
            href: "/customer/compare",
            icon: Scale,
          },
          {
            title: "Grocery Budget Planner",
            desc: "Track weekly and monthly grocery spending against your limits.",
            href: "/customer/budget",
            icon: Wallet,
          },
        ].map((tool) => {
          const Icon = tool.icon
          return (
            <Link key={tool.href} href={tool.href} className="group block">
              <Card className="h-full border-[#E5D7C4] bg-white transition-all group-hover:border-[#6B8E23] group-hover:shadow-sm">
                <CardHeader className="pb-2">
                  <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#eaf3e9] text-[#354024]">
                    <Icon className="h-4 w-4" />
                  </div>
                  <CardTitle className="text-base text-[#1D2816] pt-2 group-hover:text-[#6B8E23]">
                    {tool.title}
                  </CardTitle>
                  <CardDescription className="text-xs text-[#5e6b54]">{tool.desc}</CardDescription>
                </CardHeader>
              </Card>
            </Link>
          )
        })}
      </section>

      {/* Special Surplus Offers (shown only when real surplus listings exist) */}
      {sections.surplusOffers.length > 0 && (
        <section className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold text-[#1D2816]">{t("Special Farm Surplus Offers")}</h2>
              <p className="text-xs text-[#5e6b54]">
                {t("Verified same-day surplus listings posted directly by local producers.")} </p>
            </div>
            <Link href="/surplus-rescue" className="text-xs font-semibold text-[#6B8E23] hover:underline">
              {t("View Surplus Rescue")} </Link>
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sections.surplusOffers.map((offer) => (
              <Card key={offer.id} className="border-[#6B8E23]/40 bg-[#FDFBF7]">
                <CardContent className="p-4 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-bold text-[#1D2816]">{offer.title}</h3>
                    <span className="rounded-full bg-[#eaf3e9] px-2 py-0.5 text-xs font-bold text-[#354024]">
                      ₹{offer.discountPrice}/{offer.unit}
                    </span>
                  </div>
                  <p className="text-xs text-[#5e6b54]">
                    {offer.farmerName} · {offer.quantityRemaining} {offer.unit}  {t("left")} </p>
                  <div className="flex items-center justify-between pt-2">
                    <span className="text-[11px] text-amber-700">
                       {t("Expires")} {new Date(offer.expiresAt).toLocaleDateString(locale)}
                    </span>
                    <Link href="/surplus-rescue" className="text-xs font-semibold text-[#6B8E23] hover:underline">
                       {t("Reserve now")} </Link>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </section>
      )}

      {/* Nearby Farmer Products */}
      <section className="space-y-4">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#354024] text-[#E5D7C4]">
              <MapPin className="h-4 w-4" />
            </div>
            <div>
              <h2 className="text-lg font-bold text-[#1D2816]">{t("Nearby Farmer Products")}</h2>
              <p className="text-xs text-[#5e6b54]">{t("Eligible hyperlocal produce within 50 km delivery radius.")}</p>
            </div>
          </div>
          <Link href="/marketplace" className="text-xs font-semibold text-[#6B8E23] hover:underline">
            {t("Browse all nearby")} </Link>
        </div>

        {!sections.nearbyLocationSet ? (
          <Card className="border-[#E5D7C4] bg-white">
            <CardContent className="p-6 flex flex-col sm:flex-row items-center justify-between gap-4">
              <div className="space-y-1">
                <p className="font-semibold text-[#1D2816]">{t("Set your delivery location for accurate nearby farms")}</p>
                <p className="text-xs text-[#5e6b54]">
                  {t("Save a delivery address with map pin so we only show producers eligible within 50 km.")} </p>
              </div>
              <Link href="/customer/addresses">
                <Button className="bg-[#6B8E23] hover:bg-[#57751c] text-white shrink-0">
                  {t("Add Delivery Location")} </Button>
              </Link>
            </CardContent>
          </Card>
        ) : (
          <ProductSection
            title=""
            subtitle=""
            icon={MapPin}
            items={sections.nearby}
            emptyMessage="No active farmer listings found within 50 km of your saved coordinates."
          />
        )}
      </section>

      {/* Recently Purchased */}
      <ProductSection
        title={t("Recently Purchased")}
        subtitle="Quickly reorder staples from your past delivered and placed orders."
        icon={ShoppingBag}
        items={sections.recentlyPurchased}
        emptyMessage="Your previously purchased products will appear here after your first order."
        actionHref="/customer/orders"
        actionLabel="View order history"
      />

      {/* Recommended For You */}
      <ProductSection
        title={t("Recommended For You")}
        subtitle="Matched from your shopping categories, wishlist preferences, and customer ratings."
        icon={Sparkles}
        items={sections.recommended}
        emptyMessage="Explore the marketplace and add favourites to personalize your recommendations."
        actionHref="/marketplace"
        actionLabel="Explore all"
      />

      {/* Trending Agricultural Products */}
      <ProductSection
        title={t("Trending Farm Produce")}
        subtitle="Most ordered products across DirectRoots right now."
        icon={TrendingUp}
        items={sections.trending}
        emptyMessage="No trending products available right now."
        actionHref="/marketplace?sort=popular"
        actionLabel="See popular items"
      />

      {/* Seasonal Products */}
      <ProductSection
        title={t("Seasonal & Organic Picks")}
        subtitle="Fresh harvests, organic vegetables, fruits, and pantry staples."
        icon={Leaf}
        items={sections.seasonal}
        emptyMessage="No seasonal produce available right now."
        actionHref="/marketplace?category=Vegetables"
        actionLabel="Shop seasonal"
      />

      {/* Recently Viewed (if tracked) */}
      {sections.recentlyViewed.length > 0 && (
        <ProductSection
          title={t("Recently Viewed")}
          subtitle="Pick up where you left off."
          icon={Eye}
          items={sections.recentlyViewed}
          emptyMessage=""
        />
      )}
    </div>
  )
}
