"use client"

import { Suspense, useState } from "react"
import Link from "next/link"
import { useSearchParams, useRouter } from "next/navigation"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import {
  ShoppingBag,
  Truck,
  XCircle,
  RotateCcw,
  FileText,
  Star,
  Eye,
  Loader2,
  AlertTriangle,
  Printer,
  CreditCard,
  Banknote,
  ArrowRight,
  PackageCheck,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/LanguageContext"

interface OrderPayment {
  id: number
  provider: string
  providerOrderId?: string | null
  providerPaymentId?: string | null
  status: string
  amountPaise: number
  refundReference?: string | null
  refundedAt?: string | null
  createdAt: string
}

interface OrderListItem {
  id: number
  total: number
  status: string
  deliveryType: string
  deliveryAddress: string | null
  createdAt: string
  pickupPoint?: { name: string; address: string; operatingHours?: string } | null
  pickupSlot?: { startTime: string; endTime: string } | null
  payments: OrderPayment[]
  items: Array<{
    id: number
    quantity: number
    price: number
    status: string
    product: {
      id: number
      name: string
      unit?: string
      imageUrl: string | null
      farmer: { id: number; name: string; farmName: string | null } | null
    } | null
  }>
}

interface OrderDetailPayload {
  order: {
    id: number
    total: number
    itemsSubtotal: number
    deliveryFee: number
    status: string
    deliveryType: string
    deliveryAddress: string | null
    createdAt: string
    pickupPoint?: { name: string; address: string; operatingHours: string; contactPhone: string | null } | null
    pickupSlot?: { startTime: string; endTime: string } | null
    payments: OrderPayment[]
    canCancel: boolean
    canReview: boolean
    items: Array<{
      id: number
      productId: number
      quantity: number
      priceAtPurchase: number
      lineTotal: number
      product: {
        id: number
        name: string
        unit: string
        farmer: { name: string; location: string }
      } | null
    }>
  }
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to fetch orders")
    return r.json()
  })

const FILTER_TABS = [
  { key: "all", label: "All Orders" },
  { key: "active", label: "Active / Track" },
  { key: "PENDING", label: "Pending" },
  { key: "PREPARING", label: "Preparing" },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
  { key: "DELIVERED", label: "Delivered" },
  { key: "CANCELLED", label: "Cancelled / Refunds" },
]

const STATUS_BADGE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800",
  PREPARING: "bg-blue-100 text-blue-800",
  OUT_FOR_DELIVERY: "bg-indigo-100 text-indigo-800",
  DELIVERED: "bg-[#eaf3e9] text-[#354024]",
  CANCELLED: "bg-rose-100 text-rose-800",
}

