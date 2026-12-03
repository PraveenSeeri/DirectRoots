// directroots-main/app/wishlist/page.tsx
"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import {
  Heart,
  ShoppingBag,
  Trash2,
  Loader2,
  MapPin,
  Leaf,
  TrendingDown,
  Bell,
  CheckCircle2,
  Tag,
  ArrowRight,
  RefreshCw,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card, CardContent } from "@/components/ui/card"
import { resolveProductImage } from "@/lib/product-image-resolver"
import { useCart } from "@/lib/cart-context"
import { useLanguage } from "@/lib/LanguageContext"
import { toast } from "sonner"

interface WishlistProductFarmer {
  id: number
  name: string
  farmName: string | null
  profileImage: string | null
  address?: string | null
}

interface WishlistProduct {
  id: number
  name: string
  price: number
  unit: string
  imageUrl: string | null
  category: string
  stock: number
  description: string | null
  isOrganic?: boolean
  isHandmade?: boolean
  farmer: WishlistProductFarmer | null
}

interface SmartWishlistItemData {
  id: number
  userId: number
  productId: number
  createdAt: string
  lastObservedPrice: number
  targetPrice: number | null
  notifyOnPriceDrop: boolean
  notifyOnBackInStock: boolean
  lastNotifiedAt: string | null
  product: WishlistProduct
  currentPrice: number
  priceChange: number
  hasPriceDropped: boolean
  priceDropPercent: number
  isBelowTarget: boolean
  isAvailable: boolean
}

const fetcher = (url: string) => fetch(url).then((r) => r.json())
const defaultFallback = "https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80"

