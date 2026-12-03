"use client"

import { useState, useEffect, useCallback, useRef } from "react"
import {
  Search, SlidersHorizontal, X, Loader2, MapPin,
  ChevronLeft, ChevronRight, RotateCcw, Compass, ArrowUpDown
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ProductCard } from "@/components/product-card"
import { categories } from "@/lib/data"
import { useLanguage } from "@/lib/LanguageContext"
import { cn } from "@/lib/utils"

interface ApiProduct {
  id: number
  farmerId: number
  name: string
  description: string | null
  price: number
  stock: number
  imageUrl: string | null
  category: string
  unit: string
  harvestDate: string | null
  isOrganic: boolean
  isHandmade: boolean
  craftType: string | null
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

interface ApiResponse {
  products: ApiProduct[]
  pagination: {
    total: number
    page: number
    limit: number
    totalPages: number
  }
  locationMeta: {
    lat: number
    lng: number
    effectiveRadiusKm: number
    source: "authenticated_profile" | "guest_preference" | "default_bidar"
    isDefaultHub: boolean
  }
}

export default function MarketplacePage() {
  const { t } = useLanguage()

  // ─── Filter & Search State ──────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState("")
  const [debouncedSearch, setDebouncedSearch] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("All")
  const [maxDistanceKm, setMaxDistanceKm] = useState<number | "ALL">("ALL")
  const [sortBy, setSortBy] = useState<string>("nearest")
  const [minPrice, setMinPrice] = useState<string>("")
  const [maxPrice, setMaxPrice] = useState<string>("")
  const [minRating, setMinRating] = useState<number>(0)
  const [isOrganicOnly, setIsOrganicOnly] = useState<boolean>(false)
  const [isHandmadeOnly, setIsHandmadeOnly] = useState<boolean>(false)
  const [page, setPage] = useState<number>(1)

  // Guest Coordinates (if requested)
  const [guestCoords, setGuestCoords] = useState<{ lat: number; lng: number } | null>(null)
  const [isLocating, setIsLocating] = useState<boolean>(false)

  // Response State
  const [products, setProducts] = useState<ApiProduct[]>([])
  const [pagination, setPagination] = useState({ total: 0, page: 1, limit: 12, totalPages: 1 })
  const [locationMeta, setLocationMeta] = useState<ApiResponse["locationMeta"] | null>(null)

  const [isLoading, setIsLoading] = useState<boolean>(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [showMobileFilters, setShowMobileFilters] = useState<boolean>(false)
  const [isUrlReady, setIsUrlReady] = useState<boolean>(false)

  // Search Debounce (350ms)
  const debounceTimerRef = useRef<NodeJS.Timeout | null>(null)
  const abortControllerRef = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!isUrlReady) return
    if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    debounceTimerRef.current = setTimeout(() => {
      setDebouncedSearch(searchQuery)
      setPage(1) // Reset to page 1 on new search
    }, 350)
    return () => {
      if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current)
    }
  }, [searchQuery, isUrlReady])

  // Initialize search from URL query if present before first fetch
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get("q")
    if (q) {
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSearchQuery(q)
      setDebouncedSearch(q)
    }
    setIsUrlReady(true)
  }, [])

  // ─── Fetch Products from Server ─────────────────────────────────────────────
  const loadProducts = useCallback(async () => {
    if (!isUrlReady) return

    if (abortControllerRef.current) {
      abortControllerRef.current.abort()
    }
    const controller = new AbortController()
    abortControllerRef.current = controller

    setIsLoading(true)
    setFetchError(null)

    try {
      const params = new URLSearchParams()
      params.set("page", String(page))
      params.set("limit", "12")
      params.set("sort", sortBy)

      if (typeof maxDistanceKm === "number" && maxDistanceKm > 0) {
        params.set("maxDistanceKm", String(maxDistanceKm))
      }
      if (selectedCategory && selectedCategory !== "All") {
        params.set("category", selectedCategory)
      }
      if (debouncedSearch.trim()) {
        params.set("search", debouncedSearch.trim())
      }
      if (minPrice && !isNaN(parseFloat(minPrice))) {
        params.set("minPrice", minPrice)
      }
      if (maxPrice && !isNaN(parseFloat(maxPrice))) {
        params.set("maxPrice", maxPrice)
      }
      if (minRating > 0) {
        params.set("minRating", String(minRating))
      }
      if (isOrganicOnly) {
        params.set("organic", "true")
      }
      if (isHandmadeOnly) {
        params.set("handmade", "true")
      }
      if (guestCoords) {
        params.set("lat", String(guestCoords.lat))
        params.set("lng", String(guestCoords.lng))
      }

      const res = await fetch(`/api/products?${params.toString()}`, { signal: controller.signal })
      if (!res.ok) {
        throw new Error("Failed to load products")
      }

      const data: ApiResponse = await res.json()
      setProducts(data.products || [])
      setPagination(data.pagination || { total: 0, page: 1, limit: 12, totalPages: 1 })
      setLocationMeta(data.locationMeta || null)
    } catch (err: unknown) {
      if (err instanceof Error && err.name === "AbortError") return
      console.error(err)
      setFetchError("Unable to load products. Please check your connection and try again.")
    } finally {
      if (abortControllerRef.current === controller) {
        setIsLoading(false)
      }
    }
  }, [
    isUrlReady,
    page,
    sortBy,
    maxDistanceKm,
    selectedCategory,
    debouncedSearch,
    minPrice,
    maxPrice,
    minRating,
    isOrganicOnly,
    isHandmadeOnly,
    guestCoords,
  ])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadProducts()
    return () => {
      if (abortControllerRef.current) {
        abortControllerRef.current.abort()
      }
    }
  }, [loadProducts])

  // ─── Browser Geolocation Action ─────────────────────────────────────────────
  const handleDetectLocation = () => {
    if (!("geolocation" in navigator)) {
      alert("Geolocation is not supported by your browser.")
      return
    }

    setIsLocating(true)
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setGuestCoords({
          lat: parseFloat(pos.coords.latitude.toFixed(5)),
          lng: parseFloat(pos.coords.longitude.toFixed(5)),
        })
        setPage(1)
        setIsLocating(false)
      },
      (err) => {
        console.warn("Geolocation denied or timed out:", err)
        setIsLocating(false)
      },
      { timeout: 5000 }
    )
  }

  // ─── Reset All Filters ──────────────────────────────────────────────────────
  const handleResetFilters = () => {
    setSearchQuery("")
    setDebouncedSearch("")
    setSelectedCategory("All")
    setMaxDistanceKm("ALL")
    setSortBy("nearest")
    setMinPrice("")
    setMaxPrice("")
    setMinRating(0)
    setIsOrganicOnly(false)
    setIsHandmadeOnly(false)
    setPage(1)
  }

  const hasActiveFilters =
    selectedCategory !== "All" ||
    maxDistanceKm !== "ALL" ||
    sortBy !== "nearest" ||
    minPrice !== "" ||
    maxPrice !== "" ||
    minRating > 0 ||
    isOrganicOnly ||
    isHandmadeOnly ||
    debouncedSearch.trim().length > 0

  return (
    <div className="min-h-screen bg-[#FDFBF7]">
      {/* ─── Header ───────────────────────────────────────────────────────── */}
      <div className="border-b border-[#6B8E23]/30 bg-secondary/30 py-8">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <h1 className="text-3xl font-extrabold tracking-tight text-stone-900">{t("Marketplace")}</h1>
          <p className="mt-1.5 text-sm text-stone-600">
            {t("Fresh local produce and handmade artisan crafts within your community.")}
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-6 lg:px-8">
        {/* ─── Location Status Banner ───────────────────────────────────────── */}
        {locationMeta?.isDefaultHub && (
          <div className="mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl bg-amber-50/90 border border-amber-200 text-amber-900 text-xs sm:text-sm">
            <div className="flex items-center gap-2">
              <Compass className="h-4 w-4 text-amber-600 shrink-0" />
              <span>
                <strong>{t("Showing all available produce & crafts across Karnataka.")}</strong>{" "}
                {t("Set your delivery location to see produce and crafts closest to you.")}
              </span>
            </div>
            <Button
              variant="outline"
              size="sm"
              onClick={handleDetectLocation}
              disabled={isLocating}
              className="shrink-0 bg-white border-amber-300 text-amber-900 hover:bg-amber-100 text-xs gap-1.5"
            >
              {isLocating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <MapPin className="h-3.5 w-3.5" />}
              {isLocating ? t("Detecting Location...") : t("Use My Location")}
            </Button>
          </div>
        )}

        {guestCoords && (
          <div className="mb-6 flex items-center justify-between gap-2 p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs">
            <div className="flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
              <span>{t("Using your detected browser location for distance calculation.")}</span>
            </div>
            <button
              onClick={() => {
                setGuestCoords(null)
                setPage(1)
              }}
              className="font-semibold text-emerald-700 hover:underline cursor-pointer"
            >
              {t("Reset to Hub")}
            </button>
          </div>
        )}

        {/* ─── Top Control Bar: Search & Sort ───────────────────────────────── */}
        <div className="mb-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          {/* Search Input */}
          <div className="relative flex-1 sm:max-w-md">
            <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-stone-400" />
            <Input
              placeholder={t("Search produce, crafts, or farms...")}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="pl-9 bg-white"
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery("")}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-700"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {/* Sort Selector & Mobile Filter Button */}
          <div className="flex items-center gap-2.5">
            <div className="flex items-center gap-1.5 text-xs text-stone-600 bg-white border border-stone-200 rounded-lg px-2.5 py-1.5 shadow-2xs">
              <ArrowUpDown className="h-3.5 w-3.5 text-stone-500" />
              <label htmlFor="sort-select" className="font-medium shrink-0">{t("Sort:")}</label>
              <select
                id="sort-select"
                value={sortBy}
                onChange={(e) => {
                  setSortBy(e.target.value)
                  setPage(1)
                }}
                className="bg-transparent text-xs font-semibold text-stone-800 focus:outline-none cursor-pointer"
              >
                <option value="nearest">{t("Nearest to Me")}</option>
                <option value="price_asc">{t("Price: Low to High")}</option>
                <option value="price_desc">{t("Price: High to Low")}</option>
                <option value="rating_desc">{t("Highest Rated")}</option>
                <option value="newest">{t("Newest Arrivals")}</option>
              </select>
            </div>

            <Button
              variant="outline"
              size="sm"
              className="gap-1.5 lg:hidden text-xs"
              onClick={() => setShowMobileFilters(!showMobileFilters)}
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              {t("Filters")}
              {hasActiveFilters && <span className="h-2 w-2 rounded-full bg-primary" />}
            </Button>
          </div>
        </div>

        {/* ─── Active Filter Pills ─────────────────────────────────────────── */}
        {hasActiveFilters && (
          <div className="mb-6 flex flex-wrap items-center gap-1.5 text-xs">
            <span className="text-stone-500 font-medium mr-1">{t("Active filters:")}</span>

            {selectedCategory !== "All" && (
              <Badge variant="secondary" className="gap-1 bg-white border border-stone-200 text-stone-800">
                {t("Category:")} {selectedCategory}
                <X className="h-3 w-3 cursor-pointer" onClick={() => setSelectedCategory("All")} />
              </Badge>
            )}

            {typeof maxDistanceKm === "number" && (
              <Badge variant="secondary" className="gap-1 bg-white border border-stone-200 text-stone-800">
                {t("Within")} {maxDistanceKm} {t("km")} <X className="h-3 w-3 cursor-pointer" onClick={() => setMaxDistanceKm("ALL")} />
              </Badge>
            )}

            {minRating > 0 && (
              <Badge variant="secondary" className="gap-1 bg-white border border-stone-200 text-stone-800">
                {minRating}{t("★ & above")} <X className="h-3 w-3 cursor-pointer" onClick={() => setMinRating(0)} />
              </Badge>
            )}

            {isOrganicOnly && (
              <Badge variant="secondary" className="gap-1 bg-white border border-stone-200 text-stone-800">
                {t("Organic Certified")} <X className="h-3 w-3 cursor-pointer" onClick={() => setIsOrganicOnly(false)} />
              </Badge>
            )}

            {isHandmadeOnly && (
              <Badge variant="secondary" className="gap-1 bg-white border border-stone-200 text-stone-800">
                {t("Handmade Crafts")} <X className="h-3 w-3 cursor-pointer" onClick={() => setIsHandmadeOnly(false)} />
              </Badge>
            )}

            {(minPrice !== "" || maxPrice !== "") && (
              <Badge variant="secondary" className="gap-1 bg-white border border-stone-200 text-stone-800">
                {t("Price: ₹")}{minPrice || "0"} - ₹{maxPrice || "Any"}
                <X
                  className="h-3 w-3 cursor-pointer"
                  onClick={() => {
                    setMinPrice("")
                    setMaxPrice("")
                  }}
                />
              </Badge>
            )}

            <button
              onClick={handleResetFilters}
              className="text-stone-500 hover:text-stone-800 font-semibold underline text-xs ml-2 flex items-center gap-1 cursor-pointer"
            >
              <RotateCcw className="h-3 w-3" /> {t("Clear all")} </button>
          </div>
        )}

        {/* ─── Main Content Grid: Sidebar + Results ─────────────────────────── */}
        <div className="flex flex-col gap-8 lg:flex-row">
          {/* Desktop Filter Sidebar */}
          <aside className="hidden w-64 shrink-0 lg:block">
            <div className="sticky top-20 space-y-6 rounded-2xl border border-stone-200 bg-white p-5 shadow-xs">
              <div className="flex items-center justify-between pb-3 border-b border-stone-100">
                <h3 className="font-bold text-stone-900 text-sm">{t("Filters")}</h3>
                {hasActiveFilters && (
                  <button onClick={handleResetFilters} className="text-xs text-primary font-semibold hover:underline">
                    {t("Reset")} </button>
                )}
              </div>

              {/* Category Filter */}
              <div>
                <h4 className="font-semibold text-xs text-stone-700 uppercase tracking-wider mb-2.5">
                  {t("Categories")}
                </h4>
                <div className="space-y-1 max-h-56 overflow-y-auto pr-1">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        setSelectedCategory(cat)
                        setPage(1)
                      }}
                      className={cn(
                        "block w-full rounded-md px-2.5 py-1.5 text-left text-xs transition-colors",
                        selectedCategory === cat
                          ? "bg-primary text-primary-foreground font-semibold"
                          : "text-stone-600 hover:bg-stone-50 hover:text-stone-900"
                      )}
                    >
                      {t(cat)}
                    </button>
                  ))}
                </div>
              </div>

              {/* Discovery & Distance Filter */}
              <div className="pt-4 border-t border-stone-100">
                <h4 className="font-semibold text-xs text-stone-700 uppercase tracking-wider mb-2.5">
                  {t("Discovery & Distance")} </h4>
                <div className="grid grid-cols-2 gap-1.5">
                  {[
                    { label: "All Karnataka", val: "ALL" as const },
                    { label: "≤ 50 km (Hub)", val: 50 },
                    { label: "≤ 25 km", val: 25 },
                    { label: "≤ 10 km", val: 10 },
                  ].map((dist) => (
                    <button
                      key={dist.label}
                      onClick={() => {
                        setMaxDistanceKm(dist.val)
                        setPage(1)
                      }}
                      className={cn(
                        "rounded-md py-1.5 text-xs font-semibold text-center border transition-colors",
                        maxDistanceKm === dist.val
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-white text-stone-600 border-stone-200 hover:bg-stone-50"
                      )}
                    >
                      {t(dist.label)}
                    </button>
                  ))}
                </div>
                <p className="text-[11px] text-stone-500 mt-1.5">
                  {t("Browse producers statewide or filter to local hyperlocal hubs.")} </p>
              </div>

              {/* Minimum Customer Rating */}
              <div className="pt-4 border-t border-stone-100">
                <h4 className="font-semibold text-xs text-stone-700 uppercase tracking-wider mb-2.5">
                  {t("Customer Rating")} </h4>
                <div className="space-y-1.5">
                  {[
                    { label: "All Ratings", val: 0 },
                    { label: "4★ & above", val: 4 },
                    { label: "3★ & above", val: 3 },
                  ].map((item) => (
                    <label key={item.val} className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                      <input
                        type="radio"
                        name="rating-desktop"
                        checked={minRating === item.val}
                        onChange={() => {
                          setMinRating(item.val)
                          setPage(1)
                        }}
                        className="text-primary focus:ring-primary"
                      />
                      <span>{t(item.label)}</span>
                    </label>
                  ))}
                </div>
              </div>

              {/* Price Range Filter */}
              <div className="pt-4 border-t border-stone-100">
                <h4 className="font-semibold text-xs text-stone-700 uppercase tracking-wider mb-2.5">
                  {t("Price Range (₹)")} </h4>
                <div className="flex items-center gap-2">
                  <Input
                    placeholder={t("Min")}
                    type="number"
                    value={minPrice}
                    onChange={(e) => setMinPrice(e.target.value)}
                    className="h-8 text-xs bg-white"
                  />
                  <span className="text-stone-400">-</span>
                  <Input
                    placeholder={t("Max")}
                    type="number"
                    value={maxPrice}
                    onChange={(e) => setMaxPrice(e.target.value)}
                    className="h-8 text-xs bg-white"
                  />
                </div>
              </div>

              {/* Origin Badges */}
              <div className="pt-4 border-t border-stone-100 space-y-2">
                <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isOrganicOnly}
                    onChange={(e) => {
                      setIsOrganicOnly(e.target.checked)
                      setPage(1)
                    }}
                    className="rounded-xs text-primary focus:ring-primary"
                  />
                  <span>{t("Organic Certified Only")}</span>
                </label>
                <label className="flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={isHandmadeOnly}
                    onChange={(e) => {
                      setIsHandmadeOnly(e.target.checked)
                      setPage(1)
                    }}
                    className="rounded-xs text-primary focus:ring-primary"
                  />
                  <span>{t("Handmade Crafts Only")}</span>
                </label>
              </div>
            </div>
          </aside>

          {/* Mobile Filter Drawer */}
          {showMobileFilters && (
            <div className="rounded-2xl border border-stone-200 bg-white p-5 space-y-5 lg:hidden">
              <div className="flex items-center justify-between">
                <h3 className="font-bold text-stone-900 text-sm">{t("Filter Products")}</h3>
                <button
                  onClick={() => setShowMobileFilters(false)}
                  className="text-xs text-stone-500 font-semibold"
                >
                  {t("Done")} </button>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-stone-700 mb-2">{t("Category")}</h4>
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => {
                        setSelectedCategory(cat)
                        setPage(1)
                      }}
                      className={cn(
                        "px-2.5 py-1 rounded-full text-xs transition-colors",
                        selectedCategory === cat
                          ? "bg-primary text-primary-foreground"
                          : "bg-stone-100 text-stone-700"
                      )}
                    >
                      {t(cat)}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <h4 className="text-xs font-semibold text-stone-700 mb-2">{t("Distance")}</h4>
                <div className="grid grid-cols-2 gap-2">
                  {[
                    { label: "All Karnataka", val: "ALL" as const },
                    { label: "≤ 50 km (Hub)", val: 50 },
                    { label: "≤ 25 km", val: 25 },
                    { label: "≤ 10 km", val: 10 },
                  ].map((dist) => (
                    <button
                      key={dist.label}
                      onClick={() => {
                        setMaxDistanceKm(dist.val)
                        setPage(1)
                      }}
                      className={cn(
                        "py-1.5 rounded-md text-xs font-semibold border text-center transition-colors",
                        maxDistanceKm === dist.val
                          ? "bg-primary text-primary-foreground border-primary"
                          : "bg-stone-50 border-stone-200 text-stone-700"
                      )}
                    >
                      {t(dist.label)}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex justify-between gap-3 pt-2">
                <Button variant="outline" size="sm" onClick={handleResetFilters} className="flex-1 text-xs">
                  {t("Clear All")} </Button>
                <Button size="sm" onClick={() => setShowMobileFilters(false)} className="flex-1 text-xs">
                  {t("Apply Filters")} </Button>
              </div>
            </div>
          )}

          {/* Product Results Grid */}
          <div className="flex-1">
            <div className="mb-4 flex items-center justify-between text-xs text-stone-600">
              <p>
                {t("Showing")} <strong>{products.length}</strong> {t("of")} <strong>{pagination.total}</strong> {t("products")} </p>
              {pagination.totalPages > 1 && (
                <p>
                  {t("Page")} {pagination.page} {t("of")} {pagination.totalPages}
                </p>
              )}
            </div>

            {isLoading ? (
              <div className="flex flex-col items-center justify-center py-24 text-center">
                <Loader2 className="h-10 w-10 animate-spin text-primary mb-3" />
                <p className="text-sm text-stone-600 font-medium">{t("Finding fresh produce and local crafts near you...")}</p>
              </div>
            ) : fetchError ? (
              <div className="py-16 text-center rounded-2xl border border-destructive/20 bg-destructive/5 p-8">
                <p className="text-sm text-destructive font-semibold">{fetchError}</p>
                <Button variant="outline" size="sm" className="mt-4" onClick={() => loadProducts()}>
                  {t("Try Again")} </Button>
              </div>
            ) : products.length === 0 ? (
              <div className="py-20 text-center rounded-2xl border border-dashed border-stone-300 bg-white p-8">
                <div className="mx-auto mb-3 h-12 w-12 rounded-full bg-stone-100 flex items-center justify-center text-stone-400">
                  <Search className="h-6 w-6" />
                </div>
                <h3 className="font-bold text-stone-900 text-base">{t("No products found")}</h3>
                <p className="text-xs text-stone-500 mt-1 max-w-sm mx-auto">
                  {t("No produce or crafts match your current filters. Try expanding your distance or clearing filters.")} </p>
                <Button variant="outline" size="sm" className="mt-5 text-xs" onClick={handleResetFilters}>
                  {t("Clear Filters")} </Button>
              </div>
            ) : (
              <div>
                <div className="grid gap-6 sm:grid-cols-2 xl:grid-cols-3">
                  {products.map((p) => (
                    <ProductCard
                      key={p.id}
                      product={{
                        id: String(p.id),
                        name: p.name,
                        description: p.description,
                        price: p.price,
                        unit: p.unit,
                        image: p.imageUrl || "",
                        category: p.category,
                        stock: p.stock,
                        farmer: {
                          id: p.farmer.id,
                          name: p.farmer.name,
                          farmName: p.farmer.farmName,
                          profileImage: p.farmer.profileImage,
                          availability: p.farmer.availability,
                        },
                        distanceKm: p.distanceKm,
                      }}
                    />
                  ))}
                </div>

                {/* ─── Pagination Controls ─────────────────────────────────────── */}
                {pagination.totalPages > 1 && (
                  <div className="mt-10 flex flex-wrap items-center justify-center gap-2 border-t border-stone-200 pt-6">
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((prev) => Math.max(1, prev - 1))}
                      disabled={pagination.page <= 1}
                      className="text-xs gap-1"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" /> {t("Previous")} </Button>

                    <div className="flex flex-wrap items-center justify-center gap-1">
                      {Array.from({ length: pagination.totalPages }, (_, i) => i + 1).map((pageNum) => (
                        <button
                          key={pageNum}
                          onClick={() => setPage(pageNum)}
                          className={cn(
                            "h-8 w-8 rounded-md text-xs font-semibold transition-colors",
                            pagination.page === pageNum
                              ? "bg-primary text-primary-foreground shadow-2xs"
                              : "bg-white border border-stone-200 text-stone-700 hover:bg-stone-50"
                          )}
                        >
                          {pageNum}
                        </button>
                      ))}
                    </div>

                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => setPage((prev) => Math.min(pagination.totalPages, prev + 1))}
                      disabled={pagination.page >= pagination.totalPages}
                      className="text-xs gap-1"
                    >
                      {t("Next")} <ChevronRight className="h-3.5 w-3.5" />
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  )
}
