"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import { Package, ChefHat, ArrowRight, Loader2, CheckCircle2, IndianRupee, User, XCircle, AlertTriangle, AlertCircle, Star, X, Building, Truck } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { useLanguage } from "@/lib/LanguageContext"
import { cn } from "@/lib/utils"
import { ErrorBoundary } from "@/components/error-boundary"
import { toast } from "sonner"

type OrderPayment = {
  id: number
  provider: string
  status: string
  amountPaise: number
  createdAt: string
}

type OrderFarmer = {
  id: number
  name: string
  farmName: string | null
  profileImage: string | null
}

type OrderProduct = {
  id: number
  name: string
  imageUrl: string | null
  farmer: OrderFarmer | null
}

type OrderItem = {
  id: number
  quantity: number
  price: number
  status: string
  product: OrderProduct | null
}

type CustomerOrder = {
  id: number
  total: number
  status: string
  createdAt: string
  deliveryType?: string
  pickupPoint?: {
    id: number
    name: string
    address: string
    operatingHours?: string
    contactPhone?: string | null
  } | null
  pickupSlot?: {
    id: number
    startTime: string
    endTime: string
  } | null
  payments: OrderPayment[]
  items: OrderItem[]
}
type FarmerOrderGroup = {
  farmer: OrderFarmer | null
  items: OrderItem[]
  status: string
}
type RazorpaySuccessResponse = {
  razorpay_payment_id: string
  razorpay_order_id: string
  razorpay_signature: string
}

type RazorpayFailureResponse = {
  error?: {
    description?: string
  }
}

type RazorpayCheckoutOptions = {
  key: string
  amount: number
  currency: string
  name: string
  description: string
  order_id: string
  prefill: {
    name: string
    email: string
  }
  theme: {
    color: string
  }
  handler: (response: RazorpaySuccessResponse) => void | Promise<void>
}

type RazorpayCheckoutInstance = {
  on: (
    event: "payment.failed",
    callback: (response: RazorpayFailureResponse) => void
  ) => void
  open: () => void
}

type RazorpayConstructor = new (
  options: RazorpayCheckoutOptions
) => RazorpayCheckoutInstance

declare global {
  interface Window {
    Razorpay?: RazorpayConstructor
  }
}
const statusConfig: Record<string, { label: string; color: string }> = {
  PENDING:          { label: "Order Placed",      color: "text-[#6B8E23]" },
  PREPARING:        { label: "Preparing",          color: "text-foreground" },
  OUT_FOR_DELIVERY: { label: "Out for Delivery",   color: "text-[#354024]" },
  DELIVERED:        { label: "Delivered",          color: "text-[#354024]" },
  CANCELLED:        { label: "Cancelled",          color: "text-red-600" },
}

const statusSteps = ["PENDING", "PREPARING", "OUT_FOR_DELIVERY", "DELIVERED"]

const fetcher = (url: string) => fetch(url).then((res) => {
  if (!res.ok) throw new Error("Failed to fetch")
  return res.json()
})

