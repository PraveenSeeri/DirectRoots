"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import {
  IndianRupee,
  Download,
  CheckCircle2,
  Clock,
  XCircle,
  Package,
  ShieldCheck,
  RefreshCw,
  Sparkles,
  RotateCcw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts"
import { toast } from "sonner"
import type { FarmerDashboardPayload } from "@/lib/farmer-analytics"
import { useLanguage } from "@/lib/LanguageContext"

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to load earnings data")
    return res.json()
  })

type EarningsTransaction = {
  orderId: number
  createdAt: string
  customerName: string
  customerEmail: string
  orderStatus: string
  settlementStatus: "SETTLED" | "PENDING_SETTLEMENT" | "CANCELLED"
  deliveryType: string
  pickupPointName: string | null
  itemsCount: number
  items: Array<{
    productId: number
    productName: string
    category: string
    unit: string
    unitPrice: number
    quantity: number
    lineTotal: number
  }>
  grossProductValue: number
  platformFeeDeduction: number
  netEarnings: number
  paymentProvider: string
  paymentStatus: string
}

type EarningsData = {
  summary: {
    totalGrossRevenue: number
    totalSettledRevenue: number
    totalPendingRevenue: number
    totalCancelledRevenue: number
    dailyEarnings: number
    weeklyEarnings: number
    monthlyEarnings: number
    totalOrdersCount: number
    platformFeeRate: string
    transparentMargin: number
  }
  timeSeries: Array<{
    date: string
    gross: number
    settled: number
    orderCount: number
  }>
  transactions: EarningsTransaction[]
}

