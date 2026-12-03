"use client"

import { useState, useMemo } from "react"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  ShoppingBag,
  Search,
  CheckCircle2,
  Truck,
  Clock,
  XCircle,
  Loader2,
  Package,
  MapPin,
  Store,
  IndianRupee,
  RefreshCw,
} from "lucide-react"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

type OrderItemRow = {
  id: number
  quantity: number
  price: number
  status: string
  product: {
    id: number
    name: string
    unit: string
    farmerId: number
  }
}

type FarmerOrderRow = {
  id: number
  createdAt: string
  status: string
  deliveryType: string
  deliveryAddress: string | null
  pickupPointId: number | null
  total: number
  user: {
    id: number
    name: string
    email: string
    address: string | null
  }
  payments: Array<{
    id: number
    provider: string
    status: string
    amountPaise: number
    createdAt: string
  }>
  items: OrderItemRow[]
}

const fetcher = (url: string) =>
  fetch(url).then(async (res) => {
    const data = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(data.error || "Failed to load orders")
    return data
  })

const NEXT_STAGE: Record<string, { next: string; label: string } | undefined> = {
  PENDING: { next: "PREPARING", label: "Start Preparing" },
  PREPARING: { next: "OUT_FOR_DELIVERY", label: "Dispatch for Delivery" },
  OUT_FOR_DELIVERY: { next: "DELIVERED", label: "Mark Delivered" },
}

const STATUS_STYLE: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-300",
  PREPARING: "bg-blue-100 text-blue-800 border-blue-300",
  OUT_FOR_DELIVERY: "bg-indigo-100 text-indigo-800 border-indigo-300",
  DELIVERED: "bg-emerald-100 text-emerald-800 border-emerald-300",
  CANCELLED: "bg-rose-100 text-rose-800 border-rose-300",
}

