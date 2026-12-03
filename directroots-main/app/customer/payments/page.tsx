"use client"

import Link from "next/link"
import useSWR from "swr"
import { CreditCard, RotateCcw, CheckCircle2, Clock, AlertCircle, Loader2, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/LanguageContext"

interface PaymentsResponse {
  summary: {
    totalTransactions: number
    capturedTotal: number
    refundedTotal: number
    pendingRefundsCount: number
  }
  payments: Array<{
    id: number
    orderId: number
    provider: string
    providerOrderId: string | null
    providerPaymentId: string | null
    amountPaise: number
    currency: string
    status: string
    signatureVerified: boolean
    refundReference: string | null
    refundedAt: string | null
    createdAt: string
    order: {
      id: number
      status: string
      total: number
      deliveryType: string
      createdAt: string
      items: Array<{ id: number; quantity: number; price: number; product: { name: string } | null }>
    }
  }>
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to fetch payment records")
    return r.json()
  })

const PAYMENT_BADGE: Record<string, string> = {
  CAPTURED: "bg-[#eaf3e9] text-[#354024]",
  COD_PENDING: "bg-amber-100 text-amber-800",
  REFUNDED: "bg-emerald-100 text-emerald-900",
  REFUND_PENDING: "bg-orange-100 text-orange-800",
  REFUND_PROCESSING: "bg-blue-100 text-blue-800",
  FAILED: "bg-rose-100 text-rose-800",
  CREATED: "bg-gray-100 text-gray-800",
}

export default function CustomerPaymentsPage() {
  const { t, locale } = useLanguage()
  const { data, error, isLoading, mutate } = useSWR<PaymentsResponse>("/api/customer/payments", fetcher)

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading payment & refund records...")} </div>
    )
  }

  if (error || !data) {
    return (
      <Card className="border-rose-200 bg-white">
        <CardContent className="p-8 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="font-semibold text-[#1D2816]">{t("Failed to load payment history")}</p>
          <Button onClick={() => mutate()} variant="outline">{t("Retry")}</Button>
        </CardContent>
      </Card>
    )
  }

  const { summary, payments } = data

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816]">{t("Payments & Refunds")}</h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Verified Razorpay and Cash on Delivery transaction ledger scoped to your account.")} </p>
      </div>

      {/* Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-[#5e6b54]">{t("Total Paid Online")}</p>
              <p className="mt-1 text-2xl font-bold text-[#354024]">₹{summary.capturedTotal.toFixed(2)}</p>
            </div>
            <CheckCircle2 className="h-7 w-7 text-[#6B8E23]" />
          </CardContent>
        </Card>
        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-[#5e6b54]">{t("Total Refunded")}</p>
              <p className="mt-1 text-2xl font-bold text-[#1D2816]">₹{summary.refundedTotal.toFixed(2)}</p>
            </div>
            <RotateCcw className="h-7 w-7 text-[#354024]" />
          </CardContent>
        </Card>
        <Card className="border-[#E5D7C4] bg-white">
          <CardContent className="p-4 flex items-center justify-between">
            <div>
              <p className="text-xs font-semibold uppercase text-[#5e6b54]">{t("Active Refund Queue")}</p>
              <p className="mt-1 text-2xl font-bold text-amber-700">{summary.pendingRefundsCount}</p>
            </div>
            <Clock className="h-7 w-7 text-amber-600" />
          </CardContent>
        </Card>
      </div>

      {payments.length === 0 ? (
        <Card className="border-dashed border-[#d7c6b0] bg-white">
          <CardContent className="p-10 text-center space-y-3">
            <CreditCard className="mx-auto h-10 w-10 text-[#6B8E23]" />
            <h2 className="text-lg font-bold text-[#1D2816]">{t("No payment records yet")}</h2>
            <p className="text-sm text-[#5e6b54]">
              {t("When you checkout with Razorpay or Cash on Delivery, transaction and refund details appear here.")} </p>
            <Link href="/marketplace">
              <Button className="bg-[#6B8E23] hover:bg-[#57751c] text-white mt-2">{t("Browse Marketplace")}</Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <div className="space-y-3">
          {payments.map((p) => (
            <Card key={p.id} className="border-[#E5D7C4] bg-white">
              <CardContent className="p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-bold text-[#1D2816]">
                       {t("Order #")}{p.orderId} · {p.provider}
                    </span>
                    <span
                      className={cn(
                        "rounded-full px-2.5 py-0.5 text-xs font-semibold",
                        PAYMENT_BADGE[p.status] || "bg-gray-100 text-gray-800"
                      )}
                    >
                      {p.status.replace(/_/g, " ")}
                    </span>
                  </div>
                  <p className="text-xs text-[#5e6b54]">
                    {new Date(p.createdAt).toLocaleString(locale)} ·{" "}
                    {p.order.items.map((i) => `${i.product?.name || "Item"} × ${i.quantity}`).join(", ")}
                  </p>
                  <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-[#5e6b54] pt-0.5">
                    {p.providerPaymentId && <span>{t("Payment Ref:")} {p.providerPaymentId}</span>}
                    {p.providerOrderId && <span>{t("Gateway Order:")} {p.providerOrderId}</span>}
                    {p.refundReference && (
                      <span className="font-semibold text-[#354024]">
                         {t("Refund Ref:")} {p.refundReference}
                        {p.refundedAt ? ` (${new Date(p.refundedAt).toLocaleDateString(locale)})` : ""}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-4 shrink-0">
                  <div className="text-right">
                    <p className="text-lg font-bold text-[#354024]">₹{(p.amountPaise / 100).toFixed(2)}</p>
                    <p className="text-[11px] text-[#5e6b54]">{p.currency}</p>
                  </div>
                  <Link href={`/customer/orders/${p.orderId}/track`}>
                    <Button size="sm" variant="outline" className="gap-1 border-[#E5D7C4]">
                       {t("Order")} <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  </Link>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