export default function FarmerEarningsDashboardPage() {
  const { t, locale } = useLanguage()
  const { data: session, status: authStatus } = useSession()

  const [statusFilter, setStatusFilter] = useState<string>("ALL")
  const [dateFrom, setDateFrom] = useState<string>("")
  const [dateTo, setDateTo] = useState<string>("")
  const [searchQuery, setSearchQuery] = useState<string>("")

  const queryUrl = useMemo(() => {
    const params = new URLSearchParams()
    if (statusFilter !== "ALL") params.set("status", statusFilter)
    if (dateFrom) params.set("dateFrom", dateFrom)
    if (dateTo) params.set("dateTo", dateTo)
    return `/api/farmer/earnings?${params.toString()}`
  }, [statusFilter, dateFrom, dateTo])

  const { data, error, isLoading, mutate } = useSWR<EarningsData>(
    session ? queryUrl : null,
    fetcher
  )

  const { data: dashboard } = useSWR<FarmerDashboardPayload>(
    session ? "/api/farmer/dashboard" : null,
    fetcher
  )

  const filteredTransactions = useMemo(() => {
    const txs = data?.transactions
    if (!txs) return []
    if (!searchQuery.trim()) return txs
    const q = searchQuery.toLowerCase()
    return txs.filter(
      (tx) =>
        tx.orderId.toString().includes(q) ||
        tx.customerName.toLowerCase().includes(q) ||
        tx.items.some((it) => it.productName.toLowerCase().includes(q))
    )
  }, [data, searchQuery])

  const refundBreakdown = useMemo(() => {
    const txs = data?.transactions || []
    let refundPending = 0
    let refunded = 0
    for (const tx of txs) {
      if (tx.paymentStatus === "REFUND_PENDING" || tx.paymentStatus === "REFUND_PROCESSING") {
        refundPending += tx.grossProductValue
      } else if (tx.paymentStatus === "REFUNDED") {
        refunded += tx.grossProductValue
      }
    }
    return {
      refundPending: Number(refundPending.toFixed(2)),
      refunded: Number(refunded.toFixed(2)),
    }
  }, [data])

  const handleExportCsv = () => {
    if (filteredTransactions.length === 0) {
      toast.info(t("No transactions in the current view to export."))
      return
    }
    const headers = [
      "Order ID",
      "Date",
      "Customer",
      "Products",
      "Gross Value (INR)",
      "Platform Fee (INR)",
      "Net Payable (INR)",
      "Payment Provider",
      "Payment Status",
      "Settlement Status",
    ]
    const csvEscape = (v: unknown) => `"${String(v ?? "").replaceAll('"', '""')}"`
    const rows = filteredTransactions.map((tx) => [
      `#${tx.orderId}`,
      new Date(tx.createdAt).toISOString().slice(0, 10),
      tx.customerName,
      tx.items.map((i) => `${i.productName} x${i.quantity} ${i.unit}`).join("; "),
      tx.grossProductValue.toFixed(2),
      tx.platformFeeDeduction.toFixed(2),
      tx.netEarnings.toFixed(2),
      tx.paymentProvider,
      tx.paymentStatus,
      tx.settlementStatus,
    ])
    const csv = [headers.map(csvEscape).join(","), ...rows.map((r) => r.map(csvEscape).join(","))].join("\n")
    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" })
    const url = URL.createObjectURL(blob)
    const a = document.createElement("a")
    a.href = url
    a.download = `directroots-earnings-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    URL.revokeObjectURL(url)
    toast.success(`Exported ${filteredTransactions.length} earnings record(s) to CSV.`)
  }

  if (authStatus === "loading" || isLoading) {
    return (
      <div className="container mx-auto px-4 py-16 flex flex-col items-center justify-center min-h-[60vh]">
        <RefreshCw className="h-10 w-10 text-[#6B8E23] animate-spin mb-4" />
        <p className="text-muted-foreground text-sm">{t("Loading verified earnings records...")}</p>
      </div>
    )
  }

  if (!session || (session.user.role !== "FARMER" && session.user.role !== "ARTISAN" && session.user.role !== "ADMIN")) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md text-center">
        <XCircle className="h-12 w-12 text-destructive mx-auto mb-4" />
        <h2 className="text-xl font-bold mb-2">{t("Access Denied")}</h2>
        <p className="text-muted-foreground text-sm mb-6">
          {t("You must be logged in as a registered Farmer or Artisan to view earnings records.")} </p>
        <Link href="/login">
          <Button className="w-full bg-[#6B8E23] hover:bg-[#58761c] text-white">{t("Sign In to DirectRoots")}</Button>
        </Link>
      </div>
    )
  }

  if (error) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md text-center">
        <XCircle className="h-10 w-10 text-destructive mx-auto mb-3" />
        <p className="text-sm font-medium mb-4">{t("Unable to load earnings ledger right now.")}</p>
        <Button onClick={() => mutate()} className="bg-[#6B8E23] hover:bg-[#58761c] text-white">
          {t("Retry")} </Button>
      </div>
    )
  }

  const summary = data?.summary || {
    totalGrossRevenue: 0,
    totalSettledRevenue: 0,
    totalPendingRevenue: 0,
    totalCancelledRevenue: 0,
    dailyEarnings: 0,
    weeklyEarnings: 0,
    monthlyEarnings: 0,
    totalOrdersCount: 0,
    platformFeeRate: "0.0% (Direct-to-Farm Model)",
    transparentMargin: 100.0,
  }

  const productBreakdown = (dashboard?.productBreakdown || []).filter((p) => p.unitsSold > 0)

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#354024] dark:text-foreground">
            {t("Farmer Profit & Earnings Transparency")} </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("Auditable revenue breakdown, refund isolation, and settlement records for your farm products.")} </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => mutate()} className="gap-1.5 border-[#E5D7C4]">
            <RefreshCw className="h-3.5 w-3.5" /> {t("Refresh")} </Button>
          <Button variant="outline" size="sm" onClick={handleExportCsv} className="gap-1.5 border-[#6B8E23] text-[#354024]">
            <Download className="h-3.5 w-3.5" /> {t("Export CSV")} </Button>
          <Link href="/farmer/insights">
            <Button size="sm" className="bg-[#6B8E23] hover:bg-[#58761c] text-white gap-1.5">
              <Sparkles className="h-3.5 w-3.5" /> {t("AI Insights")} </Button>
          </Link>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-4">
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Total Gross Revenue")} </CardTitle>
            <IndianRupee className="h-4 w-4 text-[#6B8E23]" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-[#354024]">
              ₹{summary.totalGrossRevenue.toLocaleString(locale, { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">
              {t("From")} {summary.totalOrdersCount} {t("non-cancelled orders")} </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Settled Payouts")} </CardTitle>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-emerald-700">
              ₹{summary.totalSettledRevenue.toLocaleString(locale, { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">{t("Captured online / COD collected")}</p>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-muted-foreground uppercase tracking-wider">
              {t("Pending Settlement")} </CardTitle>
            <Clock className="h-4 w-4 text-amber-500" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-amber-700">
              ₹{summary.totalPendingRevenue.toLocaleString(locale, { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-muted-foreground mt-1">{t("In progress or COD pending")}</p>
          </CardContent>
        </Card>

        <Card className="border-rose-200 bg-rose-50/30 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-rose-800 uppercase tracking-wider">
              {t("Cancelled & Refunds")} </CardTitle>
            <RotateCcw className="h-4 w-4 text-rose-600" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-rose-700">
              ₹{summary.totalCancelledRevenue.toLocaleString(locale, { minimumFractionDigits: 2 })}
            </div>
            <p className="text-[11px] text-rose-700/80 mt-1">
              {t("Pending refund: ₹")}{refundBreakdown.refundPending.toFixed(0)} {t("• Refunded: ₹")}{refundBreakdown.refunded.toFixed(0)}
            </p>
          </CardContent>
        </Card>

        <Card className="border-[#6B8E23]/40 bg-[#E5D7C4]/30 shadow-xs">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-semibold text-[#354024] uppercase tracking-wider">
              {t("Direct-Trade Margin")} </CardTitle>
            <ShieldCheck className="h-4 w-4 text-[#6B8E23]" />
          </CardHeader>
          <CardContent>
            <div className="text-xl font-bold text-[#354024]">100.0%</div>
            <p className="text-[11px] text-[#354024]/80 mt-1">{t("Zero platform commissions deducted")}</p>
          </CardContent>
        </Card>
      </div>

      {/* Temporal Breakdown (Daily, Weekly, Monthly) */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="p-4 rounded-xl border border-[#E5D7C4] bg-white">
          <div className="text-xs font-medium text-muted-foreground uppercase">{t("Today's Earnings")}</div>
          <div className="text-xl font-bold text-[#354024] mt-1">
            ₹{summary.dailyEarnings.toLocaleString(locale, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[#E5D7C4] bg-white">
          <div className="text-xs font-medium text-muted-foreground uppercase">{t("This Week's Earnings")}</div>
          <div className="text-xl font-bold text-[#354024] mt-1">
            ₹{summary.weeklyEarnings.toLocaleString(locale, { minimumFractionDigits: 2 })}
          </div>
        </div>
        <div className="p-4 rounded-xl border border-[#E5D7C4] bg-white">
          <div className="text-xs font-medium text-muted-foreground uppercase">{t("This Month's Earnings")}</div>
          <div className="text-xl font-bold text-[#354024] mt-1">
            ₹{summary.monthlyEarnings.toLocaleString(locale, { minimumFractionDigits: 2 })}
          </div>
        </div>
      </div>

      {/* Chart Section */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-bold text-[#354024]">{t("Earnings Trajectory")}</CardTitle>
          <CardDescription>
            {t("Chronological distribution of gross product revenue vs settled funds")} </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="h-64 w-full">
            {data?.timeSeries && data.timeSeries.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={data.timeSeries}>
                  <defs>
                    <linearGradient id="colorGross" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#6B8E23" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#6B8E23" stopOpacity={0.0} />
                    </linearGradient>
                    <linearGradient id="colorSettled" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#354024" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#354024" stopOpacity={0.0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" opacity={0.2} />
                  <XAxis dataKey="date" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="₹" />
                  <Tooltip
                    formatter={(value: number | string) => [`₹${Number(value).toFixed(2)}`, ""]}
                    labelFormatter={(label) => `Date: ${label}`}
                  />
                  <Area
                    type="monotone"
                    dataKey="gross"
                    name="Gross Revenue"
                    stroke="#6B8E23"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorGross)"
                  />
                  <Area
                    type="monotone"
                    dataKey="settled"
                    name="Settled Funds"
                    stroke="#354024"
                    strokeWidth={2}
                    fillOpacity={1}
                    fill="url(#colorSettled)"
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-sm text-muted-foreground">
                {t("No orders recorded in the selected period yet.")} </div>
            )}
          </div>
        </CardContent>
      </Card>

      {/* Product-Wise Earnings Breakdown */}
      {productBreakdown.length > 0 && (
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#354024]">{t("Product-Wise Revenue Summary")}</CardTitle>
            <CardDescription className="text-xs">
              {t("Direct earnings generated by each sold farm/artisan product (excluding cancelled orders)")} </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {productBreakdown.slice(0, 6).map((item) => (
                <div
                  key={item.id}
                  className="rounded-xl border border-[#E5D7C4]/80 bg-[#FDFBF7] p-3.5 text-xs flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-[#354024] truncate">{item.name}</p>
                    <p className="text-muted-foreground">
                      {item.unitsSold} {item.unit} • {item.orderCount}  {t("order(s)")} </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="font-bold text-[#354024]">₹{item.revenue.toFixed(2)}</p>
                    <p className="text-[10px] text-emerald-700">{t("Settled: ₹")}{item.settledRevenue.toFixed(0)}</p>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      {/* Transactions & Order Itemization Table */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader>
          <div className="flex flex-col gap-4">
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
              <div>
                <CardTitle className="text-base font-bold text-[#354024]">{t("Order Itemization & Settlement Ledger")}</CardTitle>
                <CardDescription>
                  {t("Detailed audit trail of customer orders, fee deductions, refund status, and net payable earnings")} </CardDescription>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Input
                  placeholder={t("Search by order or product...")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-48 sm:w-56 h-8 text-xs"
                />

                <div className="flex rounded-md border border-border p-0.5 bg-muted/40">
                  {(["ALL", "SETTLED", "PENDING_SETTLEMENT", "CANCELLED"] as const).map((st) => (
                    <button
                      key={st}
                      type="button"
                      onClick={() => setStatusFilter(st)}
                      className={`px-2.5 py-1 text-xs font-medium rounded transition-colors ${
                        statusFilter === st
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      {st === "ALL" ? t("All") : st === "PENDING_SETTLEMENT" ? "Pending" : st.charAt(0) + st.slice(1).toLowerCase()}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Date Filter Row */}
            <div className="flex flex-wrap items-end gap-3 pt-1 border-t border-border">
              <div className="space-y-1">
                <Label htmlFor="earn-from" className="text-[11px] font-semibold text-muted-foreground">{t("From Date")}</Label>
                <Input
                  id="earn-from"
                  type="date"
                  value={dateFrom}
                  onChange={(e) => setDateFrom(e.target.value)}
                  className="h-8 text-xs w-40"
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="earn-to" className="text-[11px] font-semibold text-muted-foreground">{t("To Date")}</Label>
                <Input
                  id="earn-to"
                  type="date"
                  value={dateTo}
                  onChange={(e) => setDateTo(e.target.value)}
                  className="h-8 text-xs w-40"
                />
              </div>
              {(dateFrom || dateTo || statusFilter !== "ALL" || searchQuery) && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setDateFrom("")
                    setDateTo("")
                    setStatusFilter("ALL")
                    setSearchQuery("")
                  }}
                  className="h-8 text-xs text-muted-foreground"
                >
                  {t("Clear Filters")} </Button>
              )}
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filteredTransactions.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              <Package className="h-8 w-8 mx-auto mb-2 opacity-50" />
              {t("No order transactions found matching the selected filter criteria.")} </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs text-left">
                <thead className="bg-[#E5D7C4]/30 text-[#354024] uppercase text-[10px] tracking-wider border-b border-border">
                  <tr>
                    <th className="py-2.5 px-3 font-semibold">{t("Order #")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("Date & Customer")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("Ordered Products")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("Gross Value")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("Platform Fee")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("Net Payable")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("Payment")}</th>
                    <th className="py-2.5 px-3 font-semibold">{t("Settlement")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredTransactions.map((tx) => (
                    <tr key={tx.orderId} className="hover:bg-muted/30 transition-colors">
                      <td className="py-3 px-3 font-bold text-[#354024]">#{tx.orderId}</td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-foreground">{tx.customerName}</div>
                        <div className="text-[11px] text-muted-foreground">
                          {new Date(tx.createdAt).toLocaleDateString(locale, {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                          })}
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        <div className="max-w-xs space-y-0.5">
                          {tx.items.map((it, idx) => (
                            <div key={idx} className="text-foreground flex items-center justify-between gap-2">
                              <span className="truncate">{it.productName} × {it.quantity} {it.unit}</span>
                              <span className="text-muted-foreground font-mono">₹{it.lineTotal.toFixed(2)}</span>
                            </div>
                          ))}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-bold font-mono text-foreground">
                        ₹{tx.grossProductValue.toFixed(2)}
                      </td>
                      <td className="py-3 px-3 font-mono text-emerald-700">
                        ₹0.00 <span className="text-[10px] text-muted-foreground">(0%)</span>
                      </td>
                      <td className="py-3 px-3 font-bold font-mono text-emerald-700">
                        ₹{tx.netEarnings.toFixed(2)}
                      </td>
                      <td className="py-3 px-3">
                        <div className="space-y-0.5">
                          <span className="inline-flex items-center px-2 py-0.5 rounded text-[10px] font-semibold bg-muted text-muted-foreground">
                            {tx.paymentProvider}
                          </span>
                          <p className="text-[10px] text-muted-foreground">{tx.paymentStatus}</p>
                        </div>
                      </td>
                      <td className="py-3 px-3">
                        {tx.settlementStatus === "SETTLED" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-emerald-100 text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />  {t("Settled")} </span>
                        ) : tx.settlementStatus === "CANCELLED" ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-rose-100 text-rose-800">
                            <XCircle className="h-3 w-3" />{" "}
                            {tx.paymentStatus === "REFUNDED"
                              ? t("Refunded")
                              : tx.paymentStatus.includes("REFUND")
                              ? tx.paymentStatus.replaceAll("_", " ")
                              : "Cancelled"}
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-semibold bg-amber-100 text-amber-800">
                            <Clock className="h-3 w-3" />  {t("Pending")} </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