export default function SmartWishlistPriceWatchPage() {
  const { data: session, status } = useSession()
  const { addToCart } = useCart()
  const { t } = useLanguage()

  const { data: rawItems, isLoading, mutate } = useSWR<SmartWishlistItemData[]>(
    status === "authenticated" ? "/api/wishlist" : null,
    fetcher
  )

  const items = Array.isArray(rawItems) ? rawItems : []
  const [removingId, setRemovingId] = useState<number | null>(null)
  const [movingAll, setMovingAll] = useState(false)
  const [checkingAlerts, setCheckingAlerts] = useState(false)
  const [editingTargetId, setEditingTargetId] = useState<number | null>(null)
  const [tempTargetPrice, setTempTargetPrice] = useState<string>("")

  const handleAddToCart = (product: WishlistProduct) => {
    addToCart({
      id: String(product.id),
      name: product.name,
      price: product.price,
      unit: product.unit,
      category: product.category,
      description: product.description,
      stock: product.stock,
      image: product.imageUrl,
      imageUrl: product.imageUrl,
      farmer: product.farmer
        ? {
            id: product.farmer.id,
            name: product.farmer.name,
            farmName: product.farmer.farmName,
            profileImage: product.farmer.profileImage,
          }
        : null,
    })
    toast.success(`"${product.name}" added to cart!`)
  }

  const handleMoveAllToCart = async () => {
    const inStock = items.filter((i) => i.isAvailable)
    if (inStock.length === 0) {
      toast.error(t("None of the items in your wishlist are currently in stock."))
      return
    }
    setMovingAll(true)
    for (const item of inStock) {
      handleAddToCart(item.product)
    }
    setMovingAll(false)
    toast.success(`Added ${inStock.length} items to your cart!`)
  }

  const handleRemoveItem = async (productId: number, productName: string) => {
    setRemovingId(productId)
    mutate(
      items.filter((i) => i.productId !== productId),
      false
    )

    try {
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, action: "REMOVE" }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to remove item")
      toast.success(`"${productName}" removed from wishlist.`)
      mutate()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to remove item")
      mutate()
    } finally {
      setRemovingId(null)
    }
  }

  const handleSaveTargetPrice = async (productId: number) => {
    const val = tempTargetPrice.trim() === "" ? null : parseFloat(tempTargetPrice)
    if (val !== null && (isNaN(val) || val <= 0)) {
      toast.error(t("Please enter a valid positive target price."))
      return
    }

    try {
      const res = await fetch("/api/wishlist", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, targetPrice: val }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to update target price")
      toast.success(t("Target price updated!"))
      setEditingTargetId(null)
      mutate()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Failed to update target price")
    }
  }

  const handleCheckAlerts = async () => {
    setCheckingAlerts(true)
    try {
      const res = await fetch("/api/wishlist/check-alerts", { method: "POST" })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to scan alerts")
      if (data.alertsGenerated > 0) {
        toast.success(`Found ${data.alertsGenerated} new price watch alerts!`)
      } else {
        toast.info(t("No new price drops or restock events found. Your watch is active."))
      }
      mutate()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Alert check failed")
    } finally {
      setCheckingAlerts(false)
    }
  }

  if (status === "loading" || isLoading) {
    return (
      <div className="container mx-auto px-4 py-16 flex flex-col items-center justify-center min-h-[60vh]">
        <Loader2 className="h-8 w-8 text-emerald-600 animate-spin mb-4" />
        <p className="text-muted-foreground text-sm">{t("Loading Smart Wishlist & Price Watch...")}</p>
      </div>
    )
  }

  if (status === "unauthenticated" || !session) {
    return (
      <div className="container mx-auto px-4 py-16 max-w-md text-center">
        <Heart className="h-12 w-12 text-muted-foreground mx-auto mb-4" />
        <h2 className="text-2xl font-bold mb-2">{t("Please sign in or create an account to continue shopping.")}</h2>
        <p className="text-muted-foreground text-sm mb-6">
          {t("Save your favorite fresh harvests, track price drops, and get restock notifications.")}
        </p>
        <div className="flex flex-col gap-2.5">
          <Link href="/login?reason=shopping&callbackUrl=%2Fwishlist">
            <Button className="w-full bg-emerald-600 hover:bg-emerald-700">{t("Sign in")}</Button>
          </Link>
          <Link href="/register?reason=shopping&callbackUrl=%2Fwishlist">
            <Button variant="outline" className="w-full">{t("Create account")}</Button>
          </Link>
        </div>
      </div>
    )
  }

  const priceDropCount = items.filter((i) => i.hasPriceDropped || i.isBelowTarget).length
  const availableCount = items.filter((i) => i.isAvailable).length

  return (
    <div className="container mx-auto px-4 py-8 max-w-7xl">
      {/* Top Banner & Heading */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <div className="flex items-center gap-2">
            <Heart className="h-6 w-6 text-rose-500 fill-rose-500" />
            <h1 className="text-2xl sm:text-3xl font-extrabold tracking-tight">{t("Smart Wishlist & Price Watch")}</h1>
          </div>
          <p className="text-sm text-muted-foreground mt-1">
            {t("Real-time price drop detection, target price monitoring, and restock alerts.")} </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            onClick={handleCheckAlerts}
            disabled={checkingAlerts || items.length === 0}
            className="gap-2"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${checkingAlerts ? "animate-spin" : ""}`} />
            {t("Scan Price Drops")} </Button>
          {items.length > 0 && availableCount > 0 && (
            <Button
              size="sm"
              onClick={handleMoveAllToCart}
              disabled={movingAll}
              className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2"
            >
              <ShoppingBag className="h-3.5 w-3.5" />
              {t("Add All Available (")}{availableCount})
            </Button>
          )}
        </div>
      </div>

      {/* Stats Bar */}
      {items.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-8">
          <div className="p-4 rounded-xl border border-border bg-card flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-muted-foreground uppercase">{t("Saved Products")}</div>
              <div className="text-xl font-bold mt-0.5">{items.length} {t("Items")}</div>
            </div>
            <Heart className="h-6 w-6 text-rose-500/70" />
          </div>

          <div className="p-4 rounded-xl border border-border bg-card flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-muted-foreground uppercase">{t("Active Price Drops")}</div>
              <div className="text-xl font-bold text-emerald-600 mt-0.5">{priceDropCount} {t("Deals")}</div>
            </div>
            <TrendingDown className="h-6 w-6 text-emerald-600" />
          </div>

          <div className="p-4 rounded-xl border border-border bg-card flex items-center justify-between">
            <div>
              <div className="text-xs font-medium text-muted-foreground uppercase">{t("In-Stock Now")}</div>
              <div className="text-xl font-bold text-foreground mt-0.5">{availableCount} {t("Available")}</div>
            </div>
            <CheckCircle2 className="h-6 w-6 text-emerald-500" />
          </div>
        </div>
      )}

      {/* Main Grid */}
      {items.length === 0 ? (
        <Card className="text-center py-16 border-dashed border-2">
          <CardContent className="space-y-4">
            <Heart className="h-12 w-12 text-muted-foreground/40 mx-auto" />
            <h3 className="text-lg font-semibold">{t("Your Wishlist & Price Watch is Empty")}</h3>
            <p className="text-sm text-muted-foreground max-w-sm mx-auto">
              {t("Explore local farm produce and handmade artisan crafts, click the heart icon on any product to start tracking price changes.")} </p>
            <Link href="/marketplace">
              <Button className="bg-emerald-600 hover:bg-emerald-700 text-white gap-2">
                {t("Browse Marketplace")} <ArrowRight className="h-4 w-4" />
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
          {items.map((item) => {
            const { product, currentPrice, lastObservedPrice, priceChange, hasPriceDropped, priceDropPercent, isBelowTarget, isAvailable } = item

            return (
              <Card key={item.id} className="overflow-hidden border-border flex flex-col justify-between hover:shadow-md transition-shadow">
                <div>
                  {/* Image & Price Drop Badge */}
                  <div className="relative aspect-[16/10] w-full bg-muted overflow-hidden">
                    <Image
                      src={resolveProductImage(product)}
                      alt={product.name}
                      fill
                      className="object-cover"
                      sizes="(max-width: 768px) 100vw, (max-width: 1200px) 50vw, 33vw"
                    />

                    {/* Price Drop Alert Badge */}
                    {hasPriceDropped && (
                      <div className="absolute top-2 left-2 z-10 flex items-center gap-1 bg-emerald-600 text-white px-2 py-0.5 rounded text-xs font-bold shadow-md">
                        <TrendingDown className="h-3 w-3" />
                         {t("Save ₹")}{Math.abs(priceChange).toFixed(0)} ({priceDropPercent}{t("% OFF)")} </div>
                    )}

                    {/* Target Met Badge */}
                    {isBelowTarget && (
                      <div className="absolute top-2 right-2 z-10 flex items-center gap-1 bg-indigo-600 text-white px-2 py-0.5 rounded text-xs font-bold shadow-md">
                        <Tag className="h-3 w-3" />
                         {t("Target Met!")} </div>
                    )}

                    {/* Stock Status Badge */}
                    {!isAvailable && (
                      <div className="absolute inset-0 bg-background/80 backdrop-blur-[2px] flex items-center justify-center">
                        <span className="bg-destructive/90 text-white font-semibold text-xs px-3 py-1 rounded-full">
                           {t("Currently Out of Stock")} </span>
                      </div>
                    )}
                  </div>

                  <CardContent className="p-4 space-y-3">
                    <div>
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
                          {product.category}
                        </span>
                        {product.isOrganic && (
                          <span className="inline-flex items-center gap-1 text-[10px] font-medium text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 px-1.5 py-0.5 rounded">
                            <Leaf className="h-2.5 w-2.5" />  {t("Organic")} </span>
                        )}
                      </div>

                      <Link href={`/marketplace/${product.id}`} className="hover:underline">
                        <h3 className="font-bold text-base text-foreground truncate mt-0.5">
                          {product.name}
                        </h3>
                      </Link>

                      {product.farmer && (
                        <div className="flex items-center gap-1 text-xs text-muted-foreground mt-1">
                          <MapPin className="h-3 w-3 text-muted-foreground shrink-0" />
                          <span className="truncate">{product.farmer.farmName || product.farmer.name}</span>
                        </div>
                      )}
                    </div>

                    {/* Pricing Display */}
                    <div className="pt-2 border-t border-border flex items-baseline justify-between">
                      <div>
                        <div className="text-xl font-extrabold text-foreground">
                          ₹{currentPrice.toFixed(2)}
                          <span className="text-xs font-normal text-muted-foreground"> / {product.unit}</span>
                        </div>
                        {hasPriceDropped && (
                          <div className="text-xs text-muted-foreground line-through">
                             {t("Initial: ₹")}{lastObservedPrice.toFixed(2)}
                          </div>
                        )}
                      </div>

                      <div className="text-right">
                        <div className="text-[11px] font-medium text-muted-foreground">
                          {isAvailable ? `${product.stock} ${product.unit} left` : t("Out of stock")}
                        </div>
                      </div>
                    </div>

                    {/* Price Watch & Target Price Section */}
                    <div className="p-2.5 rounded-lg bg-muted/40 border border-border text-xs space-y-2">
                      <div className="flex items-center justify-between">
                        <span className="text-muted-foreground flex items-center gap-1">
                          <Bell className="h-3 w-3 text-emerald-600" />  {t("Target Price:")} </span>
                        <span className="font-semibold text-foreground">
                          {item.targetPrice ? `₹${item.targetPrice.toFixed(2)}` : t("Not set")}
                        </span>
                      </div>

                      {editingTargetId === item.productId ? (
                        <div className="flex items-center gap-1.5 pt-1">
                          <Input
                            type="number"
                            placeholder={t("₹ Target")}
                            value={tempTargetPrice}
                            onChange={(e) => setTempTargetPrice(e.target.value)}
                            className="h-7 text-xs w-28"
                          />
                          <Button size="sm" className="h-7 px-2 text-xs" onClick={() => handleSaveTargetPrice(item.productId)}>
                             {t("Save")} </Button>
                          <Button size="sm" variant="ghost" className="h-7 px-2 text-xs" onClick={() => setEditingTargetId(null)}>
                             {t("Cancel")} </Button>
                        </div>
                      ) : (
                        <button
                          onClick={() => {
                            setEditingTargetId(item.productId)
                            setTempTargetPrice(item.targetPrice ? String(item.targetPrice) : "")
                          }}
                          className="text-[11px] text-emerald-600 hover:underline font-medium block"
                        >
                          {item.targetPrice ? t("Change target price") : t("+ Set target alert price")}
                        </button>
                      )}
                    </div>
                  </CardContent>
                </div>

                {/* Footer Buttons */}
                <div className="p-4 pt-0 flex items-center gap-2">
                  <Button
                    onClick={() => handleAddToCart(product)}
                    disabled={!isAvailable}
                    className="flex-1 bg-emerald-600 hover:bg-emerald-700 text-white text-xs gap-1.5 h-9"
                  >
                    <ShoppingBag className="h-3.5 w-3.5" />
                    {isAvailable ? t("Add to Cart") : t("Out of Stock")}
                  </Button>

                  <Button
                    variant="outline"
                    size="icon"
                    onClick={() => handleRemoveItem(product.id, product.name)}
                    disabled={removingId === product.id}
                    className="h-9 w-9 text-muted-foreground hover:text-destructive shrink-0"
                    title={t("Remove from wishlist")}
                  >
                    {removingId === product.id ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Trash2 className="h-4 w-4" />
                    )}
                  </Button>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
