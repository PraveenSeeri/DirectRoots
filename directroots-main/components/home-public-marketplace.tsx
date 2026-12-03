"use client"

import { useState, useEffect } from "react"
import Link from "next/link"
import { Search, ArrowRight, Loader2, Store, Sparkles } from "lucide-react"
import { Input } from "@/components/ui/input"
import { Button } from "@/components/ui/button"
import { ProductCard } from "@/components/product-card"
import { categories } from "@/lib/data"
import { useLanguage } from "@/lib/LanguageContext"
import { cn } from "@/lib/utils"

interface PublicProduct {
  id: number
  farmerId: number
  name: string
  description: string | null
  price: number
  stock: number
  imageUrl: string | null
  category: string
  unit: string
  distanceKm: number | null
  averageRating: number
  reviewCount: number
  farmer: {
    id: number
    name: string
    farmName: string
    profileImage: string | null
    location: string
    availability?: "AVAILABLE" | "TEMPORARILY_AWAY" | "NOT_ACCEPTING_ORDERS"
  }
}

export function HomePublicMarketplace() {
  const { t } = useLanguage()
  const [selectedCategory, setSelectedCategory] = useState("All")
  const [searchText, setSearchText] = useState("")
  const [products, setProducts] = useState<PublicProduct[]>([])
  const [totalCount, setTotalCount] = useState<number>(0)
  const [loading, setLoading] = useState<boolean>(true)

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      setLoading(true)
      try {
        const params = new URLSearchParams({ page: "1", limit: "48", sort: "newest" })
        if (selectedCategory !== "All") params.set("category", selectedCategory)
        if (searchText.trim()) params.set("search", searchText.trim())
        const res = await fetch(`/api/products?${params.toString()}`, { signal: controller.signal })
        if (res.ok) {
          const data = await res.json()
          const rawList: PublicProduct[] = Array.isArray(data.products) ? data.products : []
          // Round-robin interleave by farmerId so visitors immediately see products from all registered farmers
          const byFarmer = new Map<number, PublicProduct[]>()
          for (const item of rawList) {
            const arr = byFarmer.get(item.farmerId) || []
            arr.push(item)
            byFarmer.set(item.farmerId, arr)
          }
          const interleaved: PublicProduct[] = []
          const queues = Array.from(byFarmer.values())
          while (interleaved.length < 12 && queues.some((q) => q.length > 0)) {
            for (const q of queues) {
              const nextItem = q.shift()
              if (nextItem) {
                interleaved.push(nextItem)
                if (interleaved.length >= 12) break
              }
            }
          }
          setProducts(interleaved)
          setTotalCount(data.pagination?.total ?? 0)
        }
      } catch (err) {
        if (!(err instanceof DOMException && err.name === "AbortError")) {
          console.error("[HomePublicMarketplace]", err)
        }
      } finally {
        setLoading(false)
      }
    }, 250)

    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [selectedCategory, searchText])

  return (
    <section id="public-marketplace" className="mx-auto max-w-7xl px-5 py-14 md:px-8 md:py-16">
      <div className="flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="inline-flex items-center gap-1.5 text-[10px] font-extrabold tracking-[.18em] text-[#43845a]">
            <Sparkles className="h-3.5 w-3.5" />
            {t("PUBLIC MARKETPLACE • BROWSE FREELY")}
          </p>
          <h2 className="mt-2 text-3xl font-bold tracking-[-.04em] text-[#183729] md:text-4xl">
            {t("Fresh from Karnataka Farms & Artisans")}
          </h2>
          <p className="mt-2 max-w-2xl text-sm text-[#5e7064]">
            {t("Explore authentic produce, dairy, grains, and handmade crafts from all registered producers — no sign-in required to browse.")}
          </p>
        </div>

        <Link
          href={searchText.trim() ? `/marketplace?q=${encodeURIComponent(searchText.trim())}` : "/marketplace"}
          className="inline-flex shrink-0 items-center gap-2 rounded-xl bg-[#1e6a4b] px-5 py-3 text-xs font-bold text-white transition hover:bg-[#193f2f]"
        >
          {t("Explore full catalogue")} ({totalCount || 71})
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>

      {/* Search + Category Pills */}
      <div className="mt-7 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="relative w-full md:max-w-sm">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718074]" />
          <Input
            type="text"
            value={searchText}
            onChange={(e) => setSearchText(e.target.value)}
            placeholder={t("Search produce, crafts, or farms...")}
            className="bg-white pl-10 border-[#dce5d9]"
          />
        </div>

        <div className="flex flex-wrap gap-2">
          {categories.slice(0, 7).map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              className={cn(
                "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors border",
                selectedCategory === cat
                  ? "bg-[#1e6a4b] text-white border-[#1e6a4b]"
                  : "bg-white text-[#4b5e52] border-[#dce5d9] hover:bg-[#eaf3e9]"
              )}
            >
              {t(cat)}
            </button>
          ))}
        </div>
      </div>

      {/* Product Grid */}
      {loading ? (
        <div className="mt-10 flex items-center justify-center py-12 text-[#5e7064]">
          <Loader2 className="mr-2 h-5 w-5 animate-spin text-[#1e6a4b]" />
          <span className="text-sm font-medium">{t("Loading available products...")}</span>
        </div>
      ) : products.length === 0 ? (
        <div className="mt-8 rounded-2xl border border-dashed border-[#c7d7c5] bg-white p-10 text-center">
          <Store className="mx-auto h-8 w-8 text-[#718074]" />
          <p className="mt-3 text-sm font-semibold text-[#183729]">
            {t("No matching products found")}
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-4"
            onClick={() => {
              setSelectedCategory("All")
              setSearchText("")
            }}
          >
            {t("Reset filters")}
          </Button>
        </div>
      ) : (
        <div className="mt-8 grid gap-5 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((p) => (
            <ProductCard
              key={p.id}
              product={{
                id: String(p.id),
                name: p.name,
                price: p.price,
                unit: p.unit,
                image: p.imageUrl,
                imageUrl: p.imageUrl,
                farmer: p.farmer,
                category: p.category,
                description: p.description,
                stock: p.stock,
                distanceKm: p.distanceKm,
                averageRating: p.averageRating,
                reviewCount: p.reviewCount,
              }}
            />
          ))}
        </div>
      )}
    </section>
  )
}