function getPaymentDisplay(order: CustomerOrder) {
  if (order.status === "CANCELLED") {
    const hasRefunded = order.payments?.some((p) => p.status === "REFUNDED")
    const hasProcessing = order.payments?.some((p) => p.status === "REFUND_PROCESSING")
    const hasPendingRefund = order.payments?.some((p) => p.status === "REFUND_PENDING")
    if (hasRefunded) return { label: "Refund Processed via Razorpay", isPaid: true }
    if (hasProcessing) return { label: "Refund In Flight", isPaid: true }
    if (hasPendingRefund) return { label: "Refund Queued (REFUND_PENDING)", isPaid: true }
    return { label: "Order Cancelled (No Charge)", isPaid: false }
  }

  const payments = Array.isArray(order.payments) ? order.payments : []

  const latestPayment = [...payments].sort(
    (a, b) =>
      new Date(b.createdAt || 0).getTime() -
      new Date(a.createdAt || 0).getTime()
  )[0]

  switch (latestPayment?.status) {
    case "REFUNDED":
      return { label: "Refund Processed", isPaid: true }
    case "REFUND_PROCESSING":
      return { label: "Refund In Flight", isPaid: true }
    case "REFUND_PENDING":
      return { label: "Refund Queued", isPaid: true }
    case "COD_PENDING":
      return { label: "Amount Due", isPaid: false }
    case "AUTHORIZED":
      return { label: "Payment Verification Pending", isPaid: false }
    case "CAPTURED":
      return { label: "Amount Paid", isPaid: true }
    case "FAILED":
      return { label: "Payment Failed", isPaid: false }
    default:
      return { label: "Payment Pending", isPaid: false }
  }
}
export default function OrdersPage() {
  const { t, locale } = useLanguage()
  const { data: session } = useSession()
  const { data, error, isLoading, mutate } = useSWR("/api/orders", fetcher, {
    revalidateOnFocus: true,
  })

  const orders: CustomerOrder[] = Array.isArray(data) ? data : []
  const [paymentNotice, setPaymentNotice] = useState("")
  const [cancellingOrder, setCancellingOrder] = useState<CustomerOrder | null>(null)
  const [isSubmittingCancel, setIsSubmittingCancel] = useState(false)
  const [cancelError, setCancelError] = useState("")

  const handleConfirmCancel = async () => {
    if (!cancellingOrder || isSubmittingCancel) return
    setIsSubmittingCancel(true)
    setCancelError("")
    try {
      const res = await fetch(`/api/orders/${cancellingOrder.id}/cancel`, {
        method: "POST",
      })
      const result = await res.json()
      if (res.ok) {
        toast.success(result.message || "Order successfully cancelled.")
        setCancellingOrder(null)
        await mutate()
      } else {
        setCancelError(result.error || "Failed to cancel order.")
        toast.error(result.error || "Failed to cancel order.")
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Network error cancelling order."
      setCancelError(msg)
      toast.error(msg)
    } finally {
      setIsSubmittingCancel(false)
    }
  }
  const payOnline = async (orderId: number) => {
    setPaymentNotice("")
    try {
      const init = await fetch("/api/payments/razorpay/order", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }) }).then(r => r.json())
      if (!init.razorpayOrderId) throw new Error(init.error || "Unable to start online payment.")
      const scriptId = "razorpay-checkout-script"
      if (!document.getElementById(scriptId)) { await new Promise<void>((resolve, reject) => { const script = document.createElement("script"); script.id = scriptId; script.src = "https://checkout.razorpay.com/v1/checkout.js"; script.onload = () => resolve(); script.onerror = () => reject(new Error("Could not load Razorpay checkout.")); document.body.appendChild(script) }) }
      const RazorpayCtor = window.Razorpay
      if (!RazorpayCtor) throw new Error("Razorpay checkout is unavailable.")
      const checkout = new RazorpayCtor({ key: init.keyId, amount: init.amount, currency: init.currency, name: "DirectRoots", description: `Order #${orderId}`, order_id: init.razorpayOrderId, prefill: { name: session?.user?.name || "", email: session?.user?.email || "" }, theme: { color: "#204632" }, handler: async (response: RazorpaySuccessResponse) => { const verified = await fetch("/api/payments/razorpay/verify", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(response) }).then(r => r.json()); setPaymentNotice(verified.message || verified.error || "Payment response received. Awaiting provider confirmation."); await mutate() } })
      checkout.on("payment.failed", (response: RazorpayFailureResponse) => setPaymentNotice(response.error?.description || "Payment failed. You can retry or choose Cash on Delivery."))
      checkout.open()
    } catch (e) { setPaymentNotice(e instanceof Error ? e.message : "Payment could not be started.") }
  }
  const chooseCod = async (orderId: number) => { const r = await fetch("/api/payments/cod", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ orderId }) }); const d = await r.json(); setPaymentNotice(d.error || "Cash on Delivery selected."); if (r.ok) await mutate() }

  const customerName = session?.user?.name || session?.user?.email || "Customer"

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center space-y-4">
        <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
        <p className="text-muted-foreground animate-pulse">{t("Loading your orders...")}</p>
      </div>
    )
  }

  if (error || (!isLoading && orders.length === 0)) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center px-4 py-16">
        <div className="mb-6 rounded-full bg-muted p-6">
          <Package className="h-12 w-12 text-muted-foreground" />
        </div>
        <h1 className="text-2xl font-bold">{error ? t("Failed to load orders") : t("No orders yet")}</h1>
        {!error && <p className="mt-2 text-center text-muted-foreground">{t("Start shopping to place your first order!")}</p>}
        <Link href="/marketplace" className="mt-6">
          <Button className="gap-2">{t("Browse Products")} <ArrowRight className="h-4 w-4" /></Button>
        </Link>
      </div>
    )
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen">
        {/* Header */}
        <div className="border-b border-[#6B8E23] bg-secondary/30 py-8">
          <div className="mx-auto max-w-7xl px-4 lg:px-8">
            <h1 className="text-3xl font-bold tracking-tight">{t("Your Orders")}</h1>
            <p className="mt-2 text-muted-foreground">{t("Track and manage your orders")}</p>
          </div>
        </div>

        {/* Customer Info Banner */}
        <div className="bg-[#6B8E23]/10 border-b border-[#6B8E23]/30">
          <div className="mx-auto max-w-7xl px-4 py-4 lg:px-8">
            <div className="flex flex-wrap items-center gap-6">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#6B8E23] text-white">
                  <User className="h-5 w-5" />
                </div>
                <div>
                  <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">{t("Customer")}</p>
                  <p className="font-semibold text-foreground text-lg">{customerName}</p>
                </div>
              </div>
              <div className="h-10 w-px bg-[#6B8E23]/30 hidden sm:block" />
              <div>
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">{t("Total Orders")}</p>
                <p className="font-semibold text-foreground text-lg">{orders.length}</p>
              </div>
              <div className="h-10 w-px bg-[#6B8E23]/30 hidden sm:block" />
              <div>
                <p className="text-xs text-muted-foreground font-medium uppercase tracking-wide">{t("Total Order Value")}</p>
                <p className="font-semibold text-[#6B8E23] text-lg">
                  â‚¹{orders.reduce((sum: number, o: CustomerOrder) => sum + (o.total || 0), 0).toFixed(2)}
                </p>
              </div>
            </div>
          </div>
        </div>

        <div className="mx-auto max-w-7xl px-4 py-8 lg:px-8">
          {paymentNotice && <div className="mb-5 rounded-xl border border-[#6B8E23]/30 bg-[#6B8E23]/10 p-4 text-sm">{paymentNotice}</div>}
          <div className="space-y-6">
            {orders.map((order: CustomerOrder) => (
              <Card key={order.id} className="overflow-hidden">
                <CardHeader className="pb-4 bg-card">
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div>
                      <CardTitle className="text-lg flex items-center gap-2">
                        <CheckCircle2 className="h-5 w-5 text-[#6B8E23]" />
                        ORD-{String(order.id).padStart(3, "0")}
                      </CardTitle>
                      <p className="mt-1 text-sm text-muted-foreground">
                        {t("Placed on")} {new Date(order.createdAt).toLocaleDateString(locale, {
                          weekday: "long", year: "numeric", month: "long", day: "numeric",
                        })}
                      </p>
                      {/* Customer Name on Order */}
                      <div className="mt-2 flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-2 rounded-md bg-[#6B8E23]/10 px-3 py-1.5 w-fit">
                          <User className="h-3.5 w-3.5 text-[#6B8E23]" />
                          <span className="text-xs font-semibold text-[#6B8E23]">{customerName}</span>
                        </div>
                        {order.deliveryType === "PICKUP_POINT" && order.pickupPoint ? (
                          <div className="flex items-center gap-1.5 rounded-md bg-emerald-600/10 px-3 py-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300 border border-emerald-600/20">
                            <Building className="h-3.5 w-3.5" />
                            <span>
                               {t("Pickup:")} {order.pickupPoint.name}
                              {order.pickupSlot ? ` (${order.pickupSlot.startTime} - ${order.pickupSlot.endTime})` : ""}
                            </span>
                          </div>
                        ) : (
                          <div className="flex items-center gap-1.5 rounded-md bg-sky-600/10 px-3 py-1.5 text-xs font-semibold text-sky-800 dark:text-sky-300 border border-sky-600/20">
                            <Truck className="h-3.5 w-3.5" />
                            <span>{t("Direct Home Delivery")}</span>
                          </div>
                        )}
                      </div>

                      {/* Cancel Order Action: Strictly for eligible PENDING orders */}
                      {order.status === "PENDING" && (
                        <div className="mt-3">
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setCancelError("")
                              setCancellingOrder(order)
                            }}
                            disabled={isSubmittingCancel}
                            className="border-red-200 text-red-600 hover:bg-red-50 hover:text-red-700 hover:border-red-300 gap-1.5 text-xs font-semibold h-8"
                          >
                            <XCircle className="h-3.5 w-3.5" />
                            {t("Cancel Order")}
                          </Button>
                        </div>
                      )}
                    </div>

                    {/* Amount / Payment box */}
                    <div className="flex flex-col items-end gap-2">
                      <span className={cn("font-medium text-sm flex items-center gap-1.5", statusConfig[order.status]?.color)}>
                        {order.status === "CANCELLED" ? (
                          <>
                            <XCircle className="h-4 w-4 text-red-600" />
                            {t("Cancelled")}
                          </>
                        ) : (
                          <>
                            ● {t(statusConfig[order.status]?.label || order.status)}
                          </>
                        )}
                      </span>
                      <div className={cn(
                        "rounded-xl px-4 py-2 text-white text-right shadow-md",
                        order.status === "CANCELLED" ? "bg-red-950/80 border border-red-800" : "bg-[#6B8E23]"
                      )}>
                        <p className="text-xs font-medium uppercase tracking-wide opacity-80">
                          {order.status === "CANCELLED"
                            ? (order.payments?.some((p: OrderPayment) => p.status === "REFUNDED")
                                ? "Refund Processed"
                                : order.payments?.some((p: OrderPayment) => p.status === "REFUND_PROCESSING")
                                ? "Refund Processing"
                                : order.payments?.some((p: OrderPayment) => p.status === "REFUND_PENDING")
                                ? "Refund Queued"
                                : "Cancelled — No Charge")
                            : (order.payments?.some((p: OrderPayment) => p.status === "CAPTURED")
                                ? "Paid online"
                                : order.payments?.some((p: OrderPayment) => p.status === "COD_PENDING")
                                ? "Cash on Delivery"
                                : order.payments?.some((p: OrderPayment) => p.status === "AUTHORIZED")
                                ? "Online payment pending confirmation"
                                : "Choose payment method")}
                        </p>
                        <p className="text-2xl font-bold flex items-center justify-end gap-0.5">
                          <IndianRupee className="h-5 w-5 inline" />
                          {Number(order.total).toFixed(2)}
                        </p>
                        <p className="text-[10px] text-white/80">
                          {order.status === "CANCELLED"
                            ? (order.payments?.some((p: OrderPayment) => p.status === "REFUNDED")
                                ? "Funds returned to original payment method"
                                : order.payments?.some((p: OrderPayment) => p.status === "REFUND_PROCESSING")
                                ? "Gateway refund in progress"
                                : order.payments?.some((p: OrderPayment) => p.status === "REFUND_PENDING")
                                ? "Queued for admin refund processing"
                                : "No payment was collected")
                            : (order.payments?.some((p: OrderPayment) => p.status === "CAPTURED")
                                ? "Online payment captured"
                                : order.payments?.some((p: OrderPayment) => p.status === "COD_PENDING")
                                ? "Cash on Delivery selected"
                                : order.payments?.some((p: OrderPayment) => p.status === "AUTHORIZED")
                                ? "Waiting for secure provider confirmation"
                                : "Payment not yet selected")}
                        </p>
                        {order.status !== "CANCELLED" && !order.payments?.some((p: OrderPayment) => p.status === "CAPTURED" || p.status === "COD_PENDING" || p.status === "AUTHORIZED") && order.status !== "DELIVERED" && (
                          <div className="mt-2 flex flex-col gap-2">
                            <button onClick={() => payOnline(order.id)} className="rounded-lg bg-white px-3 py-2 text-xs font-bold text-[#204632]">{t("Pay online")}</button>
                            <button onClick={() => chooseCod(order.id)} className="rounded-lg border border-white/60 px-3 py-2 text-xs font-bold text-white">{t("Cash on Delivery")}</button>
                          </div>
                        )}
                      </div>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-6">
                  {/* Status Display: Cancelled Banner OR 4-Step Delivery Pipeline */}
                  {order.status === "CANCELLED" ? (
                    <div className="rounded-xl border border-red-200 bg-red-50/70 p-4 space-y-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-5 w-5 text-red-600 shrink-0" />
                        <p className="font-semibold text-sm text-red-900">{t("Order Cancelled")}</p>
                      </div>
                      <p className="text-xs text-red-800">
                        {order.payments?.some((p: OrderPayment) => p.status === "REFUNDED")
                          ? t("A full refund was issued through Razorpay to your original payment method.")
                          : order.payments?.some((p: OrderPayment) => p.status === "REFUND_PROCESSING")
                          ? t("Your refund is actively processing with the payment gateway.")
                          : order.payments?.some((p: OrderPayment) => p.status === "REFUND_PENDING")
                          ? t("Your online payment is queued for refund processing (REFUND_PENDING) and will be processed back to your original payment method via the administration team.")
                          : order.payments?.some((p: OrderPayment) => p.status === "COD_PENDING")
                          ? t("Cash on Delivery order cancelled. No payment was collected and no charges were incurred.")
                          : t("Order cancelled. No payment was captured and no charges were incurred.")}
                      </p>
                      <p className="text-[11px] text-red-700/80">
                        {t("Reserved product inventory was automatically restored to the farmers' catalog.")}
                      </p>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      {statusSteps.map((step, index) => {
                        const currentIndex = statusSteps.indexOf(order.status)
                        const isCompleted = index <= currentIndex
                        const isCurrent = index === currentIndex
                        return (
                          <div key={step} className="flex flex-1 flex-col items-center">
                            <div className="flex w-full items-center">
                              {index > 0 && (
                                <div className={cn("h-1 flex-1 rounded-full", index <= currentIndex ? "bg-primary" : "bg-muted")} />
                              )}
                              <div className={cn(
                                "flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-xs font-bold",
                                isCompleted ? "bg-primary text-primary-foreground" : "bg-muted text-muted-foreground",
                                isCurrent && "ring-2 ring-primary ring-offset-2"
                              )}>
                                {index + 1}
                              </div>
                              {index < statusSteps.length - 1 && (
                                <div className={cn("h-1 flex-1 rounded-full", index < currentIndex ? "bg-primary" : "bg-muted")} />
                              )}
                            </div>
                            <span className={cn("mt-2 text-xs text-center", isCurrent ? "font-medium" : "text-muted-foreground")}>
                              {t(statusConfig[step]?.label || step)}
                            </span>
                          </div>
                        )
                      })}
                    </div>
                  )}

                  {/* Items Grouped by Farmer */}
                  <div>
                    <h4 className="mb-3 font-medium">{t("Order Details")}</h4>
                    <div className="space-y-6">
                      {(() => {
                        const farmerGroups = order.items.reduce((acc: Record<string, FarmerOrderGroup>, item: OrderItem) => {
                          const farmerId = item.product?.farmer?.id || "unknown"
                          if (!acc[farmerId]) acc[farmerId] = { farmer: item.product?.farmer ?? null, items: [], status: item.status }
                          acc[farmerId].items.push(item)
                          return acc
                        }, {} as Record<string, FarmerOrderGroup>)

                        return Object.values(farmerGroups).map((group, idx) => (
                          <div key={idx} className="rounded-lg border border-[#6B8E23] bg-card overflow-hidden">
                            {/* Farmer Header */}
                            <div className="flex items-center justify-between border-b border-[#6B8E23] bg-muted/30 px-4 py-3">
                              <div className="flex items-center gap-2">
                                <ChefHat className="h-4 w-4 text-muted-foreground" />
                                <span className="font-semibold text-sm">
                                  {group.farmer?.farmName || "Direct-Roots Farmer"}
                                  {group.farmer?.name && <span className="text-muted-foreground font-normal"> ({group.farmer.name})</span>}
                                </span>
                              </div>
                              <span className={cn("text-xs font-semibold px-2 py-1 rounded-full bg-muted", statusConfig[group.status]?.color)}>
                                {t(statusConfig[group.status]?.label) || group.status}
                              </span>
                            </div>

                            {/* Items */}
                            <div className="divide-y divide-border">
                              {group.items.map((item) => (
                                <div key={item.id} className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3">
                                  <div className="flex items-center gap-4 flex-1">
                                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-md bg-muted text-xs text-muted-foreground">
                                      {item.product?.imageUrl ? (
                                        <Image src={item.product.imageUrl} alt={item.product.name} width={48} height={48} className="rounded-md object-cover h-full w-full" />
                                      ) : "📦"}
                                    </div>
                                    <div className="flex-1">
                                      <p className="font-medium text-sm">{item.product?.name}</p>
                                      <p className="text-xs text-muted-foreground">{t("Qty:")} {item.quantity} × ₹{item.price}</p>
                                    </div>
                                    <p className="font-semibold text-sm">₹{item.price * item.quantity}</p>
                                  </div>

                                  {/* Review Shortcut strictly for delivered orders */}
                                  {order.status === "DELIVERED" && item.product?.id && (
                                    <Link
                                      href={`/marketplace/${item.product.id}#reviews`}
                                      className="inline-flex items-center gap-1.5 rounded-lg border border-[#6B8E23]/40 bg-[#6B8E23]/10 px-3 py-1.5 text-xs font-semibold text-[#6B8E23] hover:bg-[#6B8E23]/20 transition-colors self-end sm:self-center shrink-0"
                                      title={t("View or write customer review")}
                                    >
                                      <Star className="h-3.5 w-3.5 fill-[#6B8E23]/20 text-[#6B8E23]" />
                                      {t("Review Product")}
                                    </Link>
                                  )}
                                </div>
                              ))}
                            </div>
                          </div>
                        ))
                      })()}
                    </div>
                  </div>

                                    {/* Order Total row */}
                  <div className="flex items-center justify-between rounded-xl bg-[#6B8E23]/10 border border-[#6B8E23]/30 px-6 py-4">
                    <div>
                      <p className="text-sm text-muted-foreground">{t("Customer")}</p>
                      <p className="font-semibold text-foreground">{customerName}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm text-muted-foreground">{t(getPaymentDisplay(order).label)}</p>
                      <p className="text-2xl font-bold text-[#6B8E23]">â‚¹{Number(order.total).toFixed(2)}</p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        </div>
      </div>
        {/* ── Cancellation Confirmation Modal ── */}
        {cancellingOrder && (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
            <div className="bg-white rounded-2xl max-w-md w-full p-6 shadow-2xl border border-gray-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
              <div className="flex items-start justify-between">
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-red-100 text-red-600">
                    <XCircle className="h-5 w-5" />
                  </div>
                  <div>
                    <h3 className="text-lg font-bold text-gray-900">{t("Cancel Order")}  {t("#ORD-")}{String(cancellingOrder.id).padStart(3, "0")}</h3>
                    <p className="text-xs text-muted-foreground">{t("This action will cancel your pending order.")}</p>
                  </div>
                </div>
                <button
                  onClick={() => !isSubmittingCancel && setCancellingOrder(null)}
                  disabled={isSubmittingCancel}
                  className="text-gray-400 hover:text-gray-600 rounded-lg p-1"
                >
                  <X className="h-5 w-5" />
                </button>
              </div>

              {/* Order Details & Accurate Payment Notice */}
              <div className="rounded-xl bg-gray-50 p-4 space-y-2 border border-gray-200 text-xs">
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("Order Total")}:</span>
                  <span className="font-bold text-gray-900">₹{Number(cancellingOrder.total).toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-muted-foreground">{t("Current Status")}:</span>
                  <span className="font-semibold text-[#6B8E23]">{t("Order Placed (PENDING)")}</span>
                </div>

                <div className="border-t border-gray-200 pt-2 text-[11px] text-gray-700 space-y-1">
                  {cancellingOrder.payments?.some((p) => p.status === "CAPTURED") ? (
                    <div className="rounded-lg bg-amber-50 p-2.5 border border-amber-200 text-amber-900 space-y-1">
                      <p className="font-semibold flex items-center gap-1.5 text-xs text-amber-950">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        {t("Online Payment Refund Policy")}
                      </p>
                      <p>
                        {t("Your payment of ₹")}{Number(cancellingOrder.total).toFixed(2)}{t(" will be placed in the refund queue (REFUND_PENDING). Our administration team will process your refund back to your original payment method via Razorpay.")}
                      </p>
                    </div>
                  ) : cancellingOrder.payments?.some((p) => p.status === "COD_PENDING") ? (
                    <p className="text-gray-600">
                      {t("This order is Cash on Delivery. No funds were collected and no refund is required.")}
                    </p>
                  ) : (
                    <p className="text-gray-600">
                      {t("No online payment was completed for this order. No charges were processed.")}
                    </p>
                  )}
                </div>
              </div>

              {cancelError && (
                <div className="rounded-lg bg-red-50 p-3 border border-red-200 text-xs text-red-700 flex items-center gap-2">
                  <AlertCircle className="h-4 w-4 shrink-0 text-red-600" />
                  <span>{cancelError}</span>
                </div>
              )}

              <div className="flex items-center justify-end gap-3 pt-2">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setCancellingOrder(null)}
                  disabled={isSubmittingCancel}
                >
                  {t("Keep Order")}
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={handleConfirmCancel}
                  disabled={isSubmittingCancel}
                  className="gap-2 bg-red-600 hover:bg-red-700 text-white"
                >
                  {isSubmittingCancel ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" />
                      {t("Cancelling Order...")}
                    </>
                  ) : (
                    <>
                      <XCircle className="h-4 w-4" />
                      {t("Yes, Cancel Order")}
                    </>
                  )}
                </Button>
              </div>
            </div>
          </div>
        )}
          </ErrorBoundary>
  )
}







