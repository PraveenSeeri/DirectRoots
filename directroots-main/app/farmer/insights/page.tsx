"use client"

import Link from "next/link"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import {
  Sparkles,
  ArrowLeft,
  TrendingUp,
  TrendingDown,
  IndianRupee,
  Package,
  ShoppingBag,
  Calendar,
  AlertTriangle,
  CheckCircle2,
  ArrowRight,
  RefreshCw,
  XCircle,
  Award,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { DeleteProductButton } from "@/components/delete-product-button"
import { useLanguage } from "@/lib/LanguageContext"

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to load business insights")
    return res.json()
  })

type ProductStat = {
  id: number
  name: string
  category: string
  price: number
  stock: number
  unit: string
  unitsSold: number
  revenue: number
  orderCount: number
  lastSoldDate: string | null
}

type Recommendation = {
  id: string
  category: string
  type: "SUCCESS" | "WARNING" | "INFO" | "ALERT"
  title: string
  message: string
  actionLabel: string
  actionLink: string
}

type InsightsData = {
  metrics: {
    totalRevenue: number
    totalUnitsSold: number
    totalOrdersCount: number
    averageOrderValue: number
    currentPeriodRevenue: number
    previousPeriodRevenue: number
    revenueGrowthPercent: number
    peakOrderingDay: string
    activeCatalogCount: number
  }
  bestSellingProducts: ProductStat[]
  lowPerformingProducts: ProductStat[]
  lowStockAlerts: ProductStat[]
  recommendations: Recommendation[]
  aiSummary: {
    provider: string
    explanation: string
  }
}

