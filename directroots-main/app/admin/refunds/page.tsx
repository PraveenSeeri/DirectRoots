"use client"

import { useState } from "react"
import useSWR, { mutate } from "swr"
import {
  RotateCcw,
  CheckCircle2,
  Clock,
  AlertTriangle,
  Search,
  RefreshCw,
  CreditCard,
  User,
  ShieldCheck,
  ChevronDown,
  ChevronUp,
  Receipt,
  Check,
  X,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { toast } from "sonner"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

interface AdminPaymentAttempt {
  id: number
  provider: string
  status: string
  amountPaise: number
  providerOrderId?: string | null
  providerPaymentId?: string | null
  refundReference?: string | null
  createdAt: string
}

interface AdminRefundPayment {
  id: number
  userId: number
  orderId: number
  provider: string
  providerOrderId?: string | null
  providerPaymentId?: string | null
  amountPaise: number
  status: string
  refundReference?: string | null
  refundedAt?: string | null
  createdAt: string
  updatedAt: string
  user?: {
    id: number
    name: string
    email: string
    address?: string | null
  }
  order?: {
    id: number
    total: number
    status: string
    items?: Array<{
      id: number
      quantity: number
      price: number
      product?: { id: number; name: string }
    }>
    payments?: AdminPaymentAttempt[]
  }
}

interface RefundsApiResponse {
  payments: AdminRefundPayment[]
  summary: {
    pendingCount: number
    pendingAmountRupees: number
    refundedCount: number
    refundedAmountRupees: number
  }
}

export default function AdminRefundsPage() {
  const [activeTab, setActiveTab] = useState<"PENDING" | "REFUNDED" | "ALL">("PENDING")
  const [searchQuery, setSearchQuery] = useState("")
  const [expandedOrders, setExpandedOrders] = useState<Record<number, boolean>>({})

  // Modal / Confirmation State
  const [selectedPayment, setSelectedPayment] = useState<AdminRefundPayment | null>(null)
  const [refundReason, setRefundReason] = useState("Customer cancellation")
  const [isProcessing, setIsProcessing] = useState(false)

  const apiUrl = `/api/admin/refunds?status=${activeTab}`
  const { data, error, isLoading, isValidating } = useSWR<RefundsApiResponse>(apiUrl, fetcher)

  const toggleExpand = (paymentId: number) => {
    setExpandedOrders((prev) => ({ ...prev, [paymentId]: !prev[paymentId] }))
  }

  const handleOpenRefundModal = (payment: AdminRefundPayment) => {
    setSelectedPayment(payment)
    setRefundReason(`Order #${payment.orderId} customer cancellation`)
  }

  const handleExecuteRefund = async () => {
    if (!selectedPayment) return

    setIsProcessing(true)
    try {
      const res = await fetch("/api/admin/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId: selectedPayment.id,
          orderId: selectedPayment.orderId,
          reason: refundReason,
        }),
      })

      const result = await res.json()

      if (res.ok) {
        if (result.alreadyRefunded) {
          toast.info(result.message || "Payment has already been refunded.")
        } else {
          toast.success(`Refund successful! Ref: ${result.refundReference || "Confirmed"}`)
        }
        setSelectedPayment(null)
        mutate(apiUrl)
      } else {
        toast.error(result.error || "Refund execution failed.")
      }
    } catch {
      toast.error("Network error communicating with the refund service.")
    } finally {
      setIsProcessing(false)
    }
  }

  const handleExecuteReconcile = async (payment: AdminRefundPayment) => {
    toast.loading("Reconciling with Razorpay gateway...", { id: "reconcile" })
    try {
      const res = await fetch("/api/admin/refunds", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          paymentId: payment.id,
          orderId: payment.orderId,
          action: "FORCE_RECONCILE",
        }),
      })
      const result = await res.json()
      if (res.ok) {
        toast.success(`Reconciled! ${result.message || "Status updated."}`, { id: "reconcile" })
        mutate(apiUrl)
      } else {
        toast.error(result.error || "Reconciliation failed.", { id: "reconcile" })
      }
    } catch {
      toast.error("Network error during reconciliation.", { id: "reconcile" })
    }
  }

  const payments = data?.payments ?? []
  const summary = data?.summary ?? {
    pendingCount: 0,
    pendingAmountRupees: 0,
    refundedCount: 0,
    refundedAmountRupees: 0,
  }

  const filteredPayments = payments.filter((p) => {
    if (!searchQuery.trim()) return true
    const q = searchQuery.toLowerCase()
    return (
      String(p.orderId).includes(q) ||
      p.user?.name.toLowerCase().includes(q) ||
      p.user?.email.toLowerCase().includes(q) ||
      p.providerPaymentId?.toLowerCase().includes(q) ||
      (p.status === "REFUNDED" && p.refundReference?.toLowerCase().includes(q))
    )
  })

  return (
    <div className="p-8 space-y-6 max-w-7xl mx-auto">
      {/* ── Header ── */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-2xl font-bold text-gray-900">Refund Management & Reconciliation</h1>
            <Badge variant="outline" className="text-xs bg-white text-gray-700 border-gray-300">
              Phase 4 Path B
            </Badge>
          </div>
          <p className="mt-1 text-sm text-gray-500">
            Audit refund queues for cancelled orders, execute Razorpay gateway refunds, and reconcile settlements.
          </p>
        </div>
        <Button
          variant="outline"
          size="sm"
          onClick={() => mutate(apiUrl)}
          disabled={isValidating}
          className="gap-2 self-start sm:self-auto bg-white"
        >
          <RefreshCw className={`h-4 w-4 ${isValidating ? "animate-spin text-[#6B8E23]" : ""}`} />
          Refresh Queue
        </Button>
      </div>

      {/* ── Summary Metric Cards ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {/* Pending Count */}
        <Card className="border-amber-200 bg-amber-50/40 shadow-sm">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Clock className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-amber-900/70 uppercase tracking-wider">Pending Action</p>
              <p className="text-2xl font-bold text-amber-900">{summary.pendingCount}</p>
              <p className="text-xs text-amber-750 font-medium">Orders requiring refund</p>
            </div>
          </CardContent>
        </Card>

        {/* Pending Value */}
        <Card className="border-amber-200 bg-amber-50/40 shadow-sm">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <Receipt className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-amber-900/70 uppercase tracking-wider">Pending Amount</p>
              <p className="text-2xl font-bold text-amber-900">₹{summary.pendingAmountRupees.toFixed(2)}</p>
              <p className="text-xs text-amber-750 font-medium">To be returned to buyers</p>
            </div>
          </CardContent>
        </Card>

        {/* Settled Count */}
        <Card className="border-emerald-200 bg-emerald-50/40 shadow-sm">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <CheckCircle2 className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-emerald-900/70 uppercase tracking-wider">Settled Refunds</p>
              <p className="text-2xl font-bold text-emerald-900">{summary.refundedCount}</p>
              <p className="text-xs text-emerald-750 font-medium">Confirmed gateway refunds</p>
            </div>
          </CardContent>
        </Card>

        {/* Settled Value */}
        <Card className="border-emerald-200 bg-emerald-50/40 shadow-sm">
          <CardContent className="p-5 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
              <ShieldCheck className="h-6 w-6" />
            </div>
            <div>
              <p className="text-xs font-medium text-emerald-900/70 uppercase tracking-wider">Total Refunded</p>
              <p className="text-2xl font-bold text-emerald-900">₹{summary.refundedAmountRupees.toFixed(2)}</p>
              <p className="text-xs text-emerald-750 font-medium">Successfully processed</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* ── Controls: Tabs & Search ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-gray-200 pb-4">
        {/* Tabs */}
        <div className="flex gap-2 bg-gray-100 p-1 rounded-xl self-start">
          <button
            onClick={() => setActiveTab("PENDING")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "PENDING"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Pending Action ({summary.pendingCount})
          </button>
          <button
            onClick={() => setActiveTab("REFUNDED")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "REFUNDED"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            Refund History ({summary.refundedCount})
          </button>
          <button
            onClick={() => setActiveTab("ALL")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-all ${
              activeTab === "ALL"
                ? "bg-white text-gray-900 shadow-sm"
                : "text-gray-600 hover:text-gray-900"
            }`}
          >
            All ({summary.pendingCount + summary.refundedCount})
          </button>
        </div>

        {/* Search */}
        <div className="relative w-full sm:w-72">
          <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-gray-400" />
          <input
            type="text"
            placeholder="Search order, customer, pay_id..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full rounded-xl border border-gray-300 bg-white pl-9 pr-4 py-2 text-xs focus:border-[#6B8E23] focus:outline-none focus:ring-1 focus:ring-[#6B8E23]"
          />
        </div>
      </div>

      {/* ── Main Content Area ── */}
      {isLoading ? (
        <div className="flex flex-col items-center justify-center p-12 bg-white rounded-2xl border border-gray-200 gap-3">
          <RotateCcw className="h-8 w-8 text-[#6B8E23] animate-spin" />
          <p className="text-sm text-gray-500">Loading refund queue...</p>
        </div>
      ) : error ? (
        <div className="p-8 bg-red-50 rounded-2xl border border-red-200 text-center">
          <AlertTriangle className="h-8 w-8 text-red-600 mx-auto mb-2" />
          <p className="text-sm font-semibold text-red-800">Error loading refund records</p>
          <p className="text-xs text-red-600 mt-1">Please ensure administrator privileges and check server logs.</p>
        </div>
      ) : filteredPayments.length === 0 ? (
        <div className="p-12 bg-white rounded-2xl border border-dashed border-gray-300 text-center space-y-3">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <Check className="h-6 w-6" />
          </div>
          <p className="text-sm font-medium text-gray-900">
            {activeTab === "PENDING"
              ? "All refund requests have been processed!"
              : "No records found matching your filters."}
          </p>
          <p className="text-xs text-gray-500 max-w-sm mx-auto">
            {activeTab === "PENDING"
              ? "When customers cancel paid orders, their captured payments will automatically appear in this queue."
              : "Try adjusting your search terms or switching between tabs."}
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredPayments.map((payment) => {
            const isExpanded = !!expandedOrders[payment.id]
            const orderAttempts = payment.order?.payments ?? []
            const hasMultipleAttempts = orderAttempts.length > 1
            const amountInRupees = (payment.amountPaise / 100).toFixed(2)

            return (
              <Card
                key={payment.id}
                className="overflow-hidden border border-gray-200 bg-white hover:border-gray-300 transition-all shadow-sm"
              >
                <div className="p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  {/* Left Column: Order & Customer Details */}
                  <div className="flex items-start gap-4">
                    <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
                      <CreditCard className="h-5 w-5" />
                    </div>
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-gray-900 text-base">
                          Order #ORD-{String(payment.orderId).padStart(3, "0")}
                        </span>
                        <Badge
                          variant="outline"
                          className={
                            payment.order?.status === "CANCELLED"
                              ? "bg-red-50 text-red-700 border-red-200"
                              : "bg-gray-100 text-gray-700 border-gray-200"
                          }
                        >
                          Order {payment.order?.status || "UNKNOWN"}
                        </Badge>
                        {payment.status === "REFUND_PENDING" ? (
                          <Badge className="bg-amber-100 text-amber-800 hover:bg-amber-100 border-amber-300 gap-1">
                            <Clock className="h-3 w-3" />
                            REFUND_PENDING
                          </Badge>
                        ) : payment.status === "REFUND_PROCESSING" ? (
                          <Badge className="bg-indigo-100 text-indigo-800 hover:bg-indigo-100 border-indigo-300 gap-1 animate-pulse">
                            <RefreshCw className="h-3 w-3 animate-spin" />
                            REFUND_PROCESSING
                          </Badge>
                        ) : payment.status === "REFUNDED" ? (
                          <Badge className="bg-emerald-100 text-emerald-800 hover:bg-emerald-100 border-emerald-300 gap-1">
                            <CheckCircle2 className="h-3 w-3" />
                            REFUNDED
                          </Badge>
                        ) : (
                          <Badge variant="outline">{payment.status}</Badge>
                        )}
                        {hasMultipleAttempts && (
                          <Badge variant="secondary" className="text-[10px] bg-purple-50 text-purple-700 border-purple-200">
                            {orderAttempts.length} Payment Attempts
                          </Badge>
                        )}
                      </div>

                      <div className="mt-2 flex flex-wrap items-center gap-y-1 gap-x-4 text-xs text-gray-600">
                        <span className="flex items-center gap-1 font-medium text-gray-800">
                          <User className="h-3.5 w-3.5 text-gray-400" />
                          {payment.user?.name || "Customer"} ({payment.user?.email})
                        </span>
                        <span>•</span>
                        <span>Provider: <strong className="text-gray-800">{payment.provider}</strong></span>
                        <span>•</span>
                        <span>
                          Payment Ref:{" "}
                          <code className="bg-gray-100 px-1.5 py-0.5 rounded text-[11px] font-mono text-gray-800">
                            {payment.providerPaymentId || "N/A"}
                          </code>
                        </span>
                      </div>

                      {payment.status === "REFUNDED" && payment.refundReference && (
                        <div className="mt-1 text-xs text-emerald-700 flex items-center gap-1">
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>
                            Gateway Refund Ref:{" "}
                            <strong className="font-mono">{payment.refundReference}</strong>
                          </span>
                          {payment.refundedAt && (
                            <span className="text-gray-500">
                              (Processed: {new Date(payment.refundedAt).toLocaleString()})
                            </span>
                          )}
                        </div>
                      )}

                      {payment.status === "REFUND_PROCESSING" && (
                        <div className="mt-1 text-xs text-indigo-700 flex items-center gap-1.5 font-medium">
                          <RefreshCw className="h-3.5 w-3.5 animate-spin text-indigo-600" />
                          <span>
                            Active gateway operation in flight. Reconcile to confirm outcome.
                          </span>
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Right Column: Amount & Action */}
                  <div className="flex sm:items-center justify-between lg:justify-end gap-6 pt-3 lg:pt-0 border-t lg:border-t-0 border-gray-100">
                    <div className="text-left lg:text-right">
                      <p className="text-xs uppercase tracking-wider text-gray-400 font-medium">Refund Amount</p>
                      <p className="text-xl font-bold text-gray-900">₹{amountInRupees}</p>
                      <p className="text-[11px] text-gray-500">
                        Queued: {new Date(payment.updatedAt).toLocaleDateString()}
                      </p>
                    </div>

                    <div className="flex items-center gap-2">
                      {payment.status === "REFUND_PENDING" ? (
                        <Button
                          onClick={() => handleOpenRefundModal(payment)}
                          className="bg-[#6B8E23] hover:bg-[#556B2F] text-white shadow-sm gap-2"
                        >
                          <RotateCcw className="h-4 w-4" />
                          Process Refund
                        </Button>
                      ) : payment.status === "REFUND_PROCESSING" ? (
                        <Button
                          onClick={() => handleExecuteReconcile(payment)}
                          variant="outline"
                          size="sm"
                          className="border-indigo-300 text-indigo-700 bg-indigo-50 hover:bg-indigo-100 gap-1.5 shadow-xs"
                          title="Verify outcome with Razorpay pre-flight check"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Reconcile Gateway
                        </Button>
                      ) : (
                        <Button variant="outline" size="sm" disabled className="text-emerald-700 bg-emerald-50 border-emerald-200">
                          <CheckCircle2 className="h-4 w-4 mr-1" />
                          Completed
                        </Button>
                      )}

                      {hasMultipleAttempts && (
                        <Button
                          variant="ghost"
                          size="sm"
                          onClick={() => toggleExpand(payment.id)}
                          className="text-gray-500 hover:text-gray-900"
                          title="View all payment attempts for this order"
                        >
                          {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </Button>
                      )}
                    </div>
                  </div>
                </div>

                {/* ── Multi-payment Attempt History Drawer ── */}
                {hasMultipleAttempts && isExpanded && (
                  <div className="bg-gray-50 px-6 py-4 border-t border-gray-100">
                    <p className="text-xs font-semibold text-gray-700 mb-2">
                      Payment History for Order #ORD-{String(payment.orderId).padStart(3, "0")} (Targeting Selected Attempt #{payment.id}):
                    </p>
                    <div className="space-y-2">
                      {orderAttempts.map((attempt) => {
                        const isCurrent = attempt.id === payment.id
                        return (
                          <div
                            key={attempt.id}
                            className={`flex items-center justify-between text-xs p-2 rounded-lg border ${
                              isCurrent
                                ? "bg-white border-[#6B8E23]/40 shadow-xs"
                                : "bg-gray-100/70 border-gray-200 text-gray-600"
                            }`}
                          >
                            <div className="flex items-center gap-2">
                              <Badge
                                variant="outline"
                                className={
                                  attempt.status === "REFUND_PENDING"
                                    ? "bg-amber-50 text-amber-800 border-amber-300"
                                    : attempt.status === "REFUNDED"
                                    ? "bg-emerald-50 text-emerald-800 border-emerald-300"
                                    : attempt.status === "CAPTURED"
                                    ? "bg-blue-50 text-blue-800 border-blue-300"
                                    : "bg-gray-100 text-gray-600"
                                }
                              >
                                {attempt.status}
                              </Badge>
                              <span className="font-mono text-gray-700">
                                {attempt.providerPaymentId || attempt.providerOrderId || `Attempt #${attempt.id}`}
                              </span>
                              {isCurrent && (
                                <span className="text-[10px] bg-[#6B8E23]/10 text-[#6B8E23] px-2 py-0.5 rounded font-semibold">
                                  Current Selected Target
                                </span>
                              )}
                            </div>
                            <div className="text-right">
                              <span className="font-medium text-gray-800">
                                ₹{(attempt.amountPaise / 100).toFixed(2)}
                              </span>
                              <span className="text-gray-400 ml-2">
                                {new Date(attempt.createdAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}
                              </span>
                            </div>
                          </div>
                        )
                      })}
                    </div>
                  </div>
                )}
              </Card>
            )
          })}
        </div>
      )}

      {/* ── Confirmation Modal ── */}
      {selectedPayment && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 backdrop-blur-xs p-4">
          <div className="bg-white rounded-2xl max-w-lg w-full p-6 shadow-2xl border border-gray-200 space-y-4 animate-in fade-in zoom-in-95 duration-150">
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <RotateCcw className="h-5 w-5" />
                </div>
                <div>
                  <h3 className="text-lg font-bold text-gray-900">Confirm Gateway Refund</h3>
                  <p className="text-xs text-gray-500">This action calls the Razorpay API to return funds.</p>
                </div>
              </div>
              <button
                onClick={() => !isProcessing && setSelectedPayment(null)}
                disabled={isProcessing}
                className="text-gray-400 hover:text-gray-600 rounded-lg p-1"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="bg-gray-50 rounded-xl p-4 space-y-2 border border-gray-200 text-xs text-gray-700">
              <div className="flex justify-between">
                <span className="text-gray-500">Order ID:</span>
                <span className="font-semibold text-gray-900">#ORD-{String(selectedPayment.orderId).padStart(3, "0")}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Customer:</span>
                <span className="font-semibold text-gray-900">
                  {selectedPayment.user?.name} ({selectedPayment.user?.email})
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-gray-500">Razorpay Payment ID:</span>
                <code className="font-mono bg-white px-1.5 py-0.5 rounded border border-gray-200 text-gray-800">
                  {selectedPayment.providerPaymentId}
                </code>
              </div>
              <div className="flex justify-between border-t border-gray-200 pt-2 text-sm">
                <span className="font-bold text-gray-900">Refund Amount:</span>
                <span className="font-bold text-[#6B8E23] text-base">
                  ₹{(selectedPayment.amountPaise / 100).toFixed(2)}
                </span>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs font-semibold text-gray-700">Internal Audit Note / Reason</label>
              <input
                type="text"
                value={refundReason}
                onChange={(e) => setRefundReason(e.target.value)}
                disabled={isProcessing}
                className="w-full rounded-xl border border-gray-300 p-2.5 text-xs focus:border-[#6B8E23] focus:outline-none focus:ring-1 focus:ring-[#6B8E23]"
                placeholder="Reason for refund..."
              />
            </div>

            <div className="p-3 bg-amber-50 rounded-xl border border-amber-200 text-[11px] text-amber-800 flex items-start gap-2">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" />
              <span>
                Funds will be reversed directly to the customer&apos;s original payment method via Razorpay. This process is irreversible once confirmed.
              </span>
            </div>

            <div className="flex items-center justify-end gap-3 pt-2">
              <Button
                variant="outline"
                size="sm"
                onClick={() => setSelectedPayment(null)}
                disabled={isProcessing}
              >
                Cancel
              </Button>
              <Button
                size="sm"
                onClick={handleExecuteRefund}
                disabled={isProcessing}
                className="bg-[#6B8E23] hover:bg-[#556B2F] text-white gap-2"
              >
                {isProcessing ? (
                  <>
                    <RefreshCw className="h-4 w-4 animate-spin" />
                    Executing Gateway Refund...
                  </>
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    Confirm & Execute Refund
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}
