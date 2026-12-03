"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  BadgeIndianRupee,
  ShieldCheck,
  Search,
  RefreshCw,
  Loader2,
  CheckCircle2,
  TrendingDown,
  TrendingUp,
  Info,
  Sparkles,
  Clock,
  Database,
} from "lucide-react"
import { getPriceGuidance } from "@/lib/price-intelligence"
import { FarmerPriceControlModal } from "@/components/farmer-price-control-modal"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

type ProductRow = {
  id: number
  name: string
  category: string
  price: number
  stock: number
  unit: string
}

type LiveMarketResponse = {
  configured: boolean
  sourceType: "LIVE" | "CACHED" | "REGIONAL_BENCHMARK"
  source: string
  fetchedAt?: string
  isStale?: boolean
  totalRecords: number
  allKarnatakaRecordsCount?: number
  cachedFrom?: string
  message?: string
  error?: string
  records: Array<{
    state: string
    district: string
    market: string
    commodity: string
    variety: string
    grade: string
    arrivalDate: string
    minPrice: number
    maxPrice: number
    modalPrice: number
    minPricePerKg: number
    maxPricePerKg: number
    modalPricePerKg: number
  }>
  benchmarkFallback?: {
    commodity: string
    category: string
    unit: string
    minPrice: number
    maxPrice: number
    recommendedPrice: number
    source: string
    isLiveFeed: boolean
    lastUpdated: string
  } | null
}

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Request failed")
    return res.json()
  })

