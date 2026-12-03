"use client"

import Link from "next/link"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  BarChart3,
  TrendingUp,
  TrendingDown,
  IndianRupee,
  Star,
  Calendar,
  Award,
  Sparkles,
  Loader2,
  Package,
} from "lucide-react"
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
} from "recharts"
import type { FarmerDashboardPayload } from "@/lib/farmer-analytics"
import { useLanguage } from "@/lib/LanguageContext"

type InsightsSummaryPayload = {
  metrics: {
    revenueGrowthPercent: number
    peakOrderingDay: string
    averageOrderValue: number
    totalUnitsSold: number
    activeCatalogCount: number
  }
  bestSellingProducts: Array<{
    id: number
    name: string
    category: string
    unitsSold: number
    revenue: number
    unit: string
  }>
  lowPerformingProducts: Array<{
    id: number
    name: string
    category: string
    stock: number
    unitsSold: number
    price: number
    unit: string
  }>
}

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to load analytics")
    return res.json()
  })

export default function FarmerSalesAnalyticsPage() {
  const { t, locale } = useLanguage()
  const { data: dashboard, isLoading: loadingDash } = useSWR<FarmerDashboardPayload>(
    "/api/farmer/dashboard",
    fetcher
  )
  const { data: insights, isLoading: loadingInsights } = useSWR<InsightsSummaryPayload>(
    "/api/farmer/insights",
    fetcher
  )

  if (loadingDash || loadingInsights) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
      </div>
    )
  }

  const kpis = dashboard?.kpis
  const timeSeries = dashboard?.timeSeries || []
  const categoryBreakdown = dashboard?.categoryBreakdown || []
  const growth = insights?.metrics?.revenueGrowthPercent ?? 0

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#354024] dark:text-foreground flex items-center gap-2">
            <BarChart3 className="h-6 w-6 text-[#6B8E23]" />
            {t("Sales Analytics & Product Performance")} </h1>
          <p className="text-sm text-muted-foreground">
            {t("Empirical sales trends, category breakdown, and best-selling vs slow-moving products computed from live orders.")} </p>
        </div>
        <Link href="/farmer/insights">
          <Button className="bg-[#6B8E23] hover:bg-[#58761c] text-white gap-2">
            <Sparkles className="h-4 w-4" />
            {t("AI Recommendations")} </Button>
        </Link>
      </div>

      {/* KPI Row */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase text-muted-foreground">
              {t("30-Day Growth vs Prior")} </CardTitle>
            {growth >= 0 ? (
              <TrendingUp className="h-4 w-4 text-emerald-600" />
            ) : (
              <TrendingDown className="h-4 w-4 text-rose-500" />
            )}
          </CardHeader>
          <CardContent>
            <div className={`text-2xl font-bold ${growth >= 0 ? "text-emerald-700" : "text-rose-600"}`}>
              {growth >= 0 ? "+" : ""}
              {growth.toFixed(1)}%
            </div>
            <p className="text-xs text-muted-foreground mt-1">{t("Compared with previous 30-day cycle")}</p>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase text-muted-foreground">
              {t("Average Order Value")} </CardTitle>
            <IndianRupee className="h-4 w-4 text-[#6B8E23]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#354024]">
              ₹{(kpis?.averageOrderValue ?? 0).toFixed(2)}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {insights?.metrics?.totalUnitsSold ?? 0} {t("total units sold")} </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase text-muted-foreground">
              {t("Peak Ordering Day")} </CardTitle>
            <Calendar className="h-4 w-4 text-[#6B8E23]" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#354024]">
              {t(insights?.metrics?.peakOrderingDay || "N/A")}
            </div>
            <p className="text-xs text-muted-foreground mt-1">{t("Plan harvest quantities ahead of demand")}</p>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold uppercase text-muted-foreground">
              {t("Store Rating")} </CardTitle>
            <Star className="h-4 w-4 text-amber-500 fill-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-2xl font-bold text-[#354024]">
              {kpis?.totalReviewsCount ? `${kpis.averageRating.toFixed(2)} ★` : t("No ratings yet")}
            </div>
            <p className="text-xs text-muted-foreground mt-1">
              {t("Across")} {kpis?.totalReviewsCount ?? 0} {t("verified buyer review(s)")} </p>
          </CardContent>
        </Card>
      </div>

      {/* Charts Grid */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#354024]">{t("Revenue Trajectory")}</CardTitle>
            <CardDescription className="text-xs">
              {t("Daily gross sales vs confirmed settled earnings")} </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              {timeSeries.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                  {t("No sales trajectory recorded yet.")} </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={timeSeries}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit="₹" />
                    <Tooltip formatter={(val: number | string) => [`₹${Number(val).toFixed(2)}`, ""]} />
                    <Area
                      type="monotone"
                      dataKey="gross"
                      name="Gross Sales"
                      stroke="#6B8E23"
                      fill="#6B8E23"
                      fillOpacity={0.2}
                    />
                    <Area
                      type="monotone"
                      dataKey="settled"
                      name="Settled Funds"
                      stroke="#354024"
                      fill="#354024"
                      fillOpacity={0.15}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#354024]">{t("Revenue by Category")}</CardTitle>
            <CardDescription className="text-xs">
              {t("Which produce or craft categories generate the highest turnover")} </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="h-64 w-full">
              {categoryBreakdown.length === 0 ? (
                <div className="h-full flex items-center justify-center text-xs text-muted-foreground">
                  {t("Add products and fulfill orders to view category breakdown.")} </div>
              ) : (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={categoryBreakdown}>
                    <CartesianGrid strokeDasharray="3 3" opacity={0.25} />
                    <XAxis dataKey="category" tick={{ fontSize: 11 }} />
                    <YAxis tick={{ fontSize: 11 }} unit="₹" />
                    <Tooltip formatter={(val: number | string) => [`₹${Number(val).toFixed(2)}`, "Revenue"]} />
                    <Bar dataKey="revenue" fill="#6B8E23" radius={[6, 6, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              )}
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Product Leaderboards */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#354024] flex items-center gap-2">
              <Award className="h-4 w-4 text-[#6B8E23]" /> {t("Top Performing Products")} </CardTitle>
          </CardHeader>
          <CardContent>
            {!insights?.bestSellingProducts || insights.bestSellingProducts.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                {t("No product sales recorded yet.")} </div>
            ) : (
              <div className="space-y-2.5">
                {insights.bestSellingProducts.map((p, idx) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-[#E5D7C4]/80 bg-white px-3.5 py-2.5 text-xs"
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#354024] text-[11px] font-bold text-white">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="font-semibold text-[#354024] truncate">{p.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {p.category} • {p.unitsSold} {p.unit}  {t("sold")} </p>
                      </div>
                    </div>
                    <span className="font-bold text-emerald-700 shrink-0">
                      ₹{p.revenue.toLocaleString(locale, { minimumFractionDigits: 2 })}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#354024] flex items-center gap-2">
              <Package className="h-4 w-4 text-amber-600" /> {t("Slow-Moving / Zero-Sales Products")} </CardTitle>
          </CardHeader>
          <CardContent>
            {!insights?.lowPerformingProducts || insights.lowPerformingProducts.length === 0 ? (
              <div className="py-8 text-center text-xs text-muted-foreground">
                {t("Every active product has healthy customer demand.")} </div>
            ) : (
              <div className="space-y-2.5">
                {insights.lowPerformingProducts.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50/40 px-3.5 py-2.5 text-xs"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-[#354024] truncate">{p.name}</p>
                      <p className="text-[11px] text-muted-foreground">
                        {p.stock} {p.unit}  {t("sitting in stock • ₹")}{p.price}/{p.unit}
                      </p>
                    </div>
                    <div className="flex gap-1.5 shrink-0">
                      <Link href="/farmer/pricing">
                        <Button size="sm" variant="outline" className="h-7 text-[11px] border-[#6B8E23] text-[#354024]">
                           {t("Review Price")} </Button>
                      </Link>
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
