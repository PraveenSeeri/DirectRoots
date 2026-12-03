"use client"

import { use } from "react"
import Link from "next/link"
import useSWR from "swr"
import {
  ArrowLeft,
  CheckCircle2,
  Clock,
  MapPin,
  Package,
  Truck,
  XCircle,
  Loader2,
  AlertCircle,
  Info,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/LanguageContext"

interface TrackResponse {
  order: {
    id: number
    total: number
    itemsSubtotal: number
    deliveryFee: number
    status: string
    deliveryType: string
    deliveryAddress: string | null
    createdAt: string
    updatedAt: string
    pickupPoint?: {
      name: string
      address: string
      landmark: string | null
      operatingHours: string
      contactPhone: string | null
    } | null
    pickupSlot?: { startTime: string; endTime: string } | null
    payments: Array<{ status: string; provider: string; amountPaise: number; refundReference?: string | null }>
    items: Array<{
      id: number
      quantity: number
      priceAtPurchase: number
      lineTotal: number
      product: { id: number; name: string; unit: string; farmer: { name: string; location: string } } | null
    }>
  }
  timeline: Array<{
    key: string
    label: string
    description: string
    completed: boolean
    current: boolean
  }>
}

const fetcher = async (url: string) => {
  const res = await fetch(url)
  if (!res.ok) {
    const body = await res.json().catch(() => ({}))
    throw new Error(body.error || "Unable to load tracking information.")
  }
  return res.json()
}

export default function CustomerOrderTrackPage({ params }: { params: Promise<{ id: string }> }) {
  const { t, locale } = useLanguage()
  const { id } = use(params)
  const { data, error, isLoading } = useSWR<TrackResponse>(`/api/customer/orders/${id}`, fetcher, {
    refreshInterval: 30000,
  })

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading order status...")} </div>
    )
  }

  if (error || !data) {
    return (
      <Card className="border-rose-200 bg-white">
        <CardContent className="p-8 text-center space-y-3">
          <AlertCircle className="mx-auto h-9 w-9 text-rose-500" />
          <h1 className="text-lg font-bold text-[#1D2816]">{t("Tracking unavailable")}</h1>
          <p className="text-sm text-[#5e6b54]">
            {error instanceof Error ? error.message : t("Order could not be found.")}
          </p>
          <Link href="/customer/orders">
            <Button variant="outline" className="gap-2">
              <ArrowLeft className="h-4 w-4" /> {t("Back to My Orders")} </Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const { order, timeline } = data
  const isCancelled = order.status === "CANCELLED"

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <Link
            href="/customer/orders"
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#6B8E23] hover:underline mb-2"
          >
            <ArrowLeft className="h-3.5 w-3.5" /> {t("Back to My Orders")} </Link>
          <h1 className="text-2xl font-bold text-[#1D2816]">{t("Track Order #")}{order.id}</h1>
          <p className="text-xs text-[#5e6b54]">
            {t("Placed on")} {new Date(order.createdAt).toLocaleString(locale)} {t("· Last updated")}{" "}
            {new Date(order.updatedAt).toLocaleString(locale)}
          </p>
        </div>
        <span
          className={cn(
            "rounded-full px-3 py-1 text-xs font-bold",
            isCancelled ? "bg-rose-100 text-rose-800" : "bg-[#eaf3e9] text-[#354024]"
          )}
        >
          {order.status.replace(/_/g, " ")}
        </span>
      </div>

      {/* Honest status disclaimer (no fabricated GPS) */}
      <div className="flex items-start gap-2.5 rounded-2xl border border-[#E5D7C4] bg-white p-4 text-xs text-[#5e6b54]">
        <Info className="h-4 w-4 shrink-0 text-[#6B8E23] mt-0.5" />
        <p>
          {t("Live GPS telemetry is not enabled on this order. Below is the authoritative producer & fulfillment lifecycle directly from DirectRoots order records.")} </p>
      </div>

      {isCancelled ? (
        <Card className="border-rose-200 bg-rose-50/70">
          <CardContent className="p-6 flex items-start gap-3">
            <XCircle className="h-6 w-6 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <h2 className="font-bold text-rose-900">{t("This order was cancelled")}</h2>
              <p className="text-sm text-rose-800">
                {t("Stock was restored to the farm. Check")}{" "}
                <Link href="/customer/payments" className="underline font-semibold">
                  {t("Payments & Refunds")} </Link>{" "}
                {t("if an online payment was captured prior to cancellation.")} </p>
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className="border-[#E5D7C4] bg-white">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2 text-[#1D2816]">
              <Truck className="h-5 w-5 text-[#6B8E23]" /> {t("Fulfillment Progress")} </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            {timeline.map((step, idx) => (
              <div key={step.key} className="flex gap-4">
                <div className="flex flex-col items-center">
                  <div
                    className={cn(
                      "flex h-9 w-9 items-center justify-center rounded-full border-2",
                      step.completed
                        ? "border-[#6B8E23] bg-[#6B8E23] text-white"
                        : "border-[#E5D7C4] bg-[#F8F5F0] text-[#8a947d]"
                    )}
                  >
                    {step.completed ? <CheckCircle2 className="h-5 w-5" /> : <Clock className="h-4 w-4" />}
                  </div>
                  {idx < timeline.length - 1 && (
                    <div
                      className={cn(
                        "w-0.5 flex-1 my-1 min-h-6",
                        step.completed && timeline[idx + 1]?.completed ? "bg-[#6B8E23]" : "bg-[#E5D7C4]"
                      )}
                    />
                  )}
                </div>
                <div className="pb-2">
                  <p className={cn("font-semibold text-sm", step.current ? "text-[#6B8E23]" : "text-[#1D2816]")}>
                    {step.label}
                    {step.current && (
                      <span className="ml-2 rounded-full bg-[#eaf3e9] px-2 py-0.5 text-[10px] font-bold text-[#354024]">
                         {t("CURRENT STATUS")} </span>
                    )}
                  </p>
                  <p className="text-xs text-[#5e6b54] mt-0.5">{step.description}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      )}

      {/* Delivery Destination & Items */}
      <div className="grid gap-4 md:grid-cols-2">
        <Card className="border-[#E5D7C4] bg-white">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-[#354024] flex items-center gap-2">
              <MapPin className="h-4 w-4 text-[#6B8E23]" />
              {order.deliveryType === "PICKUP_POINT" ? t("Community Pickup Hub") : t("Delivery Destination")}
            </CardTitle>
          </CardHeader>
          <CardContent className="text-xs text-[#5e6b54] space-y-1.5">
            {order.deliveryType === "PICKUP_POINT" && order.pickupPoint ? (
              <>
                <p className="font-semibold text-[#1D2816] text-sm">{order.pickupPoint.name}</p>
                <p>{order.pickupPoint.address}</p>
                {order.pickupPoint.landmark && <p>{t("Landmark:")} {order.pickupPoint.landmark}</p>}
                <p>{t("Hours:")} {order.pickupPoint.operatingHours}</p>
                {order.pickupSlot && (
                  <p className="font-semibold text-[#6B8E23]">
                    {t("Slot:")} {order.pickupSlot.startTime} – {order.pickupSlot.endTime}
                  </p>
                )}
              </>
            ) : (
              <p className="text-sm text-[#1D2816]">
                {order.deliveryAddress || "Saved delivery coordinates applied at checkout."}
              </p>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] bg-white">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-[#354024] flex items-center gap-2">
              <Package className="h-4 w-4 text-[#6B8E23]" /> {t("Items in Order (")}{order.items.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {order.items.map((item) => (
              <div key={item.id} className="flex justify-between gap-2 border-b border-[#F0EAE0] pb-1.5 last:border-0">
                <div>
                  <p className="font-medium text-[#1D2816]">
                    {item.product?.name || `Item #${item.id}`} × {item.quantity}
                  </p>
                  <p className="text-[#5e6b54]">
                    {item.product?.farmer.name} ({item.product?.farmer.location})
                  </p>
                </div>
                <span className="font-bold text-[#354024]">₹{item.lineTotal.toFixed(2)}</span>
              </div>
            ))}
            <div className="flex justify-between pt-2 font-bold text-sm text-[#354024]">
              <span>{t("Order Total")}</span>
              <span>₹{order.total.toFixed(2)}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