export default function FarmerPricingControlPage() {
  const { t } = useLanguage()
  const { data: products, isLoading, mutate } = useSWR<ProductRow[]>(
    "/api/farmer/products?includeInactive=true",
    fetcher
  )

  const [search, setSearch] = useState("")
  const [selectedProduct, setSelectedProduct] = useState<ProductRow | null>(null)
  const [applyingId, setApplyingId] = useState<number | null>(null)

  const [commodityQuery, setCommodityQuery] = useState("Bajra")
  const [liveMarket, setLiveMarket] = useState<LiveMarketResponse | null>(null)
  const [loadingMarket, setLoadingMarket] = useState(false)

  const enrichedProducts = useMemo(() => {
    const list = Array.isArray(products) ? products : []
    const q = search.trim().toLowerCase()
    return list
      .filter((p) => !q || p.name.toLowerCase().includes(q) || p.category.toLowerCase().includes(q))
      .map((p) => {
        const guidance = getPriceGuidance(p.name, p.category, p.unit)
        let alignment: "RECOMMENDED" | "BELOW_FLOOR" | "ABOVE_MAX" = "RECOMMENDED"
        if (p.price < guidance.minPrice) alignment = "BELOW_FLOOR"
        else if (p.price > guidance.maxPrice) alignment = "ABOVE_MAX"
        return { ...p, guidance, alignment }
      })
  }, [products, search])

  const handleApplyRecommended = async (p: ProductRow & { guidance: { recommendedPrice: number } }) => {
    setApplyingId(p.id)
    try {
      const res = await fetch(`/api/farmer/products/${p.id}/rate`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price: p.guidance.recommendedPrice }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || "Could not update rate")
        return
      }
      toast.success(`"${p.name}" rate updated to ₹${p.guidance.recommendedPrice} / ${p.unit}`)
      mutate()
    } catch {
      toast.error(t("Failed to update product rate"))
    } finally {
      setApplyingId(null)
    }
  }

  const fetchMarketFeed = async (query: string, refresh = false) => {
    setLoadingMarket(true)
    try {
      const params = new URLSearchParams({
        state: "Karnataka",
      })
      if (query.trim()) params.set("commodity", query.trim())
      if (refresh) params.set("refresh", "true")
      const res = await fetch(`/api/market-prices?${params.toString()}`)
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Market lookup failed")
        return
      }
      setLiveMarket(data)
    } catch {
      toast.error(t("Could not fetch market prices"))
    } finally {
      setLoadingMarket(false)
    }
  }

  const handleLookupLiveMarket = async (e?: React.FormEvent) => {
    if (e) e.preventDefault()
    await fetchMarketFeed(commodityQuery)
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#354024] dark:text-foreground flex items-center gap-2">
            <BadgeIndianRupee className="h-6 w-6 text-[#6B8E23]" />
            {t("Farmer Price Control — Fix Product Rate")} </h1>
          <p className="text-sm text-muted-foreground mt-1">
            {t("Compare your farm rates against Karnataka APMC mandi benchmarks and set your exact selling price.")} </p>
        </div>
        <Link href="/farmer/products/new">
          <Button className="bg-[#6B8E23] hover:bg-[#58761c] text-white">{t("Add New Product")}</Button>
        </Link>
      </div>

      {/* Transparency & Isolation Guarantee */}
      <div className="rounded-xl border border-[#6B8E23]/40 bg-[#E5D7C4]/35 p-4 flex items-start gap-3">
        <ShieldCheck className="h-5 w-5 text-[#354024] shrink-0 mt-0.5" />
        <div className="text-xs text-[#354024] space-y-1">
          <p className="font-bold">{t("Strict Customer Price Isolation")}</p>
          <p>
            {t("Mandi benchmark minimums, maximums, and recommended pricing guidance are visible")} <strong>{t("only to sellers")}</strong>{t(". Customers across the marketplace, product pages, cart, and receipts see strictly your fixed selling price per unit.")} </p>
        </div>
      </div>

      {/* Rate Matrix Table */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold text-[#354024]">{t("Your Product Rate Benchmarks")}</CardTitle>
            <CardDescription className="text-xs">
              {t("Review Karnataka APMC Min / Recommended / Max guidance and adjust your selling rate in one click.")} </CardDescription>
          </div>
          <div className="relative">
            <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
            <Input
              placeholder={t("Filter product or category...")}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="pl-8 h-9 w-full sm:w-64 text-xs"
            />
          </div>
        </CardHeader>

        <CardContent>
          {isLoading ? (
            <div className="flex py-12 items-center justify-center">
              <Loader2 className="h-7 w-7 animate-spin text-[#6B8E23]" />
            </div>
          ) : enrichedProducts.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {t("No products found to price. Add a product first to manage its selling rate.")} </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-[#E5D7C4]/30 text-[11px] uppercase tracking-wider text-[#354024]">
                  <tr>
                    <th className="py-3 px-3 font-semibold">{t("Product")}</th>
                    <th className="py-3 px-3 font-semibold">{t("Your Fixed Rate")}</th>
                    <th className="py-3 px-3 font-semibold">{t("Suggested Min / Max")}</th>
                    <th className="py-3 px-3 font-semibold">{t("Recommended Rate")}</th>
                    <th className="py-3 px-3 font-semibold">{t("Market Alignment")}</th>
                    <th className="py-3 px-3 font-semibold text-right">{t("Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {enrichedProducts.map((p) => (
                    <tr key={p.id} className="hover:bg-muted/30">
                      <td className="py-3 px-3">
                        <p className="font-semibold text-sm text-[#354024]">{p.name}</p>
                        <p className="text-[11px] text-muted-foreground">
                          {p.category}  {t("• Unit:")} {p.unit}
                        </p>
                      </td>

                      <td className="py-3 px-3">
                        <span className="text-base font-bold text-[#354024]">
                          ₹{p.price.toFixed(2)}
                        </span>
                        <span className="text-muted-foreground"> / {p.unit}</span>
                      </td>

                      <td className="py-3 px-3 font-mono text-muted-foreground">
                        ₹{p.guidance.minPrice} – ₹{p.guidance.maxPrice}
                      </td>

                      <td className="py-3 px-3">
                        <span className="inline-flex items-center gap-1 rounded-md bg-[#6B8E23]/15 px-2 py-1 font-bold text-[#354024]">
                          <Sparkles className="h-3 w-3 text-[#6B8E23]" />
                          ₹{p.guidance.recommendedPrice} / {p.unit}
                        </span>
                      </td>

                      <td className="py-3 px-3">
                        {p.alignment === "RECOMMENDED" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                            <CheckCircle2 className="h-3 w-3" />  {t("In Mandi Range")} </span>
                        ) : p.alignment === "BELOW_FLOOR" ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                            <TrendingDown className="h-3 w-3" />  {t("Below APMC Min")} </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-blue-100 px-2.5 py-0.5 text-[11px] font-semibold text-blue-800">
                            <TrendingUp className="h-3 w-3" />  {t("Above Suggested Max")} </span>
                        )}
                      </td>

                      <td className="py-3 px-3">
                        <div className="flex items-center justify-end gap-2">
                          {Math.abs(p.price - p.guidance.recommendedPrice) > 0.01 && (
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={applyingId === p.id}
                              onClick={() => handleApplyRecommended(p)}
                              className="h-8 text-xs border-[#6B8E23] text-[#354024] hover:bg-[#6B8E23]/10"
                            >
                              {applyingId === p.id ? t("Applying...") : `Set ₹${p.guidance.recommendedPrice}`}
                            </Button>
                          )}
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => setSelectedProduct(p)}
                            className="h-8 bg-[#6B8E23] hover:bg-[#58761c] text-white text-xs"
                          >
                             {t("Fix Rate")} </Button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Official AGMARKNET Daily Mandi Feed Panel */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader className="space-y-2">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Database className="h-5 w-5 text-[#6B8E23]" />
              <CardTitle className="text-base font-bold text-[#354024]">
                {t("Official AGMARKNET Daily Mandi Feed (data.gov.in)")} </CardTitle>
            </div>
            {liveMarket && (
              <div>
                {liveMarket.sourceType === "LIVE" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-100 text-emerald-800 border border-emerald-300">
                    <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                    {t("LIVE DAILY AGMARKNET FEED")} </span>
                )}
                {liveMarket.sourceType === "CACHED" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-blue-100 text-blue-800 border border-blue-300">
                    <Clock className="h-3 w-3" />
                    {liveMarket.isStale ? t("CACHED DAILY MANDI FEED (STALE FALLBACK)") : t("CACHED DAILY MANDI FEED (30m TTL)")}
                  </span>
                )}
                {liveMarket.sourceType === "REGIONAL_BENCHMARK" && (
                  <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold bg-amber-100 text-amber-800 border border-amber-300">
                    <Info className="h-3 w-3" />
                    {t("REGIONAL APMC BENCHMARK (FALLBACK)")} </span>
                )}
              </div>
            )}
          </div>
          <CardDescription className="text-xs">
            {t("Query official Karnataka APMC daily wholesale arrivals published by the Directorate of Marketing & Inspection (DMI), Ministry of Agriculture & Farmers Welfare (Resource ID:")} <code className="text-xs font-mono bg-muted px-1 py-0.5 rounded">9ef84268-d588-465a-a308-a864a43d0070</code>).
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleLookupLiveMarket} className="flex flex-col sm:flex-row gap-2 max-w-lg">
            <Input
              value={commodityQuery}
              onChange={(e) => setCommodityQuery(e.target.value)}
              placeholder={t("Enter crop (e.g. Bajra, Ragi, Maize, Paddy, Tomato, Onion)")}
              className="h-9 text-xs flex-1"
            />
            <Button
              type="submit"
              disabled={loadingMarket}
              className="h-9 bg-[#6B8E23] hover:bg-[#58761c] text-white gap-1.5 text-xs shrink-0"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingMarket ? "animate-spin" : ""}`} />
              {t("Check Mandi Feed")} </Button>
            <Button
              type="button"
              variant="outline"
              disabled={loadingMarket}
              onClick={() => {
                setCommodityQuery("")
                fetchMarketFeed("")
              }}
              className="h-9 border-[#6B8E23] text-[#354024] text-xs shrink-0"
            >
              {t("All Karnataka Mandis")} </Button>
          </form>

          {/* Quick filter pills */}
          <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
            <span className="text-[11px] font-medium mr-1">{t("Quick Select:")}</span>
            {["Bajra", "Ragi", "Maize", "Paddy", "Red gram", "Tomato", "Onion"].map((crop) => (
              <button
                key={crop}
                type="button"
                onClick={() => {
                  setCommodityQuery(crop)
                  fetchMarketFeed(crop)
                }}
                className={`px-2 py-0.5 rounded text-xs border transition-colors ${
                  commodityQuery.toLowerCase() === crop.toLowerCase()
                    ? "bg-[#6B8E23] text-white border-[#6B8E23]"
                    : "bg-muted/50 hover:bg-muted border-border text-foreground"
                }`}
              >
                {t(crop)}
              </button>
            ))}
          </div>

          {/* Daily Terminology & Scope Banner */}
          <div className="rounded-lg border border-border bg-muted/20 p-2.5 text-[11px] text-muted-foreground flex items-center justify-between gap-2">
            <div>
              <strong>{t("Terminology:")}</strong> {t("Official AGMARKNET Daily Mandi Arrival Data (APMC Wholesale). Observations are reported daily by APMC market committees; this feed displays actual daily arrivals, not intraday auction ticker ticks.")} </div>
            {liveMarket?.fetchedAt && (
              <span className="shrink-0 text-muted-foreground">
                {liveMarket.sourceType === "CACHED" ? t("Cached At:") : t("Fetched At:")}{" "}
                {new Date(liveMarket.fetchedAt).toLocaleTimeString()}
              </span>
            )}
          </div>

          {/* Unconfigured or Upstream Benchmark Fallback Notice */}
          {liveMarket && (!liveMarket.configured || (liveMarket.sourceType === "REGIONAL_BENCHMARK" && liveMarket.error)) && (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-800 flex items-start gap-2">
              <Info className="h-4 w-4 shrink-0 mt-0.5" />
              <div className="space-y-1">
                <p className="font-semibold">
                  {liveMarket.configured
                    ? t("Live AGMARKNET Feed Temporarily Unavailable — Regional Benchmark Active")
                    : t("Live AGMARKNET Feed Not Configured")}
                </p>
                <p>
                  {liveMarket.configured
                    ? t("Showing deterministic Karnataka Regional APMC Benchmarks until upstream mandi data responds.")
                    : (
                      <>
                        <code>DATA_GOV_IN_API_KEY</code> {t("is not configured. Active product rates use deterministic Karnataka Regional APMC Benchmarks (")}<code>lib/price-intelligence.ts</code>).
                      </>
                    )}
                </p>
              </div>
            </div>
          )}

          {/* Live / Cached Records Table */}
          {liveMarket && liveMarket.configured && (
            <div className="space-y-3">
              {liveMarket.records.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border p-4 space-y-3 bg-muted/10">
                  <p className="text-xs text-muted-foreground">
                    {t("No daily mandi arrival records returned for “")}<strong>{commodityQuery || "All"}</strong>{t("” in Karnataka mandis on today's observation date.")} </p>

                  {/* Fallback to regional benchmark guidance */}
                  {liveMarket.benchmarkFallback && (
                    <div className="rounded-md border border-amber-200 bg-amber-50/70 p-3 text-xs text-amber-900 space-y-2">
                      <div className="flex items-center gap-1.5 font-bold text-amber-800">
                        <Info className="h-4 w-4" />
                        <span>{t("Regional APMC Benchmark Fallback: “")}{liveMarket.benchmarkFallback.commodity}”</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2 pt-1 text-center">
                        <div className="bg-white/80 p-2 rounded border border-amber-200">
                          <span className="text-[10px] text-muted-foreground block uppercase">{t("Suggested Floor")}</span>
                          <span className="font-bold text-amber-900">₹{liveMarket.benchmarkFallback.minPrice} / {liveMarket.benchmarkFallback.unit}</span>
                        </div>
                        <div className="bg-white/80 p-2 rounded border border-amber-200">
                          <span className="text-[10px] text-muted-foreground block uppercase">{t("Recommended Modal")}</span>
                          <span className="font-bold text-emerald-700 text-sm">₹{liveMarket.benchmarkFallback.recommendedPrice} / {liveMarket.benchmarkFallback.unit}</span>
                        </div>
                        <div className="bg-white/80 p-2 rounded border border-amber-200">
                          <span className="text-[10px] text-muted-foreground block uppercase">{t("Suggested Max")}</span>
                          <span className="font-bold text-amber-900">₹{liveMarket.benchmarkFallback.maxPrice} / {liveMarket.benchmarkFallback.unit}</span>
                        </div>
                      </div>
                      <p className="text-[11px] text-amber-700 pt-1">
                        {t("Source:")} {liveMarket.benchmarkFallback.source} {t("(Deterministic benchmark preserved in")} <code>lib/price-intelligence.ts</code>)
                      </p>
                    </div>
                  )}
                </div>
              ) : (
                <div className="overflow-x-auto rounded-md border">
                  <table className="w-full text-left text-xs">
                    <thead className="border-b bg-muted/50 text-[11px] uppercase tracking-wider text-[#354024]">
                      <tr>
                        <th className="py-2.5 px-3 font-semibold">{t("APMC Market / District")}</th>
                        <th className="py-2.5 px-3 font-semibold">{t("Commodity & Variety")}</th>
                        <th className="py-2.5 px-3 font-semibold">{t("Grade")}</th>
                        <th className="py-2.5 px-3 font-semibold">{t("Arrival Date")}</th>
                        <th className="py-2.5 px-3 font-semibold">{t("Min – Max Range")}</th>
                        <th className="py-2.5 px-3 font-semibold">{t("Official Modal Price")}</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border">
                      {liveMarket.records.map((r, i) => (
                        <tr key={i} className="hover:bg-muted/30">
                          <td className="py-2.5 px-3">
                            <p className="font-semibold text-[#354024]">{r.market}</p>
                            <p className="text-[11px] text-muted-foreground">{r.district}{t(", Karnataka")}</p>
                          </td>
                          <td className="py-2.5 px-3">
                            <p className="font-medium text-foreground">{r.commodity}</p>
                            <p className="text-[11px] text-muted-foreground">{t("Variety:")} {r.variety || "Standard"}</p>
                          </td>
                          <td className="py-2.5 px-3">
                            <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-mono bg-muted text-muted-foreground">
                              {r.grade || "FAQ"}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 font-mono text-muted-foreground">
                            {r.arrivalDate}
                          </td>
                          <td className="py-2.5 px-3 font-mono">
                            <div>₹{r.minPrice} – ₹{r.maxPrice} <span className="text-[10px] text-muted-foreground">{t("/qtl")}</span></div>
                            <div className="text-[10px] text-muted-foreground">(₹{r.minPricePerKg.toFixed(2)} – ₹{r.maxPricePerKg.toFixed(2)}  {t("/kg)")}</div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="text-sm font-bold text-[#354024]">
                              ₹{r.modalPrice} <span className="text-[10px] font-normal text-muted-foreground">{t("/qtl")}</span>
                            </div>
                            <div className="text-xs font-semibold text-emerald-700">
                              ₹{r.modalPricePerKg.toFixed(2)} <span className="text-[10px] font-normal text-muted-foreground">{t("/kg")}</span>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      <FarmerPriceControlModal
        isOpen={Boolean(selectedProduct)}
        onClose={() => setSelectedProduct(null)}
        product={selectedProduct}
        onSuccess={() => {
          setSelectedProduct(null)
          mutate()
        }}
      />
    </div>
  )
}
