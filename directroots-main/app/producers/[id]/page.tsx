"use client"

import { useState, useEffect, useMemo, use } from "react"
import Link from "next/link"
import Image from "next/image"
import {
  MapPin, Star, CheckCircle, MailCheck, Truck, Share2,
  ArrowLeft, Search, Loader2, Sparkles, Store, Package,
  Clock, AlertTriangle
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Badge } from "@/components/ui/badge"
import { ProductCard } from "@/components/product-card"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/LanguageContext"
import { resolveProducerAvatar } from "@/lib/product-image-resolver"

interface ProducerProduct {
  id: number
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
  createdAt: string
  averageRating: number
  reviewCount: number
}

interface ProducerReview {
  id: number
  rating: number
  comment: string | null
  createdAt: string
  productName: string
  reviewerName: string
}

interface ProducerData {
  id: number
  name: string
  farmName: string
  bio: string | null
  profileImage: string | null
  role: "FARMER" | "ARTISAN"
  availability?: "AVAILABLE" | "TEMPORARILY_AWAY" | "NOT_ACCEPTING_ORDERS"
  location: string
  distanceKm: number | null
  createdAt: string
  stats: {
    averageRating: number
    totalReviews: number
    completedDeliveries: number
  }
  trustBadges: {
    locationConfirmed: boolean
    emailConfirmed: boolean
  }
  products: ProducerProduct[]
  reviews: ProducerReview[]
}

