"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { useSession } from "next-auth/react"
import { Plus, MapPin, Heart, Star } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { useCart, type Product } from "@/lib/cart-context"
import { useLanguage } from "@/lib/LanguageContext"
import { savePendingShoppingAction, redirectToLoginForShopping } from "@/lib/auth-intent"
import { resolveProductImage, getCategoryFallbackImage } from "@/lib/product-image-resolver"
import { toast } from "sonner"
import { cn } from "@/lib/utils"

interface ProductCardProps {
  product: Product
  isInitiallyWishlisted?: boolean
}

export function ProductCard({ product, isInitiallyWishlisted = false }: ProductCardProps) {
  const { addToCart } = useCart()
  const { t } = useLanguage()
  const { data: session } = useSession()
  const [imgError, setImgError] = useState(false)
  const [isWishlisted, setIsWishlisted] = useState(isInitiallyWishlisted)
  const [isTogglingWishlist, setIsTogglingWishlist] = useState(false)

  const resolvedImg = resolveProductImage({
    id: product.id,
    name: product.name,
    category: product.category,
    imageUrl: product.imageUrl || product.image,
  })
  const currentImg = imgError ? getCategoryFallbackImage(product.category) : resolvedImg

  const handleToggleWishlist = async (e: React.MouseEvent) => {
    e.preventDefault()
    e.stopPropagation()
    if (!session) {
      const returnTo = typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "/marketplace"
      const pid = parseInt(String(product.id))
      if (!isNaN(pid)) {
        savePendingShoppingAction({ type: "WISHLIST", productId: pid, quantity: 1, returnTo })
      }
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
          productId: parseInt(product.id),
          action: previousState ? "REMOVE" : "ADD",
        }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to update wishlist")
      setIsWishlisted(data.inWishlist)
      toast.success(data.message || (data.inWishlist ? "Saved to wishlist" : "Removed from wishlist"))
    } catch (err: unknown) {
      setIsWishlisted(previousState)
      const message = err instanceof Error ? err.message : "Could not update wishlist"
      toast.error(message)
    } finally {
      setIsTogglingWishlist(false)
    }
  }

  return (
    <Card className="group overflow-hidden transition-all hover:shadow-lg flex flex-col h-full">
      <Link href={`/marketplace/${product.id}`} className="relative block aspect-square overflow-hidden bg-muted">
        <Image
          src={currentImg}
          alt={product.name}
          fill
          unoptimized
          onError={() => setImgError(true)}
          sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
          className={cn(
            "object-cover transition-transform duration-300 group-hover:scale-105",
            product.stock <= 0 && "grayscale-[40%] opacity-85"
          )}
        />
        {/* Out of Stock Overlay Badge */}
        {product.stock <= 0 && (
          <div className="absolute inset-0 bg-stone-900/35 backdrop-blur-[1px] flex items-center justify-center z-10 pointer-events-none">
            <span className="rounded-full bg-stone-900/90 border border-stone-600 px-3 py-1 text-xs font-bold uppercase tracking-wider text-amber-200 shadow-md">
              {t("Out of Stock")}
            </span>
          </div>
        )}

        {/* Wishlist Heart Button */}
        <button
          type="button"
          aria-label={isWishlisted ? t("Remove from wishlist") : t("Add to wishlist")}
          onClick={handleToggleWishlist}
          disabled={isTogglingWishlist}
          className={cn(
            "absolute left-2 top-2 z-10 flex h-8 w-8 items-center justify-center rounded-full bg-white/90 backdrop-blur-sm transition-transform shadow-sm hover:scale-110",
            isWishlisted ? "text-red-500 hover:bg-white" : "text-gray-400 hover:text-red-500 hover:bg-white"
          )}
        >
          <Heart className={cn("h-4 w-4", isWishlisted && "fill-current text-red-500")} />
        </button>

        <div className="absolute right-2 top-2 z-10">
          <span className="rounded-full bg-[#6B8E23] px-2 py-1 text-xs font-medium text-[#E5D7C4]">
            {t(product.category)}
          </span>
        </div>
      </Link>
      <CardContent className="p-4 flex flex-col flex-1">
        <div className="mb-2 flex items-start justify-between gap-2">
          <h3 className="font-semibold text-card-foreground line-clamp-1">{product.name}</h3>
          <span className="shrink-0 font-bold text-primary">
            ₹{product.price}
            <span className="text-xs font-normal text-muted-foreground">/{t(product.unit)}</span>
          </span>
        </div>
        <div className="mb-2 flex items-center justify-between gap-1 text-xs text-muted-foreground">
          <div className="flex items-center gap-1 min-w-0">
            <MapPin className="h-3 w-3 shrink-0 text-stone-400" />
            {typeof product.farmer === "object" && product.farmer?.id ? (
              <Link
                href={`/producers/${product.farmer.id}`}
                onClick={(e) => e.stopPropagation()}
                className="hover:underline hover:text-foreground font-medium truncate max-w-[130px] transition-colors"
                title={product.farmer.farmName || product.farmer.name}
              >
                {product.farmer.farmName || product.farmer.name}
              </Link>
            ) : (
              <span className="truncate max-w-[130px]">
                {typeof product.farmer === "string"
                  ? product.farmer
                  : (product.farmer?.farmName ?? product.farmer?.name ?? product.farmer_name ?? t("Local Farm"))}
              </span>
            )}
          </div>
          {product.distanceKm != null && (
            <span
              className={cn(
                "shrink-0 font-medium px-1.5 py-0.5 rounded-sm text-[10px]",
                product.distanceKm <= 50
                  ? "text-emerald-800 bg-emerald-50 border border-emerald-200"
                  : "text-blue-800 bg-blue-50 border border-blue-200"
              )}
              title={product.distanceKm <= 50 ? t("Within local 50 km hub delivery radius") : t("Regional delivery across Karnataka")}
            >
              {product.distanceKm} {t("km")} {product.distanceKm <= 50 ? `• ${t("Local")}` : `• ${t("Regional")}`}
            </span>
          )}
        </div>

        {/* Rating Summary Row (if product has ratings) */}
        {product.averageRating != null && product.averageRating > 0 && (
          <div className="mb-2 flex items-center gap-1.5 text-xs">
            <div className="flex items-center gap-0.5 text-amber-700 bg-amber-50 px-1.5 py-0.5 rounded-sm border border-amber-200/60 font-semibold text-[11px]">
              <Star className="h-3 w-3 fill-amber-400 text-amber-400" />
              <span>{product.averageRating.toFixed(1)}</span>
            </div>
            {product.reviewCount != null && product.reviewCount > 0 && (
              <span className="text-[11px] text-stone-400">
                ({product.reviewCount} {product.reviewCount === 1 ? t("review") : t("reviews")})
              </span>
            )}
          </div>
        )}

        {/* Farmer Availability Status Notice */}
        {typeof product.farmer === "object" && product.farmer?.availability === "TEMPORARILY_AWAY" && (
          <div className="mb-2 flex items-center gap-1 text-[11px] font-medium text-amber-700 bg-amber-50/80 border border-amber-200/70 rounded-md px-2 py-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500 shrink-0" />
            <span>{t("Producer away (orders open; delivery may delay)")}</span>
          </div>
        )}
        {typeof product.farmer === "object" && product.farmer?.availability === "NOT_ACCEPTING_ORDERS" && (
          <div className="mb-2 flex items-center gap-1 text-[11px] font-medium text-rose-700 bg-rose-50/80 border border-rose-200/70 rounded-md px-2 py-0.5">
            <span className="h-1.5 w-1.5 rounded-full bg-rose-500 shrink-0" />
            <span>{t("Producer not accepting new orders")}</span>
          </div>
        )}

        <p className="mb-4 text-sm text-muted-foreground line-clamp-2 flex-1">
          {product.description}
        </p>

        {(() => {
          const isOrdersPaused = typeof product.farmer === "object" && product.farmer?.availability === "NOT_ACCEPTING_ORDERS"
          const isOutOfStock = product.stock <= 0
          const isPurchaseDisabled = isOutOfStock || isOrdersPaused

          return (
            <Button
              onClick={() => {
                if (!isPurchaseDisabled) addToCart(product)
              }}
              disabled={isPurchaseDisabled}
              className={cn(
                "w-full gap-2 transition-colors",
                isPurchaseDisabled && "opacity-70 cursor-not-allowed bg-stone-100 text-stone-500 border border-stone-200 hover:bg-stone-100"
              )}
              size="sm"
              variant={isPurchaseDisabled ? "outline" : "default"}
            >
              {isOrdersPaused ? (
                <span className="font-semibold text-xs">{t("Orders Paused")}</span>
              ) : isOutOfStock ? (
                <span className="font-semibold text-xs">{t("Out of Stock")}</span>
              ) : (
                <>
                  <Plus className="h-4 w-4" />
                  {t("Add to Cart")}
                </>
              )}
            </Button>
          )
        })()}
      </CardContent>
    </Card>
  )
}