export default function FarmerBusinessInsightsPage() {
  const { t, locale } = useLanguage()
  const { data: session, status: authStatus } = useSession()

  const { data, isLoading, mutate } = useSWR<InsightsData>(
    session ? "/api/farmer/insights" : null,
    fetcher
  )

  if (authStatus === "loading" || isLoading) {
    return (
      <div className="container mx-auto px-4 py-16 flex flex-col items-center justify-center min-h-[60vh]">
        <RefreshCw className="h-8 w-8 text-emerald-600 animate-spin mb-4" />
        <p className="text-muted-foreground text-sm">{t("Analyzing sales data and synthesizing business insights...")}</p>
      </div>
    )
  }

  if (!session || (session.user.role !== "FARMER" && session.user.role !== "ARTISAN" && session.user.role !== "ADMIN")) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md text-center">
        <XCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
        <h2 className="text-xl font-bold mb-2">{t("Access Denied")}</h2>
        <p className="text-muted-foreground text-sm mb-6">
          {t("The AI Business Insights & Action Centre is exclusive to registered producers.")} </p>
        <Link href="/login">
          <Button className="w-full bg-emerald-600 hover:bg-emerald-700">{t("Sign In to DirectRoots")}</Button>
        </Link>
      </div>
    )
  }

  const metrics = data?.metrics || {
    totalRevenue: 0,
    totalUnitsSold: 0,
    totalOrdersCount: 0,
    averageOrderValue: 0,
    currentPeriodRevenue: 0,
    previousPeriodRevenue: 0,
    revenueGrowthPercent: 0,
    peakOrderingDay: "N/A",
    activeCatalogCount: 0,
  }

  const bestSellers = data?.bestSellingProducts || []
  const slowSellers = data?.lowPerformingProducts || []
  const recommendations = data?.recommendations || []
  const aiSummary = data?.aiSummary || {
    provider: "DirectRoots Verified Analytics Engine",
    explanation: "No sales data recorded yet to synthesize recommendations.",
  }

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Link href="/farmer" className="text-muted-foreground hover:text-foreground text-sm flex items-center gap-1">
              <ArrowLeft className="h-4 w-4" /> {t("Farmer Dashboard")} </Link>
          </div>
          <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight text-foreground flex items-center gap-2">
            {t("AI Farmer Business Insights & Action Centre")} </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("Automated intelligence synthesized from verified database orders and inventory records.")} </p>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => mutate()} className="gap-2">
            <RefreshCw className="h-3.5 w-3.5" /> {t("Recalculate")} </Button>
          <Link href="/farmer/earnings">
            <Button size="sm" variant="outline" className="border-emerald-600 text-emerald-700 dark:text-emerald-300 gap-1.5">
              <IndianRupee className="h-3.5 w-3.5" /> {t("View Earnings Ledger")} </Button>
          </Link>
        </div>
      </div>

      {/* AI Advisory Callout Banner */}
      <Card className="border-emerald-300 dark:border-emerald-800 bg-gradient-to-r from-emerald-50 via-teal-50 to-sky-50 dark:from-emerald-950/30 dark:via-teal-950/20 dark:to-sky-950/30 shadow-sm mb-8 overflow-hidden">
        <CardContent className="p-6">
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-4">
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-800 dark:text-emerald-300 bg-emerald-200/60 dark:bg-emerald-900/60 px-2.5 py-0.5 rounded-full">
                  <Sparkles className="h-3.5 w-3.5 text-emerald-600" />
                  {aiSummary.provider}
                </span>
                <span className="text-xs text-muted-foreground">{t("Strictly Verified Baseline Data")}</span>
              </div>
              <h2 className="text-lg font-bold text-foreground">
                {t("Executive Agronomic & Sales Synthesis")} </h2>
              <div className="text-sm text-foreground/90 whitespace-pre-line leading-relaxed max-w-4xl font-normal">
                {aiSummary.explanation}
              </div>
            </div>

            <div className="shrink-0 p-3 rounded-xl bg-background/80 border border-border shadow-sm text-center min-w-[140px]">
              <div className="text-xs font-medium text-muted-foreground uppercase">{t("Growth Velocity")}</div>
              <div className={`text-2xl font-black mt-1 flex items-center justify-center gap-1 ${metrics.revenueGrowthPercent >= 0 ? "text-emerald-600" : "text-rose-600"}`}>
                {metrics.revenueGrowthPercent >= 0 ? (
                  <TrendingUp className="h-5 w-5" />
                ) : (
                  <TrendingDown className="h-5 w-5" />
                )}
                {metrics.revenueGrowthPercent >= 0 ? `+${metrics.revenueGrowthPercent}%` : `${metrics.revenueGrowthPercent}%`}
              </div>
              <div className="text-[10px] text-muted-foreground mt-0.5">{t("14-Day Trajectory")}</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Core KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Verified Revenue")} </CardTitle>
            <IndianRupee className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-foreground">
              ₹{metrics.totalRevenue.toLocaleString(locale, { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t("Across")} {metrics.totalOrdersCount} {t("customer orders")} </p>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Average Order Value")} </CardTitle>
            <ShoppingBag className="h-4 w-4 text-sky-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-sky-600">
              ₹{metrics.averageOrderValue.toLocaleString(locale, { minimumFractionDigits: 2 })}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {metrics.totalUnitsSold} {t("total units fulfilled")} </p>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Peak Ordering Window")} </CardTitle>
            <Calendar className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-amber-600">
              {metrics.peakOrderingDay}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t("Highest customer buying concentration")} </p>
          </CardContent>
        </Card>

        <Card className="border-border shadow-sm">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Active Catalog")} </CardTitle>
            <Package className="h-4 w-4 text-purple-600" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-purple-600">
              {metrics.activeCatalogCount} {t("Products")} </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t("Listed on hyperlocal marketplace")} </p>
          </CardContent>
        </Card>
      </div>

      {/* Actionable Recommendations Section */}
      <div className="mb-8">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-lg font-bold text-foreground flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-emerald-600" /> {t("Actionable Business Directives")} </h2>
            <p className="text-xs text-muted-foreground">
              {t("Prioritized recommendations generated from your sales and inventory telemetry")} </p>
          </div>
        </div>

        {recommendations.length === 0 ? (
          <Card className="p-6 text-center text-sm text-muted-foreground border-dashed">
            {t("No recommendations generated. Add more products to your catalog to trigger automated business advice.")} </Card>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {recommendations.map((rec) => {
              const borderCol =
                rec.type === "WARNING"
                  ? "border-amber-300 dark:border-amber-800 bg-amber-50/20"
                  : rec.type === "ALERT"
                  ? "border-rose-300 dark:border-rose-800 bg-rose-50/20"
                  : "border-emerald-300 dark:border-emerald-800 bg-emerald-50/20"

              return (
                <div
                  key={rec.id}
                  className={`p-4 rounded-xl border ${borderCol} flex flex-col justify-between gap-3 shadow-sm`}
                >
                  <div>
                    <span className="text-[10px] font-bold tracking-wider uppercase px-2 py-0.5 rounded bg-muted text-muted-foreground">
                      {rec.category.replace(/_/g, " ")}
                    </span>
                    <h3 className="font-bold text-sm text-foreground mt-1.5">{rec.title}</h3>
                    <p className="text-xs text-muted-foreground mt-1 leading-relaxed">{rec.message}</p>
                  </div>

                  <div className="pt-2 border-t border-border flex justify-end">
                    <Link href={rec.actionLink}>
                      <Button size="sm" variant="outline" className="text-xs gap-1.5 h-8">
                        {rec.actionLabel} <ArrowRight className="h-3 w-3" />
                      </Button>
                    </Link>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Top vs Low Performing Products Matrix */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        {/* Best Selling Products */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <Award className="h-4 w-4 text-amber-500" /> {t("Best-Selling Farm Products")} </CardTitle>
              <span className="text-xs text-muted-foreground">{t("Ranked by revenue")}</span>
            </div>
            <CardDescription>
              {t("Your strongest revenue contributors on DirectRoots")} </CardDescription>
          </CardHeader>
          <CardContent>
            {bestSellers.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">{t("No sales recorded yet.")}</p>
            ) : (
              <div className="space-y-3">
                {bestSellers.map((p, idx) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-lg border border-border bg-card flex items-center justify-between gap-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-6 h-6 rounded-full bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300 font-bold flex items-center justify-center text-xs shrink-0">
                        #{idx + 1}
                      </div>
                      <div>
                        <div className="font-bold text-foreground">{p.name}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {p.unitsSold} {p.unit}  {t("sold across")} {p.orderCount}  {t("orders")} </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-bold font-mono text-emerald-600">₹{p.revenue.toFixed(2)}</div>
                        <div className="text-[10px] text-muted-foreground">{p.stock}  {t("in stock")}</div>
                      </div>
                      {p.stock > 0 ? (
                        <DeleteProductButton
                          productId={p.id}
                          productName={p.name}
                          size="sm"
                          onDeleted={() => mutate()}
                        />
                      ) : null}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        {/* Low-Performing Products */}
        <Card className="border-border shadow-sm">
          <CardHeader>
            <div className="flex items-center justify-between">
              <CardTitle className="text-base font-bold flex items-center gap-2">
                <AlertTriangle className="h-4 w-4 text-amber-500" /> {t("Catalog Needing Attention")} </CardTitle>
              <span className="text-xs text-muted-foreground">{t("Low / Zero sales")}</span>
            </div>
            <CardDescription>
              {t("Products with minimal customer engagement that may benefit from adjustments")} </CardDescription>
          </CardHeader>
          <CardContent>
            {slowSellers.length === 0 ? (
              <p className="text-xs text-muted-foreground py-6 text-center">{t("All catalog items have healthy engagement!")}</p>
            ) : (
              <div className="space-y-3">
                {slowSellers.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-lg border border-border bg-card flex items-center justify-between gap-3 text-xs"
                  >
                    <div>
                      <div className="font-bold text-foreground">{p.name}</div>
                      <div className="text-[11px] text-muted-foreground">
                         {t("Category:")} {p.category}  {t("| Price: ₹")}{p.price.toFixed(2)}/{p.unit}
                      </div>
                    </div>

                    <div className="flex items-center gap-3 shrink-0">
                      <div className="text-right">
                        <div className="font-semibold text-muted-foreground">{p.unitsSold}  {t("sales")}</div>
                        <Link href="/farmer" className="text-[10px] text-emerald-600 hover:underline font-medium">
                           {t("Adjust Price →")} </Link>
                      </div>
                      {p.stock > 0 ? (
                        <DeleteProductButton
                          productId={p.id}
                          productName={p.name}
                          size="sm"
                          onDeleted={() => mutate()}
                        />
                      ) : null}
                    </div>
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