function getPaymentStatusLabel(order: OrderListItem) {
  const latest = [...(order.payments || [])].sort(
    (a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  )[0]
  if (!latest) return { text: "Payment Pending", paid: false }
  switch (latest.status) {
    case "CAPTURED":
      return { text: `Paid (${latest.provider})`, paid: true }
    case "COD_PENDING":
      return { text: "Cash on Delivery", paid: false }
    case "REFUND_PENDING":
      return { text: "Refund Pending", paid: true }
    case "REFUND_PROCESSING":
      return { text: "Refund Processing", paid: true }
    case "REFUNDED":
      return { text: "Refunded", paid: true }
    case "FAILED":
      return { text: "Payment Failed", paid: false }
    default:
      return { text: latest.status.replace(/_/g, " "), paid: false }
  }
}

function CustomerOrdersContent() {
  const { t, locale } = useLanguage()
  const searchParams = useSearchParams()
  const router = useRouter()
  const { data: session } = useSession()
  const initialTab = searchParams.get("tab") || "all"

  const [tab, setTab] = useState(initialTab)
  const [selectedOrderId, setSelectedOrderId] = useState<number | null>(null)
  const [invoiceMode, setInvoiceMode] = useState(false)
  const [cancelTarget, setCancelTarget] = useState<OrderListItem | null>(null)
  const [isCancelling, setIsCancelling] = useState(false)
  const [reorderingId, setReorderingId] = useState<number | null>(null)
  const [payingOrderId, setPayingOrderId] = useState<number | null>(null)

  const { data, error, isLoading, mutate } = useSWR<OrderListItem[]>("/api/orders", fetcher)
  const { data: detailData, isLoading: detailLoading } = useSWR<OrderDetailPayload>(
    selectedOrderId ? `/api/customer/orders/${selectedOrderId}` : null,
    fetcher
  )

  const orders = Array.isArray(data) ? data : []
  const filteredOrders = orders.filter((o) => {
    if (tab === "all") return true
    if (tab === "active") return ["PENDING", "PREPARING", "OUT_FOR_DELIVERY"].includes(o.status)
    return o.status === tab
  })

  const handleCancelOrder = async () => {
    if (!cancelTarget || isCancelling) return
    setIsCancelling(true)
    try {
      const res = await fetch(`/api/orders/${cancelTarget.id}/cancel`, { method: "POST" })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not cancel order.")
      toast.success(payload.message || "Order cancelled.")
      setCancelTarget(null)
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Cancellation failed.")
    } finally {
      setIsCancelling(false)
    }
  }

  const handleReorder = async (orderId: number) => {
    setReorderingId(orderId)
    try {
      const res = await fetch(`/api/customer/orders/${orderId}/reorder`, { method: "POST" })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Reorder failed.")
      toast.success(payload.message || "Items added to cart.")
      if (Array.isArray(payload.skipped) && payload.skipped.length > 0) {
        toast.info(`Skipped ${payload.skipped.length} unavailable item(s).`)
      }
      router.push("/cart")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not reorder.")
    } finally {
      setReorderingId(null)
    }
  }

  const handleChooseCod = async (orderId: number) => {
    setPayingOrderId(orderId)
    try {
      const res = await fetch("/api/payments/cod", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not select COD.")
      toast.success(t("Cash on Delivery selected."))
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Action failed.")
    } finally {
      setPayingOrderId(null)
    }
  }

  const handlePayOnline = async (orderId: number) => {
    setPayingOrderId(orderId)
    try {
      const init = await fetch("/api/payments/razorpay/order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      }).then((r) => r.json())
      if (!init.razorpayOrderId) throw new Error(init.error || "Unable to start Razorpay checkout.")

      const scriptId = "razorpay-checkout-script"
      if (!document.getElementById(scriptId)) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement("script")
          script.id = scriptId
          script.src = "https://checkout.razorpay.com/v1/checkout.js"
          script.onload = () => resolve()
          script.onerror = () => reject(new Error("Could not load Razorpay checkout."))
          document.body.appendChild(script)
        })
      }

      const RazorpayCtor = window.Razorpay
      if (!RazorpayCtor) throw new Error("Razorpay checkout is unavailable.")
      const checkout = new RazorpayCtor({
        key: init.keyId,
        amount: init.amount,
        currency: init.currency,
        name: "DirectRoots",
        description: `Order #${orderId}`,
        order_id: init.razorpayOrderId,
        prefill: { name: session?.user?.name || "", email: session?.user?.email || "" },
        theme: { color: "#354024" },
        handler: async (response) => {
          const verified = await fetch("/api/payments/razorpay/verify", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(response),
          }).then((r) => r.json())
          toast.success(verified.message || "Payment submitted.")
          await mutate()
        },
      })
      checkout.open()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not initialize payment.")
    } finally {
      setPayingOrderId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading your order history...")} </div>
    )
  }

  if (error) {
    return (
      <Card className="border-rose-200 bg-white">
        <CardContent className="p-8 text-center space-y-3">
          <AlertTriangle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="font-semibold text-[#1D2816]">{t("Failed to load orders")}</p>
          <Button onClick={() => mutate()} variant="outline">{t("Retry")}</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1D2816]">{t("My Orders & Delivery Tracking")}</h1>
          <p className="text-sm text-[#5e6b54]">
            {t("Manage placed orders, download invoices, reorder staples, or cancel eligible pending orders.")} </p>
        </div>
        <Link href="/marketplace">
          <Button className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
            {t("Continue Shopping")} <ArrowRight className="h-4 w-4" />
          </Button>
        </Link>
      </div>

      {/* Status Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {FILTER_TABS.map((item) => (
          <button
            key={item.key}
            type="button"
            onClick={() => setTab(item.key)}
            className={cn(
              "rounded-full px-3.5 py-1.5 text-xs font-semibold transition-colors border",
              tab === item.key
                ? "bg-[#354024] text-white border-[#354024]"
                : "bg-white text-[#354024] border-[#E5D7C4] hover:border-[#6B8E23]"
            )}
          >
            {item.label}
          </button>
        ))}
      </div>

      {/* Empty State */}
      {filteredOrders.length === 0 ? (
        <Card className="border-dashed border-[#d7c6b0] bg-white">
          <CardContent className="p-10 text-center space-y-3">
            <ShoppingBag className="mx-auto h-10 w-10 text-[#6B8E23]" />
            <h2 className="text-lg font-bold text-[#1D2816]">{t("No orders match this filter")}</h2>
            <p className="text-sm text-[#5e6b54]">
              {orders.length === 0
                ? t("You haven't placed any farm orders yet.")
                : t("Switch tabs above to view other order statuses.")}
            </p>
            <Link href="/marketplace">
              <Button className="bg-[#6B8E23] hover:bg-[#57751c] text-white mt-2">{t("Browse Products")}</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredOrders.map((order) => {
            const paymentInfo = getPaymentStatusLabel(order)
            const hasActivePaymentIntent = order.payments.some(
              (p) => p.status === "CAPTURED" || p.status === "COD_PENDING"
            )
            return (
              <Card key={order.id} className="border-[#E5D7C4] bg-white overflow-hidden">
                <CardContent className="p-5 space-y-4">
                  {/* Top Meta Row */}
                  <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0EAE0] pb-3">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-bold text-[#1D2816] text-base">{t("Order #")}{order.id}</span>
                        <span
                          className={cn(
                            "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                            STATUS_BADGE[order.status] || "bg-gray-100 text-gray-800"
                          )}
                        >
                          {order.status.replace(/_/g, " ")}
                        </span>
                        <span className="rounded-full bg-[#F8F5F0] px-2.5 py-0.5 text-xs font-medium text-[#354024]">
                          {paymentInfo.text}
                        </span>
                      </div>
                      <p className="text-xs text-[#5e6b54]">
                         {t("Placed")} {new Date(order.createdAt).toLocaleString(locale)} ·{" "}
                        {order.deliveryType === "PICKUP_POINT"
                          ? `Smart Pickup: ${order.pickupPoint?.name || "Community Hub"}`
                          : t("Home Delivery")}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="text-lg font-bold text-[#354024]">₹{order.total.toFixed(2)}</p>
                      <p className="text-[11px] text-[#5e6b54]">{order.items.length}  {t("line item(s)")}</p>
                    </div>
                  </div>

                  {/* Item Preview List */}
                  <div className="grid gap-2 sm:grid-cols-2">
                    {order.items.map((item) => (
                      <div
                        key={item.id}
                        className="flex items-center justify-between rounded-xl bg-[#F8F5F0] px-3 py-2 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-semibold text-[#1D2816] truncate">
                            {item.product?.name || "Product"} × {item.quantity}
                          </p>
                          <p className="text-[#5e6b54] truncate">
                            {item.product?.farmer?.farmName || item.product?.farmer?.name || "DirectRoots Producer"}
                          </p>
                        </div>
                        <span className="font-bold text-[#354024] shrink-0 ml-2">
                          ₹{(item.price * item.quantity).toFixed(2)}
                        </span>
                      </div>
                    ))}
                  </div>

                  {/* Actions */}
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <div className="flex flex-wrap gap-2">
                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 border-[#E5D7C4] text-[#354024]"
                        onClick={() => {
                          setInvoiceMode(false)
                          setSelectedOrderId(order.id)
                        }}
                      >
                        <Eye className="h-3.5 w-3.5" />  {t("Details")} </Button>

                      <Link href={`/customer/orders/${order.id}/track`}>
                        <Button size="sm" variant="outline" className="gap-1.5 border-[#6B8E23] text-[#354024]">
                          <Truck className="h-3.5 w-3.5" />  {t("Track")} </Button>
                      </Link>

                      <Button
                        size="sm"
                        variant="outline"
                        className="gap-1.5 border-[#E5D7C4] text-[#354024]"
                        onClick={() => {
                          setInvoiceMode(true)
                          setSelectedOrderId(order.id)
                        }}
                      >
                        <FileText className="h-3.5 w-3.5" />  {t("Invoice")} </Button>

                      <Button
                        size="sm"
                        variant="outline"
                        disabled={reorderingId === order.id}
                        onClick={() => handleReorder(order.id)}
                        className="gap-1.5 border-[#E5D7C4] text-[#354024]"
                      >
                        {reorderingId === order.id ? (
                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        ) : (
                          <RotateCcw className="h-3.5 w-3.5" />
                        )}
                         {t("Reorder")} </Button>

                      {order.status === "DELIVERED" && (
                        <Link href="/customer/reviews">
                          <Button size="sm" className="gap-1.5 bg-[#6B8E23] hover:bg-[#57751c] text-white">
                            <Star className="h-3.5 w-3.5" />  {t("Write Review")} </Button>
                        </Link>
                      )}
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {order.status === "PENDING" && !hasActivePaymentIntent && (
                        <>
                          <Button
                            size="sm"
                            disabled={payingOrderId === order.id}
                            onClick={() => handlePayOnline(order.id)}
                            className="gap-1.5 bg-[#354024] hover:bg-[#273019] text-white"
                          >
                            <CreditCard className="h-3.5 w-3.5" />  {t("Pay Online")} </Button>
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={payingOrderId === order.id}
                            onClick={() => handleChooseCod(order.id)}
                            className="gap-1.5 border-[#E5D7C4]"
                          >
                            <Banknote className="h-3.5 w-3.5" />  {t("Cash on Delivery")} </Button>
                        </>
                      )}

                      {order.status === "PENDING" && (
                        <Button
                          size="sm"
                          variant="outline"
                          onClick={() => setCancelTarget(order)}
                          className="gap-1.5 border-rose-200 text-rose-700 hover:bg-rose-50"
                        >
                          <XCircle className="h-3.5 w-3.5" />  {t("Cancel Order")} </Button>
                      )}
                    </div>
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}

      {/* Cancel Order Confirmation Modal */}
      <Dialog open={Boolean(cancelTarget)} onOpenChange={(open) => !open && setCancelTarget(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t("Cancel Order #")}{cancelTarget?.id}?</DialogTitle>
            <DialogDescription>
              {t("Pending orders can be cancelled immediately. Reserved inventory will be returned to the farm, and any captured online payment will enter the refund queue.")} </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCancelTarget(null)} disabled={isCancelling}>
              {t("Keep Order")} </Button>
            <Button
              variant="destructive"
              onClick={handleCancelOrder}
              disabled={isCancelling}
              className="gap-2"
            >
              {isCancelling && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("Confirm Cancellation")} </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {/* Order Detail / Printable Invoice Modal */}
      <Dialog open={Boolean(selectedOrderId)} onOpenChange={(open) => !open && setSelectedOrderId(null)}>
        <DialogContent className="max-w-2xl max-h-[88vh] overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              {invoiceMode ? <FileText className="h-5 w-5 text-[#6B8E23]" /> : <PackageCheck className="h-5 w-5 text-[#6B8E23]" />}
              {invoiceMode ? `Invoice — Order #${selectedOrderId}` : `Order #${selectedOrderId} Details`}
            </DialogTitle>
            <DialogDescription>
              {t("Historical purchase prices and delivery snapshots are preserved exactly as recorded at checkout.")} </DialogDescription>
          </DialogHeader>

          {detailLoading || !detailData ? (
            <div className="flex items-center justify-center py-10 gap-2 text-sm text-[#5e6b54]">
              <Loader2 className="h-4 w-4 animate-spin text-[#6B8E23]" />
              {t("Loading order snapshot...")} </div>
          ) : (
            <div className="space-y-4 text-sm">
              <div className="grid gap-3 rounded-xl bg-[#F8F5F0] p-4 sm:grid-cols-2">
                <div>
                  <p className="text-xs font-semibold text-[#5e6b54] uppercase">{t("Order Status")}</p>
                  <p className="font-bold text-[#1D2816]">{detailData.order.status.replace(/_/g, " ")}</p>
                  <p className="text-xs text-[#5e6b54] mt-1">
                    {t("Placed")} {new Date(detailData.order.createdAt).toLocaleString(locale)}
                  </p>
                </div>
                <div>
                  <p className="text-xs font-semibold text-[#5e6b54] uppercase">{t("Delivery Snapshot")}</p>
                  <p className="font-medium text-[#1D2816]">
                    {detailData.order.deliveryType === "PICKUP_POINT"
                      ? `${detailData.order.pickupPoint?.name} — ${detailData.order.pickupPoint?.address}`
                      : detailData.order.deliveryAddress || "Home delivery coordinates recorded"}
                  </p>
                </div>
              </div>

              <div className="rounded-xl border border-[#E5D7C4] overflow-hidden">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F8F5F0] text-[#354024]">
                    <tr>
                      <th className="p-3">{t("Item")}</th>
                      <th className="p-3">{t("Producer")}</th>
                      <th className="p-3 text-right">{t("Qty")}</th>
                      <th className="p-3 text-right">{t("Price")}</th>
                      <th className="p-3 text-right">{t("Total")}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {detailData.order.items.map((item) => (
                      <tr key={item.id} className="border-t border-[#F0EAE0]">
                        <td className="p-3 font-medium text-[#1D2816]">
                          {item.product?.name || `Product #${item.productId}`}
                        </td>
                        <td className="p-3 text-[#5e6b54]">
                          {item.product?.farmer.name || "Producer"}
                        </td>
                        <td className="p-3 text-right">
                          {item.quantity} {item.product?.unit || ""}
                        </td>
                        <td className="p-3 text-right">₹{item.priceAtPurchase.toFixed(2)}</td>
                        <td className="p-3 text-right font-semibold">₹{item.lineTotal.toFixed(2)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="space-y-1.5 border-t border-[#E5D7C4] pt-3 text-sm">
                <div className="flex justify-between text-[#5e6b54]">
                  <span>{t("Items Subtotal")}</span>
                  <span>₹{detailData.order.itemsSubtotal.toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-[#5e6b54]">
                  <span>{t("Delivery Charges")}</span>
                  <span>
                    {detailData.order.deliveryFee === 0
                      ? t("FREE")
                      : `₹${detailData.order.deliveryFee.toFixed(2)}`}
                  </span>
                </div>
                <div className="flex justify-between font-bold text-base text-[#354024] pt-1 border-t border-[#F0EAE0]">
                  <span>{t("Total Amount")}</span>
                  <span>₹{detailData.order.total.toFixed(2)}</span>
                </div>
              </div>

              {detailData.order.payments.length > 0 && (
                <div className="rounded-xl border border-[#E5D7C4] p-3 text-xs space-y-1">
                  <p className="font-semibold text-[#354024]">{t("Payment & Refund Status")}</p>
                  {detailData.order.payments.map((p) => (
                    <div key={p.id} className="flex flex-wrap justify-between gap-2 text-[#5e6b54]">
                      <span>
                        {p.provider} · {p.status.replace(/_/g, " ")}
                        {p.refundReference ? ` · Refund Ref: ${p.refundReference}` : ""}
                      </span>
                      <span className="font-semibold text-[#1D2816]">₹{(p.amountPaise / 100).toFixed(2)}</span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          <DialogFooter className="gap-2">
            {invoiceMode && (
              <Button variant="outline" onClick={() => window.print()} className="gap-2">
                <Printer className="h-4 w-4" /> {t("Print / Save PDF")} </Button>
            )}
            <Button onClick={() => setSelectedOrderId(null)} className="bg-[#354024] text-white">
              {t("Close")} </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}

export default function CustomerOrdersPage() {
  const { t } = useLanguage()
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#5e6b54]">{t("Loading orders...")}</div>}>
      <CustomerOrdersContent />
    </Suspense>
  )
}
