"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import {
  TrendingDown,
  TrendingUp,
  Bell,
  RefreshCw,
  ShoppingCart,
  Loader2,
  CheckCircle2,
  PackageCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { useCart } from "@/lib/cart-context"
import { toast } from "sonner"
import type { WishlistEntry } from "../wishlist/page"
import { useLanguage } from "@/lib/LanguageContext"

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to load price watch")
    return r.json()
  })

export default function CustomerPriceWatchPage() {
  const { t } = useLanguage()
  const { addToCart } = useCart()
  const { data, isLoading, mutate } = useSWR<WishlistEntry[]>("/api/wishlist", fetcher)
  const [checkingAlerts, setCheckingAlerts] = useState(false)
  const [updatingId, setUpdatingId] = useState<number | null>(null)
  const [targets, setTargets] = useState<Record<number, string>>({})

  const items = Array.isArray(data) ? data : []
  const dropsCount = items.filter((i) => i.hasPriceDropped || i.isBelowTarget).length

  const runAlertCheck = async () => {
    setCheckingAlerts(true)
    try {
      const res = await fetch("/api/wishlist/check-alerts", { method: "POST" })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Check failed")
      toast.success(
        payload.alertsGenerated > 0
          ? `Generated ${payload.alertsGenerated} new notification(s)!`
          : `Checked ${payload.checkedCount} watched items. No new alerts.`
      )
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not check price alerts.")
    } finally {
      setCheckingAlerts(false)
    }
  }

  const updateWatch = async (
    entry: WishlistEntry,
    patch: Partial<{ notifyOnPriceDrop: boolean; notifyOnBackInStock: boolean; targetPrice: number | null }>
  ) => {
    setUpdatingId(entry.productId)
    try {
      const res = await fetch("/api/wishlist", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          productId: entry.productId,
          ...patch,
        }),
      })
      if (!res.ok) throw new Error("Update failed")
      toast.success(t("Alert preference saved."))
      await mutate()
    } catch {
      toast.error(t("Could not update watch setting."))
    } finally {
      setUpdatingId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading price watch monitor...")} </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1D2816]">{t("Smart Price Watch")}</h1>
          <p className="text-sm text-[#5e6b54]">
            {t("Compares each saved product's current final selling price against the price observed when you saved it.")} </p>
        </div>
        <Button
          onClick={runAlertCheck}
          disabled={checkingAlerts || items.length === 0}
          className="gap-2 bg-[#354024] hover:bg-[#273019] text-white"
        >
          {checkingAlerts ? <Loader2 className="h-4 w-4 animate-spin" /> : <RefreshCw className="h-4 w-4" />}
          {t("Check Price & Stock Alerts")} </Button>
      </div>

      {/* Summary Banner */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-[#5e6b54]">{t("Tracked Products")}</p>
            <p className="mt-1 text-2xl font-bold text-[#1D2816]">{items.length}</p>
          </CardContent>
        </Card>
        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-[#5e6b54]">{t("Active Price Drops / Targets Met")}</p>
            <p className="mt-1 text-2xl font-bold text-[#6B8E23]">{dropsCount}</p>
          </CardContent>
        </Card>
        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-[#5e6b54]">{t("Available Right Now")}</p>
            <p className="mt-1 text-2xl font-bold text-[#354024]">
              {items.filter((i) => i.isAvailable).length}
            </p>
          </CardContent>
        </Card>
      </div>

      {items.length === 0 ? (
        <Card className="border-dashed border-[#d7c6b0] bg-white">
          <CardContent className="p-10 text-center space-y-3">
            <TrendingDown className="mx-auto h-10 w-10 text-[#6B8E23]" />
            <h2 className="text-lg font-bold text-[#1D2816]">{t("No products under Price Watch")}</h2>
            <p className="text-sm text-[#5e6b54]">
              {t("Heart any product on the marketplace to track farmer price changes and restocks.")} </p>
            <Link href="/marketplace">
              <Button className="bg-[#6B8E23] hover:bg-[#57751c] text-white mt-2">
                {t("Explore Marketplace")} </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {items.map((entry) => (
            <Card key={entry.id} className="border-[#E5D7C4] bg-white">
              <CardContent className="p-5 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <Link
                      href={`/marketplace/${entry.productId}`}
                      className="font-bold text-base text-[#1D2816] hover:text-[#6B8E23]"
                    >
                      {entry.product.name}
                    </Link>
                    {entry.hasPriceDropped && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#eaf3e9] px-2.5 py-0.5 text-xs font-bold text-[#354024]">
                        <TrendingDown className="h-3.5 w-3.5 text-[#6B8E23]" />
                         {t("Down ₹")}{Math.abs(entry.priceChange).toFixed(2)} ({entry.priceDropPercent}%)
                      </span>
                    )}
                    {entry.priceChange > 0.01 && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
                        <TrendingUp className="h-3.5 w-3.5" />
                         {t("Up ₹")}{entry.priceChange.toFixed(2)}
                      </span>
                    )}
                    {entry.isBelowTarget && (
                      <span className="inline-flex items-center gap-1 rounded-full bg-[#6B8E23] px-2.5 py-0.5 text-xs font-bold text-white">
                        <CheckCircle2 className="h-3.5 w-3.5" />  {t("Target Met")} </span>
                    )}
                  </div>
                  <p className="text-xs text-[#5e6b54]">
                    {entry.product.farmer.farmName || entry.product.farmer.name}  {t("· Observed at save: ₹")} {entry.lastObservedPrice.toFixed(2)}  {t("· Current: ₹")}{entry.currentPrice.toFixed(2)}/{entry.product.unit}
                  </p>
                  <p className="text-xs flex items-center gap-1.5 text-[#354024]">
                    <PackageCheck className="h-3.5 w-3.5 text-[#6B8E23]" />
                    {entry.isAvailable ? `In stock (${entry.product.stock} ${entry.product.unit})` : t("Out of stock")}
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3">
                  <div className="flex items-center gap-1.5">
                    <label htmlFor={`pw-target-${entry.productId}`} className="text-xs font-medium text-[#5e6b54]">
                       {t("Target ₹")} </label>
                    <Input
                      id={`pw-target-${entry.productId}`}
                      type="number"
                      min={1}
                      className="h-8 w-24 text-xs border-[#E5D7C4]"
                      value={targets[entry.productId] ?? (entry.targetPrice ?? "")}
                      onChange={(e) => setTargets((p) => ({ ...p, [entry.productId]: e.target.value }))}
                    />
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={updatingId === entry.productId}
                      onClick={() => {
                        const raw = targets[entry.productId]
                        const num = raw === undefined ? entry.targetPrice : raw.trim() === "" ? null : Number(raw)
                        if (num !== null && (!Number.isFinite(num) || num <= 0)) {
                          toast.error(t("Enter a valid price"))
                          return
                        }
                        updateWatch(entry, { targetPrice: num })
                      }}
                      className="h-8 text-xs border-[#E5D7C4]"
                    >
                       {t("Set")} </Button>
                  </div>

                  <button
                    type="button"
                    disabled={updatingId === entry.productId}
                    onClick={() => updateWatch(entry, { notifyOnPriceDrop: !entry.notifyOnPriceDrop })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                      entry.notifyOnPriceDrop
                        ? "border-[#6B8E23] bg-[#eaf3e9] text-[#354024]"
                        : "border-[#E5D7C4] text-[#5e6b54]"
                    }`}
                  >
                    <Bell className="h-3.5 w-3.5" />
                     {t("Price Alert")} {entry.notifyOnPriceDrop ? t("ON") : t("OFF")}
                  </button>

                  <button
                    type="button"
                    disabled={updatingId === entry.productId}
                    onClick={() => updateWatch(entry, { notifyOnBackInStock: !entry.notifyOnBackInStock })}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-semibold ${
                      entry.notifyOnBackInStock
                        ? "border-[#6B8E23] bg-[#eaf3e9] text-[#354024]"
                        : "border-[#E5D7C4] text-[#5e6b54]"
                    }`}
                  >
                     {t("Restock")} {entry.notifyOnBackInStock ? t("ON") : t("OFF")}
                  </button>

                  <Button
                    size="sm"
                    disabled={!entry.isAvailable}
                    onClick={async () => {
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
                      toast.success(`Added ${entry.product.name} to cart`)
                    }}
                    className="gap-1.5 bg-[#6B8E23] hover:bg-[#57751c] text-white h-8"
                  >
                    <ShoppingCart className="h-3.5 w-3.5" />  {t("Add")} </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
