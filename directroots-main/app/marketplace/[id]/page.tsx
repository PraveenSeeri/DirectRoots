"use client"

import { use, useEffect, useState, useCallback } from "react"
import Image from "next/image"
import Link from "next/link"
import { useSession } from "next-auth/react"
import {
  ArrowLeft,
  MapPin,
  ShoppingBag,
  Leaf,
  Loader2,
  Calendar,
  Heart,
  Star,
  CheckCircle2,
  Flag,
  AlertCircle,
  MessageSquare,
  Store,
  Clock,
  AlertTriangle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { resolveProductImage, getCategoryFallbackImage, resolveProducerAvatar } from "@/lib/product-image-resolver"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useCart } from "@/lib/cart-context"
import { useLanguage } from "@/lib/LanguageContext"
import { savePendingShoppingAction, redirectToLoginForShopping } from "@/lib/auth-intent"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

type ProductDetail = {
  id: number
  name: string
  price: number
  unit: string
  imageUrl: string | null
  category: string
  stock: number
  description: string | null
  isOrganic: boolean
  isHandmade: boolean
  craftType: string | null
  harvestDate: string | null
  farmer: {
    id: number
    name: string
    farmName: string | null
    bio: string | null
    profileImage: string | null
    location: string
    availability?: "AVAILABLE" | "TEMPORARILY_AWAY" | "NOT_ACCEPTING_ORDERS" | null
  }
}

type ReviewItem = {
  id: number
  rating: number
  comment: string | null
  createdAt: string
  reviewerName: string
  isOwner: boolean
}

type ReviewsData = {
  averageRating: number
  totalReviews: number
  distribution: Record<number, number>
  canReview: boolean
  userReview: {
    id: number
    rating: number
    comment: string | null
    createdAt: string
  } | null
  reviews: ReviewItem[]
}

