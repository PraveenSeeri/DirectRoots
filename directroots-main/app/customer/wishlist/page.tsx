"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import useSWR from "swr"
import {
  Heart,
  ShoppingCart,
  Trash2,
  TrendingDown,
  Bell,
  Loader2,
  AlertCircle,
  Store,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useCart } from "@/lib/cart-context"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"
import { resolveProductImage } from "@/lib/product-image-resolver"

export interface WishlistEntry {
  id: number
  productId: number
  lastObservedPrice: number
  targetPrice: number | null
  notifyOnPriceDrop: boolean
  notifyOnBackInStock: boolean
  currentPrice: number
  priceChange: number
  hasPriceDropped: boolean
  priceDropPercent: number
  isBelowTarget: boolean
  isAvailable: boolean
  product: {
    id: number
    name: string
    price: number
    unit: string
    imageUrl: string | null
    category: string
    stock: number
    description: string | null
    isOrganic: boolean
    farmer: {
      id: number
      name: string
      farmName: string | null
    }
  }
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to load wishlist")
    return r.json()
  })

export default function CustomerWishlistPage() {
  const { t } = useLanguage()
  const { addToCart } = useCart()
  const { data, error, isLoading, mutate } = useSWR<WishlistEntry[]>("/api/wishlist", fetcher)
  const [busyId, setBusyId] = useState<number | null>(null)
  const [targetEdits, setTargetEdits] = useState<Record<number, string>>({})

  const items = Array.isArray(data) ? data : []

  const handleRemove = async (productId: number) => {
    setBusyId(productId)
    try {
      const res = await fetch("/api/wishlist", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ productId, action: "REMOVE" }),
      })
      if (!res.ok) throw new Error("Failed to remove item")
      toast.success(t("Removed from wishlist."))
      await mutate()
    } catch {
      toast.error(t("Could not remove item."))
    } finally {
      setBusyId(null)
    }
  }

  const handleMoveToCart = async (entry: WishlistEntry) => {
    if (!entry.isAvailable) {
      toast.error(t("This product is currently out of stock."))
      return
    }
    setBusyId(entry.productId)
    try {
      await addToCart({
        id: String(entry.product.id),
        name: entry.product.name,
        price: entry.currentPrice,
        unit: entry.product.unit,
        imageUrl: entry.product.imageUrl || undefined,
        farmer: entry.product.farmer.farmName || entry.product.farmer.name,
        category: entry.product.category,
        description: entry.product.description || "",
        stock: entry.product.stock,
      })
      toast.success(`Moved ${entry.product.name} to cart.`)
    } finally {
      setBusyId(null)
    }
  }

  const handleSaveAlert = async (entry: WishlistEntry) => {
    const rawVal = targetEdits[entry.productId]
    const parsedTarget =
      rawVal !== undefined
        ? rawVal.trim() === ""
          ? null
          : Number(rawVal)
        : entry.targetPrice

    if (parsedTarget !== null && (!Number.isFinite(parsedTarget) || parsedTarget <= 0)) {
      toast.error(t("Enter a valid positive target price or leave blank."))
      return
    }

    setBusyId(entry.productId)
    try {
      const res = await fetch("/api/wishlist", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: entry.productId,
          targetPrice: parsedTarget,
          notifyOnPriceDrop: entry.notifyOnPriceDrop,
          notifyOnBackInStock: entry.notifyOnBackInStock,
        }),
      })
      if (!res.ok) throw new Error("Failed to update alert")
      toast.success(t("Price watch updated."))
      await mutate()
    } catch {
      toast.error(t("Could not update target price."))
    } finally {
      setBusyId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading wishlist...")} </div>
    )
  }

  if (error) {
    return (
      <Card className="border-rose-200 bg-white">
        <CardContent className="p-8 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="font-semibold text-[#1D2816]">{t("Could not load wishlist")}</p>
          <Button onClick={() => mutate()} variant="outline">{t("Retry")}</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1D2816]">{t("My Wishlist")}</h1>
          <p className="text-sm text-[#5e6b54]">
            {t("Saved farm products with live selling price and availability tracking.")} </p>
        </div>
        <div className="flex gap-2">
          <Link href="/customer/price-watch">
            <Button variant="outline" className="gap-2 border-[#6B8E23] text-[#354024]">
              <TrendingDown className="h-4 w-4" /> {t("Price Watch Alerts")} </Button>
          </Link>
          <Link href="/marketplace">
            <Button className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
              <Store className="h-4 w-4" /> {t("Browse More")} </Button>
          </Link>
        </div>
      </div>

      {items.length === 0 ? (
        <Card className="border-dashed border-[#d7c6b0] bg-white">
          <CardContent className="p-10 text-center space-y-3">
            <Heart className="mx-auto h-10 w-10 text-rose-400" />
            <h2 className="text-lg font-bold text-[#1D2816]">{t("Your wishlist is empty")}</h2>
            <p className="text-sm text-[#5e6b54]">
              {t("Save products while browsing to monitor price drops and restock alerts.")} </p>
            <Link href="/marketplace">
              <Button className="bg-[#6B8E23] hover:bg-[#57751c] text-white mt-2">
                {t("Explore Marketplace")} </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
          {items.map((entry) => (
            <Card key={entry.id} className="border-[#E5D7C4] bg-white overflow-hidden flex flex-col">
              <Link href={`/marketplace/${entry.productId}`} className="relative h-44 w-full bg-[#F8F5F0] block">
                <Image
                  src={resolveProductImage(entry.product)}
                  alt={entry.product.name}
                  fill
                  unoptimized
                  className="object-cover"
                />
                {entry.hasPriceDropped && (
                  <span className="absolute left-2 top-2 rounded-full bg-[#6B8E23] px-2.5 py-0.5 text-xs font-bold text-white">
                    {entry.priceDropPercent}{t("% OFF vs saved")} </span>
                )}
                {!entry.isAvailable && (
                  <span className="absolute right-2 top-2 rounded-full bg-rose-600 px-2.5 py-0.5 text-xs font-bold text-white">
                     {t("Out of stock")} </span>
                )}
              </Link>

              <CardContent className="flex flex-1 flex-col justify-between p-4 space-y-3">
                <div className="space-y-1">
                  <Link href={`/marketplace/${entry.productId}`} className="font-bold text-[#1D2816] hover:text-[#6B8E23]">
                    {entry.product.name}
                  </Link>
                  <p className="text-xs text-[#5e6b54]">
                    {entry.product.farmer.farmName || entry.product.farmer.name} · {entry.product.category}
                  </p>
                  <div className="flex items-baseline gap-2 pt-1">
                    <span className="text-lg font-bold text-[#354024]">
                      ₹{entry.currentPrice}/{entry.product.unit}
                    </span>
                    {entry.lastObservedPrice > entry.currentPrice && (
                      <span className="text-xs line-through text-[#8a947d]">
                        ₹{entry.lastObservedPrice}
                      </span>
                    )}
                  </div>
                </div>

                {/* Target Price Input */}
                <div className="space-y-1.5 border-t border-[#F0EAE0] pt-3">
                  <label
                    htmlFor={`target-price-${entry.productId}`}
                    className="text-[11px] font-semibold text-[#5e6b54] flex items-center gap-1"
                  >
                    <Bell className="h-3 w-3 text-[#6B8E23]" />  {t("Target Alert Price (₹)")} </label>
                  <div className="flex gap-1.5">
                    <Input
                      id={`target-price-${entry.productId}`}
                      type="number"
                      min={1}
                      step="1"
                      value={targetEdits[entry.productId] ?? (entry.targetPrice ?? "")}
                      onChange={(e) =>
                        setTargetEdits((prev) => ({ ...prev, [entry.productId]: e.target.value }))
                      }
                      placeholder={t("Optional")}
                      className="h-8 text-xs border-[#E5D7C4]"
                    />
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      disabled={busyId === entry.productId}
                      onClick={() => handleSaveAlert(entry)}
                      className="h-8 text-xs border-[#E5D7C4]"
                    >
                       {t("Save")} </Button>
                  </div>
                </div>

                <div className="flex gap-2 pt-1">
                  <Button
                    type="button"
                    size="sm"
                    disabled={!entry.isAvailable || busyId === entry.productId}
                    onClick={() => handleMoveToCart(entry)}
                    className="flex-1 gap-1.5 bg-[#6B8E23] hover:bg-[#57751c] text-white"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />  {t("Move to Cart")} </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    disabled={busyId === entry.productId}
                    onClick={() => handleRemove(entry.productId)}
                    aria-label={`Remove ${entry.product.name} from wishlist`}
                    className="border-rose-200 text-rose-700 hover:bg-rose-50"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