export default function FarmerOrdersPage() {
  const { t, locale } = useLanguage()
  const { data: session } = useSession()
  const isProducerRole =
    session?.user?.role === "FARMER" || session?.user?.role === "ARTISAN"

  const { data: orders, error, isLoading, mutate } = useSWR<FarmerOrderRow[]>(
    isProducerRole ? "/api/farmer/orders" : null,
    fetcher
  )

  const [statusFilter, setStatusFilter] = useState("ALL")
  const [search, setSearch] = useState("")
  const [updatingOrderId, setUpdatingOrderId] = useState<number | null>(null)
  const [confirmingCodId, setConfirmingCodId] = useState<number | null>(null)

  const orderList = useMemo(() => (Array.isArray(orders) ? orders : []), [orders])

  const counts = useMemo(() => {
    return {
      ALL: orderList.length,
      PENDING: orderList.filter((o) => o.status === "PENDING").length,
      PREPARING: orderList.filter((o) => o.status === "PREPARING").length,
      OUT_FOR_DELIVERY: orderList.filter((o) => o.status === "OUT_FOR_DELIVERY").length,
      DELIVERED: orderList.filter((o) => o.status === "DELIVERED").length,
      CANCELLED: orderList.filter((o) => o.status === "CANCELLED").length,
    }
  }, [orderList])

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase()
    return orderList.filter((o) => {
      if (statusFilter !== "ALL" && o.status !== statusFilter) return false
      if (
        q &&
        !String(o.id).includes(q) &&
        !(o.user?.name || "").toLowerCase().includes(q) &&
        !o.items.some((it) => it.product.name.toLowerCase().includes(q))
      ) {
        return false
      }
      return true
    })
  }, [orderList, statusFilter, search])

  const handleAdvanceStatus = async (orderId: number, targetStatus: string) => {
    setUpdatingOrderId(orderId)
    try {
      const res = await fetch("/api/farmer/orders", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId, status: targetStatus }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || "Could not update order status")
        return
      }
      toast.success(`Order #${orderId} updated to ${targetStatus.replaceAll("_", " ")}`)
      mutate()
    } catch {
      toast.error(t("Failed to update order status"))
    } finally {
      setUpdatingOrderId(null)
    }
  }

  const handleConfirmCod = async (orderId: number) => {
    setConfirmingCodId(orderId)
    try {
      const res = await fetch("/api/farmer/orders/cod-confirm", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ orderId }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || "Could not confirm COD payment")
        return
      }
      toast.success(`COD collection confirmed for Order #${orderId}`)
      mutate()
    } catch {
      toast.error(t("Failed to confirm COD payment"))
    } finally {
      setConfirmingCodId(null)
    }
  }

  if (!isProducerRole) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <ShoppingBag className="mx-auto h-10 w-10 text-muted-foreground mb-3" />
        <h2 className="text-lg font-bold text-[#354024]">{t("Producer Account Required for Order Fulfillment")}</h2>
        <p className="mt-1 text-sm text-muted-foreground">
          {t("Order fulfillment actions (`/api/farmer/orders`) are restricted to registered Farmer and Artisan seller accounts.")} </p>
      </div>
    )
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <XCircle className="mx-auto h-10 w-10 text-rose-500 mb-3" />
        <p className="text-sm font-semibold">{error.message}</p>
        <Button onClick={() => mutate()} className="mt-4 bg-[#6B8E23] text-white">
          {t("Retry")} </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#354024] dark:text-foreground">{t("Orders & Fulfillment")}</h1>
          <p className="text-sm text-muted-foreground">
            {t("Track incoming orders for your produce, advance delivery stages safely, and confirm Cash-on-Delivery payments.")} </p>
        </div>
        <Button variant="outline" size="sm" onClick={() => mutate()} className="gap-1.5 border-[#6B8E23] text-[#354024]">
          <RefreshCw className="h-3.5 w-3.5" />
          {t("Refresh Orders")} </Button>
      </div>

      {/* Filters */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: "All" },
                  { id: "PENDING", label: "Pending" },
                  { id: "PREPARING", label: "Preparing" },
                  { id: "OUT_FOR_DELIVERY", label: "Out for Delivery" },
                  { id: "DELIVERED", label: "Delivered" },
                  { id: "CANCELLED", label: "Cancelled" },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusFilter === tab.id
                      ? "bg-[#354024] text-white"
                      : "bg-[#E5D7C4]/40 text-[#354024] hover:bg-[#E5D7C4]"
                  }`}
                >
                  {tab.label} ({counts[tab.id]})
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("Search order #, customer, product...")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-9 w-full sm:w-64 text-xs"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filteredOrders.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#E5D7C4] rounded-xl">
              <ShoppingBag className="mx-auto h-10 w-10 text-muted-foreground/50 mb-2" />
              <p className="text-sm font-semibold text-[#354024]">{t("No orders match your filter")}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {t("New customer orders containing your products will appear here automatically.")} </p>
            </div>
          ) : (
            <div className="space-y-4">
              {filteredOrders.map((order) => {
                const codPending = order.payments.some((p) => p.status === "COD_PENDING")
                const codCaptured = order.payments.some((p) => p.status === "CAPTURED")
                const primaryItemStatus = order.items[0]?.status || order.status
                const nextAction =
                  order.status !== "CANCELLED" ? NEXT_STAGE[primaryItemStatus] : undefined

                return (
                  <div
                    key={order.id}
                    className="rounded-xl border border-[#E5D7C4] bg-white dark:bg-card p-4 sm:p-5 space-y-4 shadow-2xs"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-border pb-3">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="text-base font-bold text-[#354024]">{t("Order #")}{order.id}</h3>
                          <span
                            className={`inline-flex rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              STATUS_STYLE[order.status] || "bg-muted"
                            }`}
                          >
                            {order.status.replaceAll("_", " ")}
                          </span>
                          <span className="inline-flex items-center gap-1 rounded-full bg-[#E5D7C4]/50 px-2.5 py-0.5 text-[11px] font-medium text-[#354024]">
                            {order.deliveryType === "PICKUP_POINT" ? (
                              <>
                                <Store className="h-3 w-3" />  {t("Community Pickup")} </>
                            ) : (
                              <>
                                <Truck className="h-3 w-3" />  {t("Home Delivery")} </>
                            )}
                          </span>
                        </div>
                        <p className="mt-1 text-xs text-muted-foreground">
                           {t("Placed on")}{" "}
                          {new Date(order.createdAt).toLocaleString(locale, {
                            day: "2-digit",
                            month: "short",
                            year: "numeric",
                            hour: "2-digit",
                            minute: "2-digit",
                          })}{" "}
                           {t("• Buyer:")} <strong className="text-foreground">{order.user?.name || "Customer"}</strong>
                        </p>
                      </div>

                      <div className="text-left sm:text-right">
                        <p className="text-xs text-muted-foreground uppercase font-semibold">{t("Your Portion")}</p>
                        <p className="text-lg font-bold text-[#354024]">₹{order.total.toFixed(2)}</p>
                      </div>
                    </div>

                    {/* Items list scoped to this farmer */}
                    <div className="grid gap-4 md:grid-cols-2">
                      <div className="space-y-2">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                           {t("Ordered Items")} </p>
                        <div className="space-y-1.5">
                          {order.items.map((item) => (
                            <div
                              key={item.id}
                              className="flex items-center justify-between rounded-lg bg-[#FDFBF7] px-3 py-2 text-xs border border-[#E5D7C4]/60"
                            >
                              <span className="font-medium text-[#354024] flex items-center gap-1.5">
                                <Package className="h-3.5 w-3.5 text-[#6B8E23]" />
                                {item.product.name} × {item.quantity} {item.product.unit}
                              </span>
                              <span className="font-mono font-semibold text-[#354024]">
                                ₹{(item.price * item.quantity).toFixed(2)}
                              </span>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="space-y-2 text-xs">
                        <p className="text-[11px] font-bold uppercase tracking-wider text-muted-foreground">
                           {t("Destination & Payment")} </p>
                        <div className="rounded-lg bg-[#FDFBF7] p-3 border border-[#E5D7C4]/60 space-y-1.5">
                          <p className="flex items-start gap-1.5 text-muted-foreground">
                            <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5 text-[#6B8E23]" />
                            <span>
                              {order.deliveryType === "PICKUP_POINT"
                                ? t("Community Pickup Hub dispatch (see Delivery & Pickup page for slot)")
                                : order.deliveryAddress || order.user?.address || "No delivery address saved"}
                            </span>
                          </p>
                          <p className="flex items-center gap-1.5 text-muted-foreground">
                            <IndianRupee className="h-3.5 w-3.5 shrink-0 text-[#6B8E23]" />
                            {codPending ? (
                              <span className="font-semibold text-amber-800">{t("Cash on Delivery — Pending Collection")}</span>
                            ) : codCaptured ? (
                              <span className="font-semibold text-emerald-700">{t("COD Collected & Confirmed")}</span>
                            ) : (
                              <span>{t("Online / Prepaid Settlement")}</span>
                            )}
                          </p>
                        </div>
                      </div>
                    </div>

                    {/* Action Bar */}
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border">
                      <span className="text-[11px] text-muted-foreground flex items-center gap-1">
                        {order.status === "DELIVERED" ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600" />  {t("Fulfillment completed")} </>
                        ) : order.status === "CANCELLED" ? (
                          <>
                            <XCircle className="h-3.5 w-3.5 text-rose-500" />  {t("Order cancelled — no fulfillment required")} </>
                        ) : (
                          <>
                            <Clock className="h-3.5 w-3.5 text-amber-600" />  {t("Your items status:")}{" "}
                            <strong>{primaryItemStatus.replaceAll("_", " ")}</strong>
                          </>
                        )}
                      </span>

                      <div className="flex flex-wrap items-center gap-2">
                        {nextAction && (
                          <Button
                            type="button"
                            size="sm"
                            disabled={updatingOrderId === order.id}
                            onClick={() => handleAdvanceStatus(order.id, nextAction.next)}
                            className="bg-[#6B8E23] hover:bg-[#58761c] text-white text-xs"
                          >
                            {updatingOrderId === order.id ? t("Updating...") : nextAction.label}
                          </Button>
                        )}

                        {order.status === "DELIVERED" && codPending && (
                          <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            disabled={confirmingCodId === order.id}
                            onClick={() => handleConfirmCod(order.id)}
                            className="border-emerald-400 text-emerald-800 hover:bg-emerald-50 text-xs"
                          >
                            {confirmingCodId === order.id ? t("Confirming...") : t("Confirm Cash Collected (COD)")}
                          </Button>
                        )}
                      </div>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