export default function ProductDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { t } = useLanguage()
  const { data: session } = useSession()
  const unwrappedParams = use(params)
  const productId = parseInt(unwrappedParams.id)

  const [product, setProduct] = useState<ProductDetail | null>(null)
  const [relatedProducts, setRelatedProducts] = useState<Array<{ id: number; name: string; price: number; unit: string; category: string; farmer?: { name?: string; farmName?: string | null } }>>([])
  const [isLoading, setIsLoading] = useState(true)
  const [imgError, setImgError] = useState(false)
  const [avatarError, setAvatarError] = useState(false)
  const { addToCart, buyNow } = useCart()

  // Wishlist state
  const [isWishlisted, setIsWishlisted] = useState(false)
  const [isTogglingWishlist, setIsTogglingWishlist] = useState(false)

  // Reviews state
  const [reviewsData, setReviewsData] = useState<ReviewsData | null>(null)
  const [isLoadingReviews, setIsLoadingReviews] = useState(true)
  const [selectedRating, setSelectedRating] = useState(5)
  const [hoverRating, setHoverRating] = useState(0)
  const [commentText, setCommentText] = useState("")
  const [isSubmittingReview, setIsSubmittingReview] = useState(false)

  // Report dialog state
  const [reportingReviewId, setReportingReviewId] = useState<number | null>(null)
  const [reportReason, setReportReason] = useState("")
  const [isSubmittingReport, setIsSubmittingReport] = useState(false)

  // 1. Fetch Product Details
  useEffect(() => {
    fetch(`/api/products/${unwrappedParams.id}`)
      .then((res) => {
        if (!res.ok) throw new Error("Not found")
        return res.json()
      })
      .then((data) => {
        setProduct(data)
        if (data?.category) {
          fetch(`/api/products?category=${encodeURIComponent(data.category)}&limit=5`)
            .then((r) => (r.ok ? r.json() : null))
            .then((rel) => {
              const list = Array.isArray(rel) ? rel : Array.isArray(rel?.products) ? rel.products : []
              setRelatedProducts(list.filter((item: { id: number }) => item.id !== Number(data.id)).slice(0, 4))
            })
            .catch(() => {})
        }
      })
      .catch((err) => console.error(err))
      .finally(() => setIsLoading(false))
  }, [unwrappedParams.id])

  // Record recently viewed activity for authenticated customers
  useEffect(() => {
    if (session?.user?.role === "CUSTOMER" && !isNaN(productId) && productId > 0) {
      fetch("/api/customer/activity", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId }),
      }).catch(() => {})
    }
  }, [session?.user?.role, productId])

  // 2. Fetch Wishlist Status
  useEffect(() => {
    if (!session?.user?.id || isNaN(productId)) return
    fetch("/api/wishlist")
      .then((res) => (res.ok ? res.json() : []))
      .then((items) => {
        if (Array.isArray(items)) {
          const found = items.some((item) => item.productId === productId)
          setIsWishlisted(found)
        }
      })
      .catch((err) => console.error("[Wishlist check]", err))
  }, [session, productId])

  // 3. Fetch Reviews
  const fetchReviews = useCallback(() => {
    if (isNaN(productId)) return
    fetch(`/api/products/${productId}/reviews`)
      .then((res) => (res.ok ? res.json() : null))
      .then((data: ReviewsData | null) => {
        if (data) {
          setReviewsData(data)
          if (data.userReview) {
            setSelectedRating(data.userReview.rating)
            setCommentText(data.userReview.comment || "")
          }
        }
      })
      .catch((err) => console.error("[Fetch reviews]", err))
      .finally(() => setIsLoadingReviews(false))
  }, [productId])

  useEffect(() => {
    fetchReviews()
  }, [fetchReviews])

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (!product) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4">
        <h2 className="text-2xl font-bold">{t("Product not found")}</h2>
        <Link href="/marketplace">
          <Button variant="outline">{t("Back to Marketplace")}</Button>
        </Link>
      </div>
    )
  }

  const handleAddToCart = () => {
    addToCart({
      ...product,
      id: String(product.id),
      image: product.imageUrl,
    })
  }

  const handleBuyNow = () => {
    buyNow({
      ...product,
      id: String(product.id),
      image: product.imageUrl,
    })
  }

  const handleToggleWishlist = async () => {
    if (!session) {
      const returnTo = typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : `/marketplace/${product.id}`
      savePendingShoppingAction({ type: "WISHLIST", productId: product.id, quantity: 1, returnTo })
      toast.info(t("Please sign in or create an account to continue shopping."))
      redirectToLoginForShopping(returnTo)
      return
    }
    if (isTogglingWishlist) return

    const previousState = isWishlisted
    setIsWishlisted(!previousState)
    setIsTogglingWishlist(true)

    try {
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: product.id,
          action: previousState ? "REMOVE" : "ADD",
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to update wishlist.")
      setIsWishlisted(data.inWishlist)
      toast.success(data.message || (data.inWishlist ? "Saved to wishlist." : "Removed from wishlist."))
    } catch (err: unknown) {
      setIsWishlisted(previousState)
      const msg = err instanceof Error ? err.message : "Could not update wishlist."
      toast.error(msg)
    } finally {
      setIsTogglingWishlist(false)
    }
  }

  const handleSubmitReview = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!session) {
      toast.error(t("Please sign in to submit a review."))
      return
    }

    if (commentText.length > 1000) {
      toast.error(t("Review comment cannot exceed 1,000 characters."))
      return
    }

    setIsSubmittingReview(true)
    try {
      const res = await fetch(`/api/products/${product.id}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          rating: selectedRating,
          comment: commentText.trim() || null,
        }),
      })

      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit review.")
      }

      toast.success(reviewsData?.userReview ? "Review updated successfully!" : "Review submitted successfully!")
      fetchReviews()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to submit review."
      toast.error(msg)
    } finally {
      setIsSubmittingReview(false)
    }
  }

  const handleOpenReportDialog = (reviewId: number) => {
    if (!session) {
      toast.error(t("Please sign in to report a review."))
      return
    }
    setReportingReviewId(reviewId)
    setReportReason("")
  }

  const handleSubmitReport = async () => {
    if (!reportingReviewId) return
    const cleanReason = reportReason.trim()
    if (cleanReason.length < 5) {
      toast.error(t("Please provide at least 5 characters explaining why you are reporting this review."))
      return
    }
    if (cleanReason.length > 500) {
      toast.error(t("Report reason cannot exceed 500 characters."))
      return
    }

    setIsSubmittingReport(true)
    try {
      const res = await fetch(`/api/products/${product.id}/reviews/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          reviewId: reportingReviewId,
          reason: cleanReason,
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        throw new Error(data.error || "Failed to submit report.")
      }
      toast.success(data.message || "Thank you. Your report has been submitted for review.")
      setReportingReviewId(null)
      setReportReason("")
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to submit report."
      toast.error(msg)
    } finally {
      setIsSubmittingReport(false)
    }
  }

  const farmerName = product.farmer?.farmName || product.farmer?.name || "Unknown Producer"

  return (
    <div className="min-h-screen pb-16">
      {/* Header Banner */}
      <div className="border-b border-[#6B8E23] bg-secondary/30 py-8">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <Link
            href="/marketplace"
            className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("Back to Marketplace")}
          </Link>
          <div className="flex items-center gap-2 text-sm text-muted-foreground mb-2">
            <span className="rounded-full bg-[#6B8E23] px-2 py-1 text-xs font-medium text-[#E5D7C4]">
              {product.category}
            </span>
          </div>
          <h1 className="text-3xl font-bold tracking-tight md:text-4xl">{product.name}</h1>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-2">
          {/* Image Section */}
          <div className="relative aspect-square overflow-hidden rounded-xl border border-[#6B8E23] bg-muted/30">
            <Image
              src={imgError ? getCategoryFallbackImage(product.category) : resolveProductImage(product)}
              alt={product.name}
              fill
              unoptimized
              onError={() => setImgError(true)}
              sizes="(max-width: 1024px) 100vw, 50vw"
              className={cn("object-cover", product.stock < 1 && "grayscale-[40%] opacity-85")}
              priority
            />
            {product.stock < 1 && (
              <div className="absolute inset-0 bg-stone-900/35 backdrop-blur-[1px] flex items-center justify-center z-10 pointer-events-none">
                <span className="rounded-full bg-stone-900/90 border border-stone-600 px-4 py-1.5 text-sm font-bold uppercase tracking-wider text-amber-200 shadow-lg">
                  {t("Out of Stock")} </span>
              </div>
            )}
          </div>

          {/* Details Section */}
          <div className="flex flex-col gap-6">
            <div>
              <p className="text-3xl font-bold text-primary">
                ₹{product.price}
                <span className="text-lg font-normal text-muted-foreground">
                  /{product.unit}
                </span>
              </p>
              {product.stock > 0 ? (
                <p className="mt-2 text-sm font-medium text-[#6B8E23]">
                  {t("In Stock")} ({product.stock} {product.unit} {t("available")})
                </p>
              ) : (
                <p className="mt-2 text-sm font-medium text-destructive">
                  {t("Out of Stock")}
                </p>
              )}

              {/* Farmer Availability Status Notice */}
              {product.farmer?.availability === "TEMPORARILY_AWAY" && (
                <div className="mt-3 rounded-lg border border-amber-200 bg-amber-50/90 p-3 text-xs text-amber-900 flex items-start gap-2">
                  <Clock className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">{t("Producer is Temporarily Away")}</p>
                    <p className="text-amber-800 mt-0.5">{t("Orders are accepted, though fulfillment and delivery may be delayed while the producer is away (no guaranteed dispatch time).")}</p>
                  </div>
                </div>
              )}
              {product.farmer?.availability === "NOT_ACCEPTING_ORDERS" && (
                <div className="mt-3 rounded-lg border border-rose-200 bg-rose-50/90 p-3 text-xs text-rose-900 flex items-start gap-2">
                  <AlertTriangle className="h-4 w-4 text-rose-600 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-semibold">{t("Producer Not Accepting Orders")}</p>
                    <p className="text-rose-800 mt-0.5">{t("This producer is currently pausing new orders. Items remain visible for origin and price discovery.")}</p>
                  </div>
                </div>
              )}
            </div>

            {/* Action Buttons: Add to Cart + Wishlist Heart */}
            <div className="flex flex-wrap items-center gap-3">
              <Button
                size="lg"
                className="gap-2 flex-1 sm:flex-initial"
                disabled={product.stock < 1 || product.farmer?.availability === "NOT_ACCEPTING_ORDERS"}
                onClick={handleAddToCart}
              >
                <ShoppingBag className="h-5 w-5" />
                {product.farmer?.availability === "NOT_ACCEPTING_ORDERS"
                  ? t("Orders Paused")
                  : product.stock < 1
                  ? t("Out of Stock")
                  : t("Add to Cart")}
              </Button>

              <Button
                size="lg"
                variant="secondary"
                className="gap-2 flex-1 sm:flex-initial bg-[#193f2f] text-white hover:bg-[#1e6a4b]"
                disabled={product.stock < 1 || product.farmer?.availability === "NOT_ACCEPTING_ORDERS"}
                onClick={handleBuyNow}
              >
                {t("Buy Now")}
              </Button>

              <Button
                size="lg"
                variant="outline"
                onClick={handleToggleWishlist}
                disabled={isTogglingWishlist}
                className={cn(
                  "gap-2 border-[#6B8E23] transition-colors",
                  isWishlisted && "text-red-500 border-red-300 bg-red-50 hover:bg-red-100 hover:text-red-600"
                )}
              >
                <Heart className={cn("h-5 w-5", isWishlisted && "fill-current")} />
                {isWishlisted ? t("Saved in Wishlist") : t("Save to Wishlist")}
              </Button>
            </div>

            {/* Product Details Card */}
            <div className="rounded-lg border border-[#6B8E23] bg-card p-6">
              <h3 className="mb-4 font-semibold text-lg">{t("Product Details")}</h3>
              <p className="whitespace-pre-line text-muted-foreground mb-6">
                {product.description || t("No description provided.")}
              </p>

              <div className="grid gap-4 sm:grid-cols-2">
                {product.isOrganic && (
                  <div className="flex items-center gap-2 text-sm font-medium text-[#6B8E23]">
                    <Leaf className="h-4 w-4" />
                    {t("Certified Organic")}
                  </div>
                )}
                {product.isHandmade && (
                  <div className="flex items-center gap-2 text-sm font-medium text-amber-600">
                    <span className="flex h-4 w-4 items-center justify-center rounded-full border border-current text-[10px]">✨</span>
                    {t("Handmade Craft")}
                  </div>
                )}
                {product.craftType && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <span className="font-medium text-foreground">{t("Craft Type:")}</span> {product.craftType}
                  </div>
                )}
                {product.harvestDate && (
                  <div className="flex items-center gap-2 text-sm text-muted-foreground">
                    <Calendar className="h-4 w-4" />
                    <span className="font-medium text-foreground">{t("Harvested:")}</span>{" "}
                    {new Date(product.harvestDate).toLocaleDateString()}
                  </div>
                )}
              </div>
            </div>

            {/* Producer Information Card */}
            <div className="rounded-lg border border-[#6B8E23] bg-card p-6">
              <h3 className="mb-4 font-semibold text-lg">{t("Producer Information")}</h3>
              <div className="flex items-start gap-4">
                <div className="relative h-12 w-12 overflow-hidden rounded-full border border-[#6B8E23]">
                  <Image
                    src={avatarError ? "/images/fallbacks/producer-farmer.svg" : resolveProducerAvatar(product.farmer)}
                    alt={farmerName}
                    fill
                    unoptimized
                    onError={() => setAvatarError(true)}
                    sizes="48px"
                    className="object-cover"
                  />
                </div>
                <div>
                  <p className="font-semibold text-foreground">{farmerName}</p>
                  <p className="text-sm text-muted-foreground">{product.farmer?.name}</p>
                  <div className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
                    <MapPin className="h-3 w-3" />
                    {product.farmer?.location || t("Location not specified")}
                  </div>
                </div>
              </div>
              {product.farmer?.bio && (
                <p className="mt-4 text-sm text-muted-foreground line-clamp-3">
                  {product.farmer.bio}
                </p>
              )}

              {product.farmer?.id && (
                <div className="mt-5 pt-4 border-t border-[#6B8E23]/20 flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs text-muted-foreground">{t("Browse all produce & crafts from this seller")}</span>
                  <div className="flex flex-wrap gap-2">
                    {session?.user?.role === "CUSTOMER" && (
                      <Button asChild variant="outline" size="sm" className="text-xs border-[#E5D7C4] text-[#354024]">
                        <Link href={`/customer/compare?productId=${product.id}`}>
                          {t("Compare Farmers")} </Link>
                      </Button>
                    )}
                    <Button asChild variant="outline" size="sm" className="text-xs border-[#6B8E23] text-primary hover:bg-[#6B8E23]/10">
                      <Link href={`/producers/${product.farmer.id}`}>
                        <Store className="h-3.5 w-3.5 mr-1.5" /> {t("Visit Storefront")} </Link>
                    </Button>
                  </div>
                </div>
              )}
            </div>

          </div>
        </div>

        {relatedProducts.length > 0 && (
          <section className="mt-12 border-t border-[#6B8E23]/20 pt-8">
            <h2 className="text-xl font-bold text-[#1c2a0e] mb-4">{t("Related in")} {product.category}</h2>
            <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
              {relatedProducts.map((rel) => (
                <Link
                  key={rel.id}
                  href={`/marketplace/${rel.id}`}
                  className="rounded-xl border border-[#E5D7C4] bg-white p-4 hover:border-[#6B8E23] transition-colors"
                >
                  <p className="font-semibold text-sm text-[#1D2816] truncate">{rel.name}</p>
                  <p className="text-xs text-muted-foreground mt-0.5 truncate">
                    {rel.farmer?.farmName || rel.farmer?.name || "DirectRoots Producer"}
                  </p>
                  <p className="mt-2 font-bold text-sm text-[#354024]">
                    ₹{rel.price} / {rel.unit}
                  </p>
                </Link>
              ))}
            </div>
          </section>
        )}

        {/* ─── Customer Reviews Section ──────────────────────────────────────── */}
        <section id="reviews" className="mt-16 border-t border-[#6B8E23]/30 pt-12">
          <div className="mb-8">
            <h2 className="text-2xl font-bold tracking-tight text-[#1c2a0e]">
              {t("Customer Reviews & Ratings")} </h2>
            <p className="text-sm text-muted-foreground mt-1">
              {t("Honest feedback from verified customers who received this product.")} </p>
          </div>

          <div className="grid gap-8 lg:grid-cols-12">
            {/* Left Column: Rating Overview & Breakdown (5 cols) */}
            <div className="lg:col-span-5 flex flex-col gap-6">
              <Card className="border-[#6B8E23]/40 bg-[#f9faf7]">
                <CardContent className="p-6">
                  <div className="flex items-center gap-4">
                    <div className="text-5xl font-black text-[#1c2a0e]">
                      {reviewsData?.averageRating ? reviewsData.averageRating.toFixed(1) : "0.0"}
                    </div>
                    <div>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={cn(
                              "h-5 w-5",
                              reviewsData && reviewsData.averageRating >= star
                                ? "fill-amber-400 text-amber-400"
                                : reviewsData && reviewsData.averageRating >= star - 0.5
                                ? "fill-amber-200 text-amber-400"
                                : "text-gray-300"
                            )}
                          />
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground mt-1">
                        {t("Based on")} {reviewsData?.totalReviews ?? 0} {reviewsData?.totalReviews === 1 ? t("verified customer rating") : t("verified customer ratings")}
                      </p>
                    </div>
                  </div>

                  {/* Rating Distribution Bars */}
                  <div className="mt-6 space-y-2">
                    {[5, 4, 3, 2, 1].map((starLevel) => {
                      const count = reviewsData?.distribution?.[starLevel] ?? 0
                      const total = reviewsData?.totalReviews ?? 0
                      const percentage = total > 0 ? Math.round((count / total) * 100) : 0

                      return (
                        <div key={starLevel} className="flex items-center gap-2 text-xs">
                          <span className="w-6 font-medium text-muted-foreground">{starLevel} ★</span>
                          <div className="h-2 flex-1 rounded-full bg-gray-200 overflow-hidden">
                            <div
                              className="h-full bg-[#6B8E23] transition-all"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                          <span className="w-8 text-right text-muted-foreground">{percentage}%</span>
                        </div>
                      )
                    })}
                  </div>
                </CardContent>
              </Card>

              {/* Verified Purchase Review Form or Eligibility Notice */}
              <Card className="border-[#6B8E23]/40">
                <CardContent className="p-6">
                  <h3 className="font-semibold text-base mb-2 text-[#1c2a0e]">
                    {reviewsData?.userReview ? t("Update Your Review") : t("Write a Customer Review")}
                  </h3>

                  {reviewsData?.canReview ? (
                    <form onSubmit={handleSubmitReview} className="space-y-4">
                      <div>
                        <label className="block text-xs font-medium text-muted-foreground mb-1">
                          {t("Overall Rating")} </label>
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((star) => {
                            const isFilled = (hoverRating || selectedRating) >= star
                            return (
                              <button
                                key={star}
                                type="button"
                                onClick={() => setSelectedRating(star)}
                                onMouseEnter={() => setHoverRating(star)}
                                onMouseLeave={() => setHoverRating(0)}
                                className="p-1 text-gray-300 transition-colors focus:outline-none"
                              >
                                <Star
                                  className={cn(
                                    "h-6 w-6 transition-transform hover:scale-110",
                                    isFilled ? "fill-amber-400 text-amber-400" : "text-gray-300"
                                  )}
                                />
                              </button>
                            )
                          })}
                          <span className="ml-2 text-sm font-semibold text-[#1c2a0e]">
                            {hoverRating || selectedRating} / 5
                          </span>
                        </div>
                      </div>

                      <div>
                        <div className="flex justify-between items-center mb-1">
                          <label className="text-xs font-medium text-muted-foreground">
                            {t("Comments (Optional)")} </label>
                          <span className={cn(
                            "text-xs",
                            commentText.length > 1000 ? "text-destructive font-semibold" : "text-muted-foreground"
                          )}>
                            {commentText.length} / 1000
                          </span>
                        </div>
                        <textarea
                          rows={4}
                          value={commentText}
                          onChange={(e) => setCommentText(e.target.value)}
                          placeholder={t("Share your honest experience regarding freshness, taste, and packaging...")}
                          className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
                        />
                      </div>

                      <Button
                        type="submit"
                        disabled={isSubmittingReview || commentText.length > 1000}
                        className="w-full gap-2 bg-[#6B8E23] hover:bg-[#5b7a1d] text-white"
                      >
                        {isSubmittingReview && <Loader2 className="h-4 w-4 animate-spin" />}
                        {reviewsData?.userReview ? t("Update Review") : t("Submit Verified Review")}
                      </Button>
                    </form>
                  ) : !session ? (
                    <div className="text-center py-4 space-y-3">
                      <p className="text-sm text-muted-foreground">
                        {t("Have you purchased and received this product? Sign in to share your review.")} </p>
                      <Link href="/login">
                        <Button variant="outline" className="gap-2 border-[#6B8E23] text-[#1c2a0e]">
                          {t("Sign In")} </Button>
                      </Link>
                    </div>
                  ) : session.user.role !== "CUSTOMER" ? (
                    <div className="flex items-start gap-2.5 rounded-lg bg-amber-50 p-3.5 text-xs text-amber-900 border border-amber-200">
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                      <div>
                        <p className="font-semibold">{t("Producer / Partner Account")}</p>
                        <p className="mt-0.5 text-amber-800">
                          {t("Reviews can only be submitted from customer accounts to preserve marketplace integrity.")} </p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-start gap-2.5 rounded-lg bg-[#f0f4ea] p-3.5 text-xs text-[#2c3d1b] border border-[#d6e2c9]">
                      <CheckCircle2 className="h-4 w-4 shrink-0 text-[#6B8E23] mt-0.5" />
                      <div>
                        <p className="font-semibold">{t("Verified Buyer Policy")}</p>
                        <p className="mt-0.5 text-muted-foreground">
                          {t("Only verified customers who have received a completed delivery can review this product.")} </p>
                      </div>
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            {/* Right Column: Customer Reviews Feed (7 cols) */}
            <div className="lg:col-span-7 space-y-4">
              {isLoadingReviews ? (
                <div className="flex min-h-[200px] items-center justify-center">
                  <Loader2 className="h-6 w-6 animate-spin text-[#6B8E23]" />
                </div>
              ) : reviewsData?.reviews && reviewsData.reviews.length > 0 ? (
                reviewsData.reviews.map((rev) => (
                  <Card key={rev.id} className="border border-border/80 hover:border-[#6B8E23]/50 transition-colors">
                    <CardContent className="p-5">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-sm text-[#1c2a0e]">
                              {rev.reviewerName}
                            </span>
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 border border-emerald-200">
                              <CheckCircle2 className="h-3 w-3" />
                               {t("Verified Purchase")} </span>
                          </div>
                          <div className="flex items-center gap-1 mt-1">
                            {[1, 2, 3, 4, 5].map((s) => (
                              <Star
                                key={s}
                                className={cn(
                                  "h-3.5 w-3.5",
                                  rev.rating >= s ? "fill-amber-400 text-amber-400" : "text-gray-200"
                                )}
                              />
                            ))}
                            <span className="text-xs text-muted-foreground ml-2">
                              {new Date(rev.createdAt).toLocaleDateString(undefined, {
                                year: "numeric",
                                month: "short",
                                day: "numeric",
                              })}
                            </span>
                          </div>
                        </div>

                        {/* Report Review Trigger Button (for non-owners who are signed in) */}
                        {session?.user?.id && !rev.isOwner && (
                          <Button
                            variant="ghost"
                            size="sm"
                            onClick={() => handleOpenReportDialog(rev.id)}
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive hover:bg-destructive/10"
                            title={t("Report inappropriate review")}
                          >
                            <Flag className="h-3.5 w-3.5 mr-1" />
                             {t("Report")} </Button>
                        )}
                      </div>

                      {rev.comment && (
                        <p className="mt-3 text-sm text-foreground/90 whitespace-pre-line leading-relaxed">
                          {rev.comment}
                        </p>
                      )}
                    </CardContent>
                  </Card>
                ))
              ) : (
                <div className="flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-[#6B8E23]/40 bg-[#f9faf7] p-8 text-center">
                  <MessageSquare className="h-10 w-10 text-[#6B8E23]/60 mb-3" />
                  <p className="font-semibold text-[#1c2a0e]">{t("No customer reviews yet")}</p>
                  <p className="text-xs text-muted-foreground max-w-sm mt-1">
                    {t("Be the first verified customer to receive this product and share your authentic rating with the community.")} </p>
                </div>
              )}
            </div>
          </div>
        </section>
      </div>

      {/* ─── Review Reporting Dialog ────────────────────────────────────────── */}
      <Dialog
        open={reportingReviewId !== null}
        onOpenChange={(open) => {
          if (!open) {
            setReportingReviewId(null)
            setReportReason("")
          }
        }}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2 text-destructive">
              <Flag className="h-5 w-5" />
              {t("Report Inappropriate Review")} </DialogTitle>
            <DialogDescription>
              {t("Help maintain DirectRoots community standards. Please describe why this review violates our guidelines (e.g. spam, profanity, unrelated content, abuse).")} </DialogDescription>
          </DialogHeader>

          <div className="space-y-2 py-2">
            <div className="flex justify-between text-xs text-muted-foreground">
              <span>{t("Reason for report")}</span>
              <span className={cn(reportReason.length > 500 && "text-destructive font-semibold")}>
                {reportReason.length} / 500
              </span>
            </div>
            <textarea
              rows={4}
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              placeholder={t("Please provide details (minimum 5 characters, maximum 500 characters)...")}
              className="w-full rounded-md border border-input bg-transparent px-3 py-2 text-sm shadow-sm placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            />
          </div>

          <DialogFooter className="gap-2 sm:gap-0">
            <Button
              type="button"
              variant="outline"
              onClick={() => {
                setReportingReviewId(null)
                setReportReason("")
              }}
              disabled={isSubmittingReport}
            >
              {t("Cancel")} </Button>
            <Button
              type="button"
              variant="destructive"
              onClick={handleSubmitReport}
              disabled={isSubmittingReport || reportReason.trim().length < 5 || reportReason.trim().length > 500}
              className="gap-2"
            >
              {isSubmittingReport && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("Submit Report")} </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