export default function ProducerStorefrontPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { t, locale } = useLanguage()
  const unwrappedParams = use(params)
  const producerId = unwrappedParams.id

  const [producer, setProducer] = useState<ProducerData | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [fetchError, setFetchError] = useState<string | null>(null)
  const [avatarError, setAvatarError] = useState(false)

  const [searchQuery, setSearchQuery] = useState("")
  const [selectedCategory, setSelectedCategory] = useState("All")
  const [activeTab, setActiveTab] = useState<"products" | "reviews">("products")

  useEffect(() => {
    async function loadStorefront() {
      setIsLoading(true)
      setFetchError(null)

      try {
        let url = `/api/producers/${producerId}`
        // Attempt browser geolocation refinement for distance display
        if ("geolocation" in navigator) {
          try {
            const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
              navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 2000 })
            })
            url += `?lat=${pos.coords.latitude}&lng=${pos.coords.longitude}`
          } catch {
            // Silently proceed with fallback
          }
        }

        const res = await fetch(url)
        if (res.status === 404) {
          setFetchError("Producer not found or profile is private.")
          return
        }
        if (!res.ok) {
          throw new Error("Failed to load producer profile.")
        }

        const data: ProducerData = await res.json()
        setProducer(data)
      } catch (err: unknown) {
        console.error(err)
        setFetchError("Unable to load producer storefront. Please try again later.")
      } finally {
        setIsLoading(false)
      }
    }

    loadStorefront()
  }, [producerId])

  // Extract unique product categories for this producer
  const categories = useMemo(() => {
    if (!producer) return ["All"]
    const set = new Set<string>()
    producer.products.forEach((p) => {
      if (p.category) set.add(p.category)
    })
    return ["All", ...Array.from(set)]
  }, [producer])

  // Filtered products within this storefront
  const filteredProducts = useMemo(() => {
    if (!producer) return []
    return producer.products.filter((p) => {
      const matchesSearch =
        p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        (p.description && p.description.toLowerCase().includes(searchQuery.toLowerCase()))
      const matchesCategory =
        selectedCategory === "All" || p.category.toLowerCase() === selectedCategory.toLowerCase()
      return matchesSearch && matchesCategory
    })
  }, [producer, searchQuery, selectedCategory])

  const handleShare = () => {
    if (typeof window !== "undefined") {
      navigator.clipboard.writeText(window.location.href)
      toast.success(t("Storefront link copied to clipboard!"))
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[70vh] flex-col items-center justify-center p-4">
        <Loader2 className="h-10 w-10 animate-spin text-primary mb-3" />
        <p className="text-sm text-muted-foreground font-medium">{t("Loading producer storefront...")}</p>
      </div>
    )
  }

  if (fetchError || !producer) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-stone-200 bg-stone-50 p-8 shadow-sm">
          <Store className="mx-auto h-12 w-12 text-stone-400 mb-3" />
          <h2 className="text-xl font-bold text-stone-900">{t("Producer Unavailable")}</h2>
          <p className="mt-2 text-sm text-stone-600">{fetchError || "Producer could not be located."}</p>
          <Button asChild className="mt-6" variant="outline">
            <Link href="/marketplace">
              <ArrowLeft className="mr-2 h-4 w-4" /> {t("Back to Marketplace")} </Link>
          </Button>
        </div>
      </div>
    )
  }

  const isArtisan = producer.role === "ARTISAN"
  const memberSince = new Date(producer.createdAt).toLocaleDateString(locale, {
    month: "short",
    year: "numeric",
  })

  return (
    <div className="min-h-screen bg-[#FDFBF7]">
      {/* ─── Breadcrumb Navigation ────────────────────────────────────────── */}
      <div className="border-b border-[#EFEBE4] bg-white py-3">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <Link
            href="/marketplace"
            className="inline-flex items-center text-xs font-medium text-stone-600 hover:text-stone-900 transition-colors"
          >
            <ArrowLeft className="mr-1.5 h-3.5 w-3.5" /> {t("Back to Marketplace")} </Link>
        </div>
      </div>

      {/* ─── Producer Hero Card ───────────────────────────────────────────── */}
      <div className="border-b border-[#6B8E23]/30 bg-gradient-to-b from-[#FAF6EE] to-[#F5EFE1] py-8 sm:py-12">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            {/* Avatar & Details */}
            <div className="flex flex-col sm:flex-row gap-5 items-start">
              <div className="relative h-24 w-24 sm:h-28 sm:w-28 shrink-0 overflow-hidden rounded-2xl border-2 border-[#6B8E23] bg-white shadow-md">
                {!avatarError ? (
                  <Image
                    src={resolveProducerAvatar(producer)}
                    alt={producer.farmName}
                    fill
                    unoptimized
                    onError={() => setAvatarError(true)}
                    sizes="112px"
                    className="object-cover"
                  />
                ) : (
                  <div className="flex h-full w-full items-center justify-center bg-stone-100 text-3xl font-bold text-stone-400">
                    {producer.farmName.charAt(0)}
                  </div>
                )}
              </div>

              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h1 className="text-2xl sm:text-3xl font-extrabold text-stone-900">
                    {producer.farmName}
                  </h1>
                  <Badge variant="outline" className="border-[#6B8E23] text-[#2F5233] bg-[#F1F6EC] text-xs font-semibold">
                    {isArtisan ? t("Craft Artisan") : t("Direct Farmer")}
                  </Badge>
                </div>

                <p className="text-sm font-medium text-stone-600 mt-1">
                  {t("Proprietor:")} {producer.name} {t("• Registered")} {memberSince}
                </p>

                <div className="mt-2.5 flex flex-wrap items-center gap-y-2 gap-x-4 text-xs text-stone-600">
                  <div className="flex items-center gap-1 font-medium text-stone-700">
                    <MapPin className="h-3.5 w-3.5 text-stone-500 shrink-0" />
                    <span>{producer.location}</span>
                  </div>

                  {producer.distanceKm !== null && (
                    <span className="font-semibold text-emerald-800 bg-emerald-50 px-2 py-0.5 rounded-md border border-emerald-200">
                      {producer.distanceKm} {t("km from your location")} </span>
                  )}
                </div>

                {/* Factual Trust & Availability Indicators */}
                <div className="mt-4 flex flex-wrap gap-2">
                  {producer.availability === "NOT_ACCEPTING_ORDERS" ? (
                    <Badge variant="secondary" className="gap-1 bg-rose-50 text-rose-800 border border-rose-300 text-xs font-semibold">
                      <AlertTriangle className="h-3.5 w-3.5 text-rose-600" /> {t("Orders Paused")} </Badge>
                  ) : producer.availability === "TEMPORARILY_AWAY" ? (
                    <Badge variant="secondary" className="gap-1 bg-amber-50 text-amber-800 border border-amber-300 text-xs font-semibold">
                      <Clock className="h-3.5 w-3.5 text-amber-600" /> {t("Temporarily Away")} </Badge>
                  ) : (
                    <Badge variant="secondary" className="gap-1 bg-emerald-50 text-emerald-800 border border-emerald-300 text-xs font-semibold">
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-600" /> {t("Available (Accepting Orders)")} </Badge>
                  )}
                  {producer.trustBadges.locationConfirmed && (
                    <Badge variant="secondary" className="gap-1 bg-stone-100 text-stone-800 border border-stone-200 text-xs">
                      <CheckCircle className="h-3.5 w-3.5 text-emerald-600" /> {t("Location Confirmed")} </Badge>
                  )}
                  {producer.trustBadges.emailConfirmed && (
                    <Badge variant="secondary" className="gap-1 bg-stone-100 text-stone-800 border border-stone-200 text-xs">
                      <MailCheck className="h-3.5 w-3.5 text-blue-600" /> {t("Email Confirmed")} </Badge>
                  )}
                  {producer.stats.completedDeliveries > 0 && (
                    <Badge variant="secondary" className="gap-1 bg-stone-100 text-stone-800 border border-stone-200 text-xs">
                      <Truck className="h-3.5 w-3.5 text-amber-600" /> {producer.stats.completedDeliveries} {t("Orders Completed")} </Badge>
                  )}
                </div>
              </div>
            </div>

            {/* Overall Rating & Share Action */}
            <div className="flex flex-row md:flex-col items-center md:items-end justify-between gap-3 pt-2 md:pt-0 border-t md:border-t-0 border-stone-200">
              <div className="flex items-center gap-2 bg-white px-3.5 py-2 rounded-xl shadow-xs border border-stone-200">
                <Star className="h-5 w-5 fill-amber-400 text-amber-400" />
                <div>
                  <span className="text-base font-bold text-stone-900">
                    {producer.stats.averageRating > 0 ? producer.stats.averageRating.toFixed(2) : t("New")}
                  </span>
                  <span className="text-xs text-stone-500 ml-1">
                    ({producer.stats.totalReviews} {producer.stats.totalReviews === 1 ? t("review") : t("reviews")})
                  </span>
                </div>
              </div>

              <Button
                variant="outline"
                size="sm"
                onClick={handleShare}
                className="gap-1.5 text-xs border-stone-300 hover:bg-white"
              >
                <Share2 className="h-3.5 w-3.5" /> {t("Share Storefront")} </Button>
            </div>
          </div>

          {/* Producer Story / Bio */}
          {producer.bio && (
            <div className="mt-6 max-w-4xl rounded-xl bg-white/70 p-4 border border-stone-200 text-sm text-stone-700 leading-relaxed shadow-xs">
              <h3 className="font-semibold text-stone-900 mb-1 flex items-center gap-1.5 text-xs uppercase tracking-wider text-emerald-900">
                <Sparkles className="h-3.5 w-3.5 text-amber-600" /> {t("Producer Story & Practices")} </h3>
              <p className="whitespace-pre-line">{producer.bio}</p>
            </div>
          )}
        </div>
      </div>

      {/* ─── Navigation Tabs & Content ────────────────────────────────────── */}
      <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <div className="mb-6 flex border-b border-stone-200">
          <button
            onClick={() => setActiveTab("products")}
            className={cn(
              "pb-3 px-4 text-sm font-semibold transition-colors border-b-2",
              activeTab === "products"
                ? "border-primary text-primary"
                : "border-transparent text-stone-500 hover:text-stone-800"
            )}
          >
            {t("Catalog (")}{producer.products.length})
          </button>
          <button
            onClick={() => setActiveTab("reviews")}
            className={cn(
              "pb-3 px-4 text-sm font-semibold transition-colors border-b-2",
              activeTab === "reviews"
                ? "border-primary text-primary"
                : "border-transparent text-stone-500 hover:text-stone-800"
            )}
          >
            {t("Buyer Reviews (")}{producer.reviews.length})
          </button>
        </div>

        {/* ─── TAB 1: Producer Catalog ──────────────────────────────────────── */}
        {activeTab === "products" && (
          <div>
            {/* Availability Alert Banner */}
            {producer.availability === "TEMPORARILY_AWAY" && (
              <div className="mb-6 rounded-xl border border-amber-300 bg-amber-50/90 p-4 text-xs sm:text-sm text-amber-900 flex items-start gap-3 shadow-xs">
                <Clock className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-amber-950">{t("Producer is Temporarily Away")}</p>
                  <p className="text-amber-800 mt-0.5">{t("This producer is temporarily away from the farm. Orders are accepted, though fulfillment and delivery may be delayed with no guaranteed dispatch time.")}</p>
                </div>
              </div>
            )}
            {producer.availability === "NOT_ACCEPTING_ORDERS" && (
              <div className="mb-6 rounded-xl border border-rose-300 bg-rose-50/90 p-4 text-xs sm:text-sm text-rose-900 flex items-start gap-3 shadow-xs">
                <AlertTriangle className="h-5 w-5 text-rose-600 shrink-0 mt-0.5" />
                <div>
                  <p className="font-bold text-rose-950">{t("New Orders Currently Paused")}</p>
                  <p className="text-rose-800 mt-0.5">{t("This producer is currently not accepting new orders. Items remain visible for browsing, pricing, and origin discovery.")}</p>
                </div>
              </div>
            )}

            {/* Storefront Search & Category Filter */}
            <div className="mb-8 flex flex-col sm:flex-row gap-3 sm:items-center sm:justify-between">
              <div className="relative sm:max-w-xs w-full">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-stone-400" />
                <Input
                  placeholder={t("Search this storefront...")}
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="pl-9 bg-white"
                />
              </div>

              {categories.length > 2 && (
                <div className="flex flex-wrap gap-1.5">
                  {categories.map((cat) => (
                    <button
                      key={cat}
                      onClick={() => setSelectedCategory(cat)}
                      className={cn(
                        "px-3 py-1 text-xs font-medium rounded-full transition-colors",
                        selectedCategory === cat
                          ? "bg-primary text-primary-foreground shadow-xs"
                          : "bg-white text-stone-600 border border-stone-200 hover:bg-stone-50"
                      )}
                    >
                      {t(cat)}
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Products Grid */}
            {filteredProducts.length === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-dashed border-stone-300 bg-white p-8">
                <Package className="mx-auto h-10 w-10 text-stone-400 mb-2" />
                <h3 className="font-semibold text-stone-900">{t("No products match your criteria")}</h3>
                <p className="text-sm text-stone-500 mt-1">
                  {t("Try clearing your search or category filter.")} </p>
                <Button
                  variant="outline"
                  size="sm"
                  className="mt-4"
                  onClick={() => {
                    setSearchQuery("")
                    setSelectedCategory("All")
                  }}
                >
                  {t("Clear Filters")} </Button>
              </div>
            ) : (
              <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                {filteredProducts.map((p) => (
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
                        id: producer.id,
                        name: producer.name,
                        farmName: producer.farmName,
                        profileImage: producer.profileImage,
                        availability: producer.availability,
                      },
                      distanceKm: producer.distanceKm,
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        )}

        {/* ─── TAB 2: Verified Customer Reviews ─────────────────────────────── */}
        {activeTab === "reviews" && (
          <div className="max-w-4xl space-y-4">
            {producer.reviews.length === 0 ? (
              <div className="py-16 text-center rounded-2xl border border-dashed border-stone-300 bg-white p-8">
                <Star className="mx-auto h-10 w-10 text-stone-300 mb-2" />
                <h3 className="font-semibold text-stone-900">{t("No customer reviews yet")}</h3>
                <p className="text-sm text-stone-500 mt-1">
                  {t("Reviews from verified delivered orders will appear here.")} </p>
              </div>
            ) : (
              producer.reviews.map((rev) => (
                <div key={rev.id} className="rounded-xl border border-stone-200 bg-white p-5 shadow-xs">
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2">
                      <div className="flex">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={cn(
                              "h-4 w-4",
                              star <= rev.rating
                                ? "fill-amber-400 text-amber-400"
                                : "fill-stone-200 text-stone-200"
                            )}
                          />
                        ))}
                      </div>
                      <span className="text-xs font-semibold text-stone-700">{rev.reviewerName}</span>
                      <Badge variant="secondary" className="text-[10px] bg-emerald-50 text-emerald-800 border-emerald-200">
                         {t("Verified Purchase")} </Badge>
                    </div>
                    <span className="text-xs text-stone-400">
                      {new Date(rev.createdAt).toLocaleDateString(locale, {
                        day: "numeric",
                        month: "short",
                        year: "numeric",
                      })}
                    </span>
                  </div>

                  <p className="text-xs font-medium text-stone-500 mt-1">
                     {t("Purchased:")} <span className="text-stone-700">{rev.productName}</span>
                  </p>

                  {rev.comment && (
                    <p className="text-sm text-stone-700 mt-2.5 leading-relaxed bg-stone-50/70 p-3 rounded-lg border border-stone-100">
                      {rev.comment}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  )
}
