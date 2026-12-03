"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import useSWR from "swr"
import { Scale, Search, MapPin, ShoppingCart, Loader2, ArrowRight, CheckCircle2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useCart } from "@/lib/cart-context"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

interface CompareItem {
  id: number
  name: string
  category: string
  price: number
  unit: string
  stock: number
  imageUrl: string | null
  distanceKm: number | null
  withinDeliveryRadius: boolean
  farmer: {
    id: number
    name: string
    location: string
  }
  unitComparison: {
    unitGroup: "weight" | "volume" | "count"
    baseUnitLabel: string
    normalizedPrice: number
    convertible: boolean
    compatibleWithAnchor: boolean
  }
}

interface CompareResponse {
  query: string
  category: string | null
  locationSet: boolean
  items: CompareItem[]
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Comparison fetch failed")
    return r.json()
  })

function CompareContent() {
  const { t } = useLanguage()
  const searchParams = useSearchParams()
  const { addToCart } = useCart()
  const initialProductId = searchParams.get("productId") || ""
  const initialQuery = searchParams.get("q") || ""

  const [inputQuery, setInputQuery] = useState(initialQuery)
  const [activeUrl, setActiveUrl] = useState(() => {
    if (initialProductId) return `/api/customer/compare?productId=${encodeURIComponent(initialProductId)}`
    if (initialQuery) return `/api/customer/compare?q=${encodeURIComponent(initialQuery)}`
    return "/api/customer/compare?q=Tomato"
  })

  const { data, isLoading } = useSWR<CompareResponse>(activeUrl, fetcher)

  const handleSearch = (e: React.FormEvent) => {
    e.preventDefault()
    const clean = inputQuery.trim()
    setActiveUrl(clean ? `/api/customer/compare?q=${encodeURIComponent(clean)}` : "/api/customer/compare")
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816] flex items-center gap-2">
          <Scale className="h-6 w-6 text-[#6B8E23]" /> {t("Smart Price Comparison")} </h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Compare equivalent products across farmers with automatic unit normalization (e.g. per kg or per litre).")} </p>
      </div>

      <Card className="border-[#E5D7C4] bg-white">
        <CardContent className="p-4 space-y-3">
          <form onSubmit={handleSearch} className="flex flex-col gap-2 sm:flex-row">
            <label htmlFor="compare-query" className="sr-only">
              {t("Product name to compare")} </label>
            <Input
              id="compare-query"
              value={inputQuery}
              onChange={(e) => setInputQuery(e.target.value)}
              placeholder={t("Search e.g. Tomato, Onion, Rice, Dal, Honey, Milk...")}
              className="flex-1 border-[#E5D7C4]"
            />
            <Button type="submit" className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
              <Search className="h-4 w-4" /> {t("Compare Farmers")} </Button>
          </form>
          <div className="flex flex-wrap gap-2">
            {["Tomato", "Onion", "Rice", "Dal", "Milk", "Honey", "Turmeric"].map((term) => (
              <button
                key={term}
                type="button"
                onClick={() => {
                  setInputQuery(term)
                  setActiveUrl(`/api/customer/compare?q=${encodeURIComponent(term)}`)
                }}
                className="rounded-full border border-[#E5D7C4] bg-[#F8F5F0] px-3 py-1 text-xs font-medium text-[#354024] hover:border-[#6B8E23]"
              >
                {t(term)}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {isLoading ? (
        <div className="flex min-h-[35vh] items-center justify-center gap-2 text-[#5e6b54]">
          <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
          {t("Comparing farm listings...")} </div>
      ) : !data || data.items.length === 0 ? (
        <Card className="border-dashed border-[#d7c6b0] bg-white">
          <CardContent className="p-10 text-center text-sm text-[#5e6b54]">
            {t("No matching in-stock listings found for comparison. Try searching another product name.")} </CardContent>
        </Card>
      ) : (
        <div className="overflow-x-auto rounded-2xl border border-[#E5D7C4] bg-white">
          <table className="w-full text-left text-sm">
            <thead className="bg-[#354024] text-[#E5D7C4] text-xs uppercase">
              <tr>
                <th className="p-3.5">{t("Product")}</th>
                <th className="p-3.5">{t("Producer & Location")}</th>
                <th className="p-3.5">{t("Selling Price")}</th>
                <th className="p-3.5">{t("Normalized Rate")}</th>
                <th className="p-3.5">{t("Stock & Delivery")}</th>
                <th className="p-3.5 text-right">{t("Action")}</th>
              </tr>
            </thead>
            <tbody>
              {data.items.map((item, idx) => (
                <tr key={item.id} className="border-t border-[#F0EAE0] hover:bg-[#FDFBF7]">
                  <td className="p-3.5">
                    <Link href={`/marketplace/${item.id}`} className="font-bold text-[#1D2816] hover:text-[#6B8E23]">
                      {item.name}
                    </Link>
                    <p className="text-xs text-[#5e6b54]">{item.category}</p>
                    {idx === 0 && item.unitComparison.compatibleWithAnchor && (
                      <span className="mt-1 inline-flex items-center gap-1 rounded-full bg-[#eaf3e9] px-2 py-0.5 text-[10px] font-bold text-[#354024]">
                        <CheckCircle2 className="h-3 w-3 text-[#6B8E23]" /> {t("Lowest Normalized Rate")}
                      </span>
                    )}
                  </td>
                  <td className="p-3.5 text-xs">
                    <p className="font-semibold text-[#1D2816]">{item.farmer.name}</p>
                    <p className="text-[#5e6b54] flex items-center gap-1 mt-0.5">
                      <MapPin className="h-3 w-3 text-[#6B8E23]" />
                      {item.farmer.location}
                      {item.distanceKm !== null ? ` · ${item.distanceKm} km` : ""}
                    </p>
                  </td>
                  <td className="p-3.5 font-bold text-[#354024]">
                    ₹{item.price} <span className="text-xs font-normal text-[#5e6b54]">/ {item.unit}</span>
                  </td>
                  <td className="p-3.5 text-xs">
                    <span className="font-bold text-[#1D2816]">
                      ₹{item.unitComparison.normalizedPrice.toFixed(2)} / {item.unitComparison.baseUnitLabel}
                    </span>
                    {!item.unitComparison.compatibleWithAnchor && (
                      <p className="text-[10px] text-amber-700 mt-0.5">{t("Different unit scale")}</p>
                    )}
                  </td>
                  <td className="p-3.5 text-xs">
                    <p className="text-[#1D2816] font-medium">
                      {item.stock} {item.unit} {t("available")}
                    </p>
                    <p className={item.withinDeliveryRadius ? "text-[#6B8E23]" : "text-amber-700"}>
                      {item.distanceKm === null
                        ? t("Set address to verify radius")
                        : item.withinDeliveryRadius
                        ? t("Within 50 km radius")
                        : t("Outside 50 km radius")}
                    </p>
                  </td>
                  <td className="p-3.5 text-right space-x-2 whitespace-nowrap">
                    <Link href={`/marketplace/${item.id}`}>
                      <Button size="sm" variant="outline" className="border-[#E5D7C4] text-xs h-8">
                        {t("View")} <ArrowRight className="h-3 w-3 ml-1" />
                      </Button>
                    </Link>
                    <Button
                      size="sm"
                      disabled={item.stock <= 0}
                      onClick={async () => {
                        await addToCart({
                          id: String(item.id),
                          name: item.name,
                          price: item.price,
                          unit: item.unit,
                          imageUrl: item.imageUrl || undefined,
                          farmer: item.farmer.name,
                          category: item.category,
                          description: "",
                          stock: item.stock,
                        })
                        toast.success(`Added ${item.name} to cart`)
                      }}
                      className="bg-[#6B8E23] hover:bg-[#57751c] text-white text-xs h-8 gap-1"
                    >
                      <ShoppingCart className="h-3.5 w-3.5" /> {t("Add")}
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  )
}

export default function CustomerComparePage() {
  const { t } = useLanguage()
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#5e6b54]">{t("Loading comparison...")}</div>}>
      <CompareContent />
    </Suspense>
  )
}
