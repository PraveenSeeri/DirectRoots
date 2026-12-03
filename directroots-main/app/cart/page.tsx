// directroots-main/app/cart/page.tsx
"use client"

import Link from "next/link"
import Image from "next/image"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import {
  Minus,
  Plus,
  Trash2,
  ShoppingBag,
  ArrowRight,
  User,
  MapPin,
  ShieldCheck,
  Building,
  Clock,
  Truck,
  AlertTriangle,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { useCart } from "@/lib/cart-context"
import { useLanguage } from "@/lib/LanguageContext"
import { resolveProductImage, getCategoryFallbackImage } from "@/lib/product-image-resolver"
import { calculateOrderPricing } from "@/lib/pricing"
import { useState } from "react"
import useSWR from "swr"
import dynamic from "next/dynamic"

function MapLoadingFallback() {
  const { t } = useLanguage()
  return (
    <div className="h-[250px] w-full rounded-lg bg-muted flex items-center justify-center text-sm text-muted-foreground">
      {t("Loading delivery map...")}
    </div>
  )
}

const LocationPicker = dynamic(() => import("@/components/location-picker"), {
  ssr: false,
  loading: () => <MapLoadingFallback />,
})

const fetcher = (url: string) => fetch(url).then((r) => r.json())

type PickupPointData = {
  id: number
  name: string
  address: string
  landmark: string | null
  operatingHours: string
  contactPhone: string | null
  slots: Array<{
    id: number
    startTime: string
    endTime: string
    capacity: number
    bookedCount: number
    remainingCapacity: number
    isFull: boolean
  }>
}

export default function CartPage() {
  const { items, updateQuantity, removeFromCart, total, clearCart } = useCart()
  const { t } = useLanguage()
  const { data: session } = useSession()
  const router = useRouter()

  const [deliveryMode, setDeliveryMode] = useState<"HOME" | "PICKUP">("HOME")
  const [selectedPointId, setSelectedPointId] = useState<number | null>(null)
  const [selectedSlotId, setSelectedSlotId] = useState<number | null>(null)

  const [showLocationPicker, setShowLocationPicker] = useState(false)
  const [checkoutError, setCheckoutError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)

  // Fetch available community pickup points
  const { data: pickupPointsData } = useSWR<PickupPointData[]>(
    "/api/pickup-points",
    fetcher
  )

  const { data: savedAddrData } = useSWR<{
    addresses?: Array<{
      id: number
      label: string
      fullName: string
      phone: string
      formattedAddress: string
      lat: number | null
      lng: number | null
      isDefault: boolean
    }>
  }>(session?.user?.role === "CUSTOMER" ? "/api/customer/addresses" : null, fetcher)

  const savedAddresses = Array.isArray(savedAddrData?.addresses) ? savedAddrData.addresses : []
  const [selectedAddressId, setSelectedAddressId] = useState<number | null>(null)
  const activeSavedAddress =
    savedAddresses.find((a) => a.id === selectedAddressId) ||
    savedAddresses.find((a) => a.isDefault) ||
    savedAddresses[0] ||
    null

  const orderSuccessDestination = session?.user?.role === "CUSTOMER" ? "/customer/orders" : "/orders"

  const pickupPoints = Array.isArray(pickupPointsData) ? pickupPointsData : []
  const activeSelectedPoint = pickupPoints.find((p) => p.id === selectedPointId) || pickupPoints[0] || null
  const selectedPointSlots = activeSelectedPoint?.slots || []

  const customerName = session?.user?.name || session?.user?.email || "Customer"

  const pricing = calculateOrderPricing(
    items.map((i) => ({ price: i.price, quantity: i.quantity }))
  )

  // If Community Pickup Point is selected, waive delivery fee (100% free eco pickup)
  const deliveryCharge = deliveryMode === "PICKUP" ? 0 : pricing.deliveryFee
  const grandTotal = deliveryMode === "PICKUP" ? total : pricing.grandTotal

  const hasPausedProducerItem = items.some(
    (item) => typeof item.farmer === "object" && item.farmer?.availability === "NOT_ACCEPTING_ORDERS"
  )
  const hasAwayProducerItem = items.some(
    (item) => typeof item.farmer === "object" && item.farmer?.availability === "TEMPORARILY_AWAY"
  )
  const hasOutOfStockItem = items.some((item) => item.stock <= 0 || item.stock < item.quantity)
  const checkoutBlockedReason = hasPausedProducerItem
    ? "One or more items belong to a producer currently not accepting orders. Remove those items to proceed."
    : hasOutOfStockItem
    ? "One or more items exceed available stock or are out of stock. Update or remove them to proceed."
    : null

  const handleConfirmCheckoutLocation = async (lat: number, lng: number, addressText?: string) => {
    setCheckoutError(null)
    setIsSubmitting(true)

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryType: "HOME_DELIVERY",
          deliveryLat: lat,
          deliveryLng: lng,
          deliveryAddress: addressText || null,
        }),
      })

      const data = await res.json()

      if (res.ok) {
        clearCart()
        router.push(orderSuccessDestination)
      } else {
        setCheckoutError(data.error || "Checkout failed. Please check your delivery location and try again.")
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An unexpected error occurred during checkout."
      setCheckoutError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handlePickupCheckout = async () => {
    const pointId = selectedPointId || activeSelectedPoint?.id
    if (!pointId) {
      setCheckoutError("Please select a Community Pickup Point.")
      return
    }

    const slotId = selectedSlotId || selectedPointSlots[0]?.id
    if (!slotId) {
      setCheckoutError("Please select an available pickup time slot.")
      return
    }

    setCheckoutError(null)
    setIsSubmitting(true)

    try {
      const res = await fetch("/api/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          deliveryType: "PICKUP_POINT",
          pickupPointId: pointId,
          pickupSlotId: slotId,
        }),
      })

      const data = await res.json()

      if (res.ok) {
        clearCart()
        router.push(orderSuccessDestination)
      } else {
        setCheckoutError(data.error || "Pickup point checkout failed. Please try again.")
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : "An unexpected error occurred during checkout."
      setCheckoutError(message)
    } finally {
      setIsSubmitting(false)
    }
  }

  if (!session?.user) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16 text-center">
        <div className="mb-6 rounded-full bg-emerald-50 p-6">
          <ShoppingBag className="h-12 w-12 text-emerald-700" />
        </div>
        <h1 className="text-2xl font-bold max-w-md">{t("Please sign in or create an account to continue shopping.")}</h1>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          <Link href="/login?reason=shopping&callbackUrl=%2Fcart">
            <Button className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
              {t("Sign in")}
              <ArrowRight className="h-4 w-4" />
            </Button>
          </Link>
          <Link href="/register?reason=shopping&callbackUrl=%2Fcart">
            <Button variant="outline">{t("Create account")}</Button>
          </Link>
        </div>
      </div>
    )
  }

  if (items.length === 0) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16">
        <div className="mb-6 rounded-full bg-muted p-6">
          <ShoppingBag className="h-12 w-12 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-bold">{t("Your cart is empty")}</h1>
        <p className="mt-2 text-center text-muted-foreground">
          {t("Looks like you haven't added any products yet.")}
        </p>
        <Link href="/marketplace" className="mt-6">
          <Button className="gap-2 bg-emerald-600 hover:bg-emerald-700 text-white">
            {t("Browse Products")}
            <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>
    )
  }

  return (
    <div className="min-h-screen">
      {/* Page Header */}
      <div className="border-b border-[#6B8E23] bg-secondary/30 py-8">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <h1 className="text-3xl font-bold tracking-tight">{t("Shopping Cart")}</h1>
          <p className="mt-2 text-muted-foreground">
            {items.length} {items.length === 1 ? t("item") : t("items")} {t("in your cart")}
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
        <div className="grid gap-8 lg:grid-cols-3">
          {/* Left: Cart Items */}
          <div className="lg:col-span-2">
            <div className="space-y-4">
              {items.map((item) => (
                <Card key={item.id} className="border-border">
                  <CardContent className="p-4">
                    <div className="flex gap-4">
                      <div className="relative h-24 w-24 shrink-0 overflow-hidden rounded-lg border border-border bg-muted">
                        <Image
                          src={resolveProductImage(item)}
                          alt={item.name}
                          fill
                          unoptimized
                          onError={(e) => {
                            const img = e.currentTarget as HTMLImageElement
                            const fb = getCategoryFallbackImage(item.category)
                            if (!img.src.endsWith(fb)) {
                              img.src = fb
                            }
                          }}
                          sizes="96px"
                          className="object-cover"
                        />
                      </div>
                      <div className="flex flex-1 flex-col justify-between">
                        <div>
                          <div className="flex items-start justify-between">
                            <div>
                              <h3 className="font-semibold text-foreground">{item.name}</h3>
                              <p className="text-sm text-muted-foreground">
                                {typeof item.farmer === "string"
                                  ? item.farmer
                                  : (item.farmer?.farmName ?? item.farmer?.name ?? item.farmer_name ?? "")}
                              </p>
                              <p className="mt-1 text-sm font-medium text-emerald-600">
                                ₹{item.price} / {item.unit ?? "kg"}
                              </p>
                              {typeof item.farmer === "object" && item.farmer?.availability === "TEMPORARILY_AWAY" && (
                                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-amber-200 bg-amber-50 px-2 py-0.5 text-[11px] font-medium text-amber-800">
                                  <Clock className="h-3 w-3 shrink-0 text-amber-600" />
                                   {t("Producer temporarily away — order accepted, delivery may be delayed (no guaranteed dispatch time).")} </p>
                              )}
                              {typeof item.farmer === "object" && item.farmer?.availability === "NOT_ACCEPTING_ORDERS" && (
                                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-800">
                                  <AlertTriangle className="h-3 w-3 shrink-0 text-rose-600" />
                                   {t("Producer is not accepting orders right now — remove to checkout.")} </p>
                              )}
                              {(item.stock <= 0 || item.stock < item.quantity) && (
                                <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md border border-rose-200 bg-rose-50 px-2 py-0.5 text-[11px] font-medium text-rose-800">
                                  <AlertTriangle className="h-3 w-3 shrink-0 text-rose-600" />
                                  {item.stock <= 0 ? t("Currently out of stock — remove to checkout.") : `Only ${item.stock} available in stock.`}
                                </p>
                              )}
                            </div>
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-8 w-8 text-muted-foreground hover:text-destructive"
                              onClick={() => removeFromCart(item.cartItemId)}
                            >
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          </div>
                        </div>
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => updateQuantity(item.cartItemId, item.quantity - 1)}
                            >
                              <Minus className="h-4 w-4" />
                            </Button>
                            <span className="w-8 text-center font-medium">{item.quantity}</span>
                            <Button
                              variant="outline"
                              size="icon"
                              className="h-8 w-8"
                              onClick={() => updateQuantity(item.cartItemId, item.quantity + 1)}
                            >
                              <Plus className="h-4 w-4" />
                            </Button>
                          </div>
                          <p className="font-bold text-foreground text-lg">₹{item.price * item.quantity}</p>
                        </div>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          </div>

          {/* Right: Order Summary & Delivery Mode Selector */}
          <div>
            <Card className="sticky top-24 overflow-hidden border border-emerald-600/40">
              {/* Header */}
              <div className="bg-emerald-600 px-5 py-3">
                <h2 className="text-base font-bold text-white tracking-wide">{t("Order Summary")}</h2>
              </div>

              <CardContent className="p-5 space-y-4">
                {/* Customer Info */}
                <div className="rounded-lg border border-border bg-muted/40 px-4 py-3 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                    <User className="h-3.5 w-3.5" />
                    {t("Ordering For")}
                  </div>
                  <p className="font-bold text-foreground text-base">{customerName}</p>
                  {session?.user?.email && session.user.email !== customerName && (
                    <p className="text-xs text-muted-foreground">{session.user.email}</p>
                  )}
                </div>

                {/* Delivery Mode Toggle (Home Delivery vs Community Pickup Point) */}
                <div className="space-y-2">
                  <Label className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
                    {t("Delivery Method")} </Label>
                  <div className="grid grid-cols-2 gap-2 p-1 bg-muted/50 rounded-lg border border-border text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => {
                        setDeliveryMode("HOME")
                        setShowLocationPicker(false)
                      }}
                      className={`py-2 px-2 rounded-md flex flex-col items-center justify-center gap-1 transition-all ${
                        deliveryMode === "HOME"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Truck className="h-4 w-4 text-emerald-600" />
                      <span>{t("Home Delivery")}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setDeliveryMode("PICKUP")
                        setShowLocationPicker(true)
                      }}
                      className={`py-2 px-2 rounded-md flex flex-col items-center justify-center gap-1 transition-all ${
                        deliveryMode === "PICKUP"
                          ? "bg-background text-foreground shadow-sm"
                          : "text-muted-foreground hover:text-foreground"
                      }`}
                    >
                      <Building className="h-4 w-4 text-emerald-600" />
                      <span>{t("Smart Pickup Point")}</span>
                    </button>
                  </div>
                </div>

                {/* Price Breakdown */}
                <div className="border-t border-border pt-3 space-y-2">
                  <div className="flex justify-between text-sm">
                    <span className="text-muted-foreground">
                      {t("Subtotal")} ({items.reduce((s, i) => s + i.quantity, 0)} {t("items")})
                    </span>
                    <span className="font-medium">₹{total.toFixed(2)}</span>
                  </div>

                  <div className="flex justify-between text-sm items-center">
                    <span className="text-muted-foreground">{t("Delivery Charge")}</span>
                    {deliveryMode === "PICKUP" ? (
                      <span className="font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950 px-2 py-0.5 rounded text-xs">
                        {t("FREE (Smart Pickup)")} </span>
                    ) : deliveryCharge === 0 ? (
                      <span className="font-medium text-emerald-600">{t("FREE")}</span>
                    ) : (
                      <span className="font-medium">₹{deliveryCharge}</span>
                    )}
                  </div>

                  {deliveryMode === "HOME" && !pricing.qualifiesForFreeDelivery && (
                    <p className="text-xs text-emerald-700 bg-emerald-50 dark:bg-emerald-950/40 rounded px-2 py-1">
                      💡 {t("Add")} ₹{pricing.amountNeededForFreeDelivery.toFixed(2)} {t("more for FREE delivery, or switch to Community Pickup Point!")}
                    </p>
                  )}
                </div>

                {/* Grand Total */}
                <div className="rounded-lg bg-emerald-600 px-4 py-3 flex items-center justify-between">
                  <div>
                    <p className="text-xs text-white/80 font-medium uppercase tracking-wide">{t("Total Amount")}</p>
                    <p className="text-xs text-white/60">{t("Inclusive of all charges")}</p>
                  </div>
                  <p className="text-2xl font-bold text-white">₹{grandTotal.toFixed(2)}</p>
                </div>

                {/* Eco Badge */}
                <div className="rounded-lg bg-emerald-50 dark:bg-emerald-950/30 border border-emerald-300 dark:border-emerald-800 p-3 text-xs text-emerald-800 dark:text-emerald-300 flex gap-2">
                  <span className="text-base shrink-0">🌱</span>
                  <span>
                    {deliveryMode === "PICKUP"
                      ? t("Zero Emission Pickup — Picking up at a community hub eliminates individual dispatch trips.")
                      : t("Eco Delivery — grouped local delivery reduces fuel consumption and carbon emissions.")}
                  </span>
                </div>

                {/* Checkout Block / Away Warnings */}
                {hasAwayProducerItem && !checkoutBlockedReason && (
                  <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900 flex items-start gap-2">
                    <Clock className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
                    <span>
                      {t("Note: A producer in your cart is temporarily away. Your order will still be placed, but fulfillment and delivery may be delayed with no guaranteed dispatch time.")} </span>
                  </div>
                )}

                {checkoutBlockedReason && (
                  <div className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-xs font-medium text-rose-800 flex items-start gap-2">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600 mt-0.5" />
                    <span>{checkoutBlockedReason}</span>
                  </div>
                )}

                {/* Error Banner */}
                {checkoutError && (
                  <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs font-medium text-red-700 dark:border-red-900 dark:bg-red-950/30 dark:text-red-300">
                    {checkoutError}
                  </div>
                )}

                {/* Checkout Flows */}
                {deliveryMode === "PICKUP" ? (
                  /* Community Pickup Point Selection */
                  <div className="space-y-3 border-t border-border pt-3">
                    <div>
                      <Label className="text-xs font-semibold flex items-center gap-1.5 mb-1 text-foreground">
                        <Building className="h-3.5 w-3.5 text-emerald-600" /> {t("Select Community Collection Hub:")} </Label>
                      <select
                        value={selectedPointId || activeSelectedPoint?.id || ""}
                        onChange={(e) => {
                          const pId = parseInt(e.target.value)
                          setSelectedPointId(pId)
                          const pt = pickupPoints.find((p) => p.id === pId)
                          setSelectedSlotId(pt?.slots[0]?.id || null)
                        }}
                        className="w-full h-9 text-xs rounded-md border border-border bg-background px-2 font-medium"
                      >
                        {pickupPoints.map((pt) => (
                          <option key={pt.id} value={pt.id}>
                            {pt.name} - {pt.address}
                          </option>
                        ))}
                      </select>
                    </div>

                    {activeSelectedPoint && (
                      <div className="p-2.5 rounded-lg bg-muted/40 border border-border text-xs space-y-1">
                        <div className="text-muted-foreground flex items-center gap-1">
                          <MapPin className="h-3 w-3 text-emerald-600" />
                          <span>{activeSelectedPoint.address}</span>
                        </div>
                        <div className="text-muted-foreground flex items-center gap-1">
                          <Clock className="h-3 w-3" />
                          <span>{t("Hours:")} {activeSelectedPoint.operatingHours}</span>
                        </div>
                      </div>
                    )}

                    <div>
                      <Label className="text-xs font-semibold flex items-center gap-1.5 mb-1 text-foreground">
                        <Clock className="h-3.5 w-3.5 text-emerald-600" /> {t("Select Collection Time Window:")} </Label>
                      <select
                        value={selectedSlotId || selectedPointSlots[0]?.id || ""}
                        onChange={(e) => setSelectedSlotId(parseInt(e.target.value))}
                        className="w-full h-9 text-xs rounded-md border border-border bg-background px-2 font-medium"
                      >
                        {selectedPointSlots.map((slot) => (
                          <option key={slot.id} value={slot.id} disabled={slot.isFull}>
                            {slot.startTime} - {slot.endTime} ({slot.remainingCapacity}  {t("of")} {slot.capacity}  {t("spots left)")} {slot.isFull ? t("[FULL]") : ""}
                          </option>
                        ))}
                      </select>
                    </div>

                    <Button
                      onClick={handlePickupCheckout}
                      disabled={isSubmitting || selectedPointSlots.length === 0 || Boolean(checkoutBlockedReason)}
                      className="w-full bg-emerald-600 hover:bg-emerald-700 text-white font-bold py-5 text-sm gap-2"
                    >
                      {isSubmitting ? t("Placing Pickup Order...") : t("Confirm Community Pickup & Place Order")}
                      <ArrowRight className="h-4 w-4" />
                    </Button>
                  </div>
                ) : (
                  /* Home Delivery Flow */
                  <div className="space-y-3 border-t border-border pt-3">
                    {savedAddresses.length > 0 && (
                      <div className="space-y-2">
                        <div className="flex items-center justify-between">
                          <Label htmlFor="saved-checkout-addr" className="text-xs font-semibold text-foreground">
                            {t("Saved Delivery Address")} </Label>
                          <Link href="/customer/addresses" className="text-[11px] font-semibold text-emerald-700 hover:underline">
                            {t("Manage")} </Link>
                        </div>
                        <select
                          id="saved-checkout-addr"
                          value={activeSavedAddress?.id || ""}
                          onChange={(e) => setSelectedAddressId(Number(e.target.value))}
                          className="w-full h-9 text-xs rounded-md border border-border bg-background px-2 font-medium"
                        >
                          {savedAddresses.map((addr) => (
                            <option key={addr.id} value={addr.id}>
                              {addr.label} — {addr.fullName} ({addr.formattedAddress.slice(0, 45)}...)
                            </option>
                          ))}
                        </select>
                        {activeSavedAddress && (
                          <div className="rounded-lg border border-border bg-muted/40 p-2.5 text-xs space-y-1">
                            <p className="font-semibold text-foreground">
                              {activeSavedAddress.fullName} · {activeSavedAddress.phone}
                            </p>
                            <p className="text-muted-foreground">{activeSavedAddress.formattedAddress}</p>
                            {activeSavedAddress.lat !== null && activeSavedAddress.lng !== null ? (
                              <Button
                                type="button"
                                disabled={isSubmitting || Boolean(checkoutBlockedReason)}
                                onClick={() =>
                                  handleConfirmCheckoutLocation(
                                    activeSavedAddress.lat!,
                                    activeSavedAddress.lng!,
                                    `${activeSavedAddress.fullName} (${activeSavedAddress.phone}) — ${activeSavedAddress.formattedAddress}`
                                  )
                                }
                                className="mt-2 w-full bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold py-2"
                              >
                                {isSubmitting ? t("Placing Order...") : t("Deliver to This Address & Place Order")}
                              </Button>
                            ) : (
                              <p className="text-[11px] text-amber-700 pt-1">
                                {t("Pin delivery coordinates on the map below to complete checkout.")} </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    {!showLocationPicker ? (
                      <Button
                        disabled={Boolean(checkoutBlockedReason)}
                        className="w-full bg-emerald-600 hover:bg-emerald-700 text-white gap-2 text-sm py-5 font-bold"
                        onClick={() => setShowLocationPicker(true)}
                      >
                        {savedAddresses.length > 0 ? t("Or Pin Different Delivery Location") : t("Proceed to Home Delivery Checkout")}
                        <ArrowRight className="h-4 w-4" />
                      </Button>
                    ) : (
                      <div className="space-y-3 border-t border-emerald-600 pt-4">
                        <h3 className="text-sm font-semibold text-foreground flex items-center gap-2">
                          <MapPin className="h-4 w-4 text-emerald-600" />
                          {t("Confirm Delivery Location Pin")}
                        </h3>
                        <LocationPicker
                          initialLat={activeSavedAddress?.lat ?? undefined}
                          initialLng={activeSavedAddress?.lng ?? undefined}
                          initialAddress={activeSavedAddress?.formattedAddress}
                          onConfirmLocation={handleConfirmCheckoutLocation}
                          confirmButtonText={isSubmitting ? t("Placing Order...") : t("Confirm Pin & Place Order")}
                        />
                        <Button variant="ghost" className="w-full text-xs" onClick={() => setShowLocationPicker(false)}>
                          {t("Cancel Checkout")}
                        </Button>
                      </div>
                    )}
                  </div>
                )}

                <div className="flex items-center gap-2 text-xs text-muted-foreground justify-center pt-2">
                  <ShieldCheck className="h-4 w-4 text-emerald-600" />
                  {t("Safe & Secure DirectRoots Checkout")}
                </div>

                <Link href="/marketplace">
                  <Button variant="ghost" className="w-full text-sm">
                    ← {t("Continue Shopping")}
                  </Button>
                </Link>
              </CardContent>
            </Card>
          </div>
        </div>
      </div>
    </div>
  )
}
