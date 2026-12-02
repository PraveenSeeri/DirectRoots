import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
import { randomBytes, createHash } from "node:crypto"

export const runtime = "nodejs"

// ─── ADMIN AUTHORIZATION GUARD ───────────────────────────────────────────────
async function requireAdmin() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id || session.user.role !== "ADMIN") {
    return null
  }
  return session
}

// ─── STABLE DETERMINISTIC IDEMPOTENCY KEY GENERATION ─────────────────────────
// Generates a deterministic SHA-256 idempotency key adhering to Razorpay's
// official X-Refund-Idempotency contract: exactly 64 chars, ^[a-zA-Z0-9_-]{10,64}$.
// Built strictly from immutable database identifiers (version prefix, order ID,
// payment ID, sanitized provider payment ID). Zero dependency on admin, time, or random.
export function generateStableIdempotencyKey(orderId: number, paymentId: number, providerPaymentId: string): string {
  const cleanPayId = providerPaymentId.replace(/[^a-zA-Z0-9_-]/g, "")
  const rawInput = `dr_rfnd_v1:${orderId}:${paymentId}:${cleanPayId}`
  const hash = createHash("sha256").update(rawInput).digest("hex")
  return `dr_rfnd_${hash.slice(0, 56)}`
}

// ─── GET /api/admin/refunds ──────────────────────────────────────────────────
// Returns all payments requiring refund action (REFUND_PENDING, REFUND_PROCESSING)
// and audit history (REFUNDED).
// ─────────────────────────────────────────────────────────────────────────────
export async function GET(req: Request) {
  const admin = await requireAdmin()
  if (!admin) {
    return NextResponse.json({ error: "Access denied: Administrator privileges required." }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const statusFilter = searchParams.get("status") || "PENDING"

  try {
    const whereClause: { status?: string | { in: string[] } } = {}
    if (statusFilter === "ALL") {
      whereClause.status = { in: ["REFUND_PENDING", "REFUND_PROCESSING", "REFUNDED"] }
    } else if (statusFilter === "REFUNDED") {
      whereClause.status = "REFUNDED"
    } else {
      whereClause.status = { in: ["REFUND_PENDING", "REFUND_PROCESSING"] }
    }

    const [payments, pendingCount, pendingSum, refundedCount, refundedSum] = await Promise.all([
      prisma.payment.findMany({
        where: whereClause,
        orderBy: { updatedAt: "desc" },
        include: {
          user: {
            select: { id: true, name: true, email: true, address: true },
          },
          order: {
            include: {
              items: {
                include: {
                  product: { select: { id: true, name: true, imageUrl: true } },
                },
              },
              payments: {
                select: {
                  id: true,
                  provider: true,
                  status: true,
                  amountPaise: true,
                  providerOrderId: true,
                  providerPaymentId: true,
                  refundReference: true,
                  createdAt: true,
                  updatedAt: true,
                },
                orderBy: { createdAt: "desc" },
              },
            },
          },
        },
      }),
      prisma.payment.count({ where: { status: { in: ["REFUND_PENDING", "REFUND_PROCESSING"] } } }),
      prisma.payment.aggregate({
        where: { status: { in: ["REFUND_PENDING", "REFUND_PROCESSING"] } },
        _sum: { amountPaise: true },
      }),
      prisma.payment.count({ where: { status: "REFUNDED" } }),
      prisma.payment.aggregate({
        where: { status: "REFUNDED" },
        _sum: { amountPaise: true },
      }),
    ])

    // Sanitize payments so internal LEASE ownership tokens are NEVER exposed.
    // Return refundReference only for confirmed REFUNDED payments; otherwise return null.
    const sanitizedPayments = payments.map((p) => ({
      ...p,
      refundReference: p.status === "REFUNDED" ? p.refundReference : null,
      order: p.order
        ? {
            ...p.order,
            payments: p.order.payments?.map((op) => ({
              ...op,
              refundReference: op.status === "REFUNDED" ? op.refundReference : null,
            })),
          }
        : p.order,
    }))

    return NextResponse.json({
      payments: sanitizedPayments,
      summary: {
        pendingCount,
        pendingAmountRupees: (pendingSum._sum.amountPaise ?? 0) / 100,
        refundedCount,
        refundedAmountRupees: (refundedSum._sum.amountPaise ?? 0) / 100,
      },
    })
  } catch (error) {
    console.error("[ADMIN REFUNDS GET ERROR]", error)
    return NextResponse.json({ error: "Failed to load refund records." }, { status: 500 })
  }
}

// ─── POST /api/admin/refunds ─────────────────────────────────────────────────
// Stage 2.1 Hardened Refund Execution Engine:
// 1. Phase 1 Micro-Tx (<5ms): Locks, validates, claims REFUND_PROCESSING with ownershipToken.
// 2. Gateway I/O (No DB Locks): Pre-flight check GET /refunds, then POST /refund with X-Refund-Idempotency.
// 3. Phase 3 Micro-Tx (<5ms): Validates ownershipToken and finalizes state (REFUNDED or rollback).
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  const admin = await requireAdmin()
  if (!admin) {
    return NextResponse.json({ error: "Access denied: Administrator privileges required." }, { status: 403 })
  }

  const keyId = process.env.RAZORPAY_KEY_ID
  const keySecret = process.env.RAZORPAY_KEY_SECRET

  if (!keyId || !keySecret) {
    return NextResponse.json({
      error: "Payment gateway credentials (RAZORPAY_KEY_ID / RAZORPAY_KEY_SECRET) are not configured on the server.",
    }, { status: 503 })
  }

  const body = await req.json().catch(() => ({}))
  const { paymentId: rawPaymentId, orderId: rawOrderId, action } = body

  const paymentId = Number(rawPaymentId)
  const orderId = Number(rawOrderId)

  if (isNaN(paymentId) || paymentId <= 0 || isNaN(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "Valid paymentId and orderId are required." }, { status: 400 })
  }

  // Generate cryptographically unique operation ownership token prefixed with LEASE:
  const ownershipToken = `LEASE:claim_${Date.now()}_${randomBytes(8).toString("hex")}`

  // ───────────────────────────────────────────────────────────────────────────
  // PHASE 1: MICRO-TRANSACTION (<5ms DB DURATION)
  // Lock Order + Payment, validate status & lease, atomically claim REFUND_PROCESSING
  // ───────────────────────────────────────────────────────────────────────────
  let claimedPayment: {
    id: number
    orderId: number
    provider: string
    providerPaymentId: string
    amountPaise: number
    status: string
    refundReference: string | null
    refundedAt: Date | null
  }

  try {
    const claimResult = await prisma.$transaction(async (tx) => {
      // 1. Lock parent Order row first (consistent locking order)
      const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string }>>`
        SELECT "id", "status" FROM "Order" WHERE "id" = ${orderId} FOR UPDATE;
      `
      if (!lockedOrders || lockedOrders.length === 0) {
        throw new Error("Order not found.")
      }
      if (lockedOrders[0].status !== "CANCELLED") {
        throw new Error(`Order #${orderId} is not cancelled. Current status is '${lockedOrders[0].status}'.`)
      }

      // 2. Lock Payment row second
      const lockedPayments = await tx.$queryRaw<Array<{
        id: number
        orderId: number | null
        status: string
        provider: string
        providerPaymentId: string | null
        amountPaise: number
        refundReference: string | null
        refundedAt: Date | null
        updatedAt: Date
      }>>`
        SELECT "id", "orderId", "status", "provider", "providerPaymentId", "amountPaise", "refundReference", "refundedAt", "updatedAt"
        FROM "Payment"
        WHERE "id" = ${paymentId} AND "orderId" = ${orderId}
        FOR UPDATE;
      `
      if (!lockedPayments || lockedPayments.length === 0) {
        throw new Error("Payment record not found or does not belong to this order.")
      }

      const p = lockedPayments[0]

      // Terminal state guard: Already refunded
      if (p.status === "REFUNDED") {
        return {
          type: "ALREADY_REFUNDED" as const,
          payment: p,
        }
      }

      // Check active or stale in-flight operations
      if (p.status === "REFUND_PROCESSING") {
        const elapsedMs = Date.now() - new Date(p.updatedAt).getTime()
        if (elapsedMs < 60_000 && action !== "FORCE_RECONCILE") {
          return {
            type: "IN_FLIGHT" as const,
            elapsedSeconds: Math.round(elapsedMs / 1000),
          }
        }

        // Stale lease (>60s) or explicit reconciliation: Assign new ownershipToken
        await tx.payment.update({
          where: { id: p.id },
          data: {
            refundReference: ownershipToken,
            updatedAt: new Date(),
          },
        })

        return {
          type: "CLAIMED" as const,
          payment: {
            ...p,
            orderId: p.orderId!,
            providerPaymentId: p.providerPaymentId!,
          },
        }
      }

      if (p.status !== "REFUND_PENDING") {
        throw new Error(`Payment cannot be refunded. Current status is '${p.status}' (must be REFUND_PENDING).`)
      }

      if (p.provider !== "RAZORPAY") {
        throw new Error(`Unsupported refund provider '${p.provider}'. Only Razorpay payments can be refunded via gateway.`)
      }

      if (!p.providerPaymentId) {
        throw new Error("Payment is missing the gateway transaction identifier (providerPaymentId).")
      }

      // Atomically claim REFUND_PROCESSING with ownershipToken
      await tx.payment.update({
        where: { id: p.id },
        data: {
          status: "REFUND_PROCESSING",
          refundReference: ownershipToken,
          updatedAt: new Date(),
        },
      })

      return {
        type: "CLAIMED" as const,
        payment: {
          ...p,
          orderId: p.orderId!,
          providerPaymentId: p.providerPaymentId!,
        },
      }
    })

    if (claimResult.type === "ALREADY_REFUNDED") {
      return NextResponse.json({
        alreadyRefunded: true,
        refundReference: claimResult.payment.status === "REFUNDED" ? claimResult.payment.refundReference : null,
        refundedAt: claimResult.payment.refundedAt,
        message: `Payment #${paymentId} has already been refunded (Reference: ${claimResult.payment.refundReference || "N/A"}).`,
      })
    }

    if (claimResult.type === "IN_FLIGHT") {
      return NextResponse.json({
        error: `REFUND_IN_FLIGHT: A refund operation is actively processing for Payment #${paymentId} (${claimResult.elapsedSeconds}s elapsed). Please wait up to 60 seconds for gateway confirmation.`,
      }, { status: 409 })
    }

    claimedPayment = claimResult.payment
  } catch (claimErr) {
    const message = claimErr instanceof Error ? claimErr.message : "Failed to claim refund operation."
    const status = message.includes("not found") ? 404 : 400
    return NextResponse.json({ error: message }, { status })
  }

  // ───────────────────────────────────────────────────────────────────────────
  // PHASE 2: EXTERNAL GATEWAY I/O (ZERO DATABASE LOCKS HELD)
  // Pre-flight check -> Idempotent POST /refund -> Gateway reconciliation
  // ───────────────────────────────────────────────────────────────────────────
  const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64")
  const idempotencyKey = generateStableIdempotencyKey(orderId, paymentId, claimedPayment.providerPaymentId)

  let gatewaySuccess = false
  let resolvedRefundId = ""
  let resolvedRefundedAt = new Date()
  let failureReason = ""
  let isNetworkTimeout = false

  try {
    // ── 2A. PRE-FLIGHT RECONCILIATION ────────────────────────────────────────
    // Always check existing Razorpay refund records before initiating a POST.
    let preFlightSuccess = false
    try {
      const preFlightRes = await fetch(`https://api.razorpay.com/v1/payments/${claimedPayment.providerPaymentId}/refunds`, {
        headers: { Authorization: `Basic ${auth}` },
        signal: AbortSignal.timeout(10000),
      })

      if (preFlightRes.ok) {
        const listData = await preFlightRes.json().catch(() => ({}))
        const items = Array.isArray(listData?.items) ? listData.items : []

        // Find processed or pending refunds on Razorpay
        const processedRefund = items.find((r: { status: string }) => r.status === "processed")
        const pendingRefund = items.find((r: { status: string }) => r.status === "pending")

        if (processedRefund) {
          gatewaySuccess = true
          preFlightSuccess = true
          resolvedRefundId = processedRefund.id
          resolvedRefundedAt = processedRefund.created_at ? new Date(processedRefund.created_at * 1000) : new Date()
          console.log(`[PRE-FLIGHT] Discovered existing processed refund ${resolvedRefundId} on Razorpay for Payment #${paymentId}.`)
        } else if (pendingRefund) {
          gatewaySuccess = true
          preFlightSuccess = true
          resolvedRefundId = pendingRefund.id
          resolvedRefundedAt = pendingRefund.created_at ? new Date(pendingRefund.created_at * 1000) : new Date()
          console.log(`[PRE-FLIGHT] Discovered pending gateway refund ${resolvedRefundId} for Payment #${paymentId}.`)
        }
      }
    } catch (preFlightErr) {
      console.warn("[PRE-FLIGHT] Non-fatal pre-flight warning:", preFlightErr)
    }

    // ── 2B. EXECUTE IDEMPOTENT POST REFUND (If Pre-Flight found no refund) ───
    const isReconcileOnly = action === "RECONCILE" || action === "FORCE_RECONCILE"

    if (!preFlightSuccess && !isReconcileOnly) {
      // Deterministic, immutable payload guaranteed byte-identical across retries and different administrators
      const refundPayload = {
        amount: claimedPayment.amountPaise,
        speed: "normal",
        receipt: `dr_rcpt_${orderId}_${paymentId}`,
        notes: {
          orderId: String(orderId),
          paymentId: String(paymentId),
          refundType: "customer_cancellation",
        },
      }

      let res: Response
      try {
        res = await fetch(`https://api.razorpay.com/v1/payments/${claimedPayment.providerPaymentId}/refund`, {
          method: "POST",
          headers: {
            Authorization: `Basic ${auth}`,
            "Content-Type": "application/json",
            "X-Refund-Idempotency": idempotencyKey,
          },
          body: JSON.stringify(refundPayload),
          signal: AbortSignal.timeout(15000),
        })
      } catch (fetchErr: unknown) {
        isNetworkTimeout = fetchErr instanceof Error && fetchErr.name === "TimeoutError"
        throw new Error(isNetworkTimeout
          ? "Gateway request timed out while communicating with Razorpay. Pre-flight reconciliation will resolve the outcome on retry."
          : `Network error contacting Razorpay: ${fetchErr instanceof Error ? fetchErr.message : String(fetchErr)}`
        )
      }

      const responseData = await res.json().catch(() => ({}))

      if (res.ok && responseData.id) {
        gatewaySuccess = true
        resolvedRefundId = responseData.id
        resolvedRefundedAt = new Date()
      } else {
        // Evaluate gateway error response
        const errorDesc = (responseData?.error?.description || "").toLowerCase()
        const errorCode = responseData?.error?.code || ""
        const isAlreadyRefunded = errorDesc.includes("already refunded") || (errorCode === "BAD_REQUEST_ERROR" && errorDesc.includes("refund"))

        if (isAlreadyRefunded) {
          // Re-query refunds to capture the already-issued refund reference
          try {
            const listRes = await fetch(`https://api.razorpay.com/v1/payments/${claimedPayment.providerPaymentId}/refunds`, {
              headers: { Authorization: `Basic ${auth}` },
              signal: AbortSignal.timeout(10000),
            })
            const listData = await listRes.json().catch(() => ({}))
            const existingId = listData?.items?.[0]?.id || `rfnd_reconciled_${Date.now()}`
            const createdAt = listData?.items?.[0]?.created_at
              ? new Date(listData.items[0].created_at * 1000)
              : new Date()

            gatewaySuccess = true
            resolvedRefundId = existingId
            resolvedRefundedAt = createdAt
          } catch {
            failureReason = "Payment was already refunded on Razorpay, but refund details could not be retrieved."
          }
        } else {
          failureReason = responseData?.error?.description || responseData?.error?.code || `HTTP ${res.status}`
        }
      }
    } else if (isReconcileOnly && !preFlightSuccess && !gatewaySuccess && !failureReason) {
      failureReason = "No existing gateway refund found on Razorpay. Payment rolled back to REFUND_PENDING for retry."
    }
  } catch (gatewayErr) {
    failureReason = gatewayErr instanceof Error ? gatewayErr.message : String(gatewayErr)
  }

  // ───────────────────────────────────────────────────────────────────────────
  // PHASE 3: FINALIZE MICRO-TRANSACTION (<5ms DB DURATION)
  // Lock Payment, validate operation ownershipToken, commit final state
  // ───────────────────────────────────────────────────────────────────────────
  try {
    const finalResult = await prisma.$transaction(async (tx) => {
      // Re-read Payment with row lock to validate ownershipToken
      const lockedPayments = await tx.$queryRaw<Array<{
        id: number
        status: string
        refundReference: string | null
      }>>`
        SELECT "id", "status", "refundReference"
        FROM "Payment"
        WHERE "id" = ${paymentId}
        FOR UPDATE;
      `

      if (!lockedPayments || lockedPayments.length === 0) {
        throw new Error("Payment record vanished during finalization.")
      }

      const current = lockedPayments[0]

      // STRICT OWNERSHIP TOKEN VALIDATION:
      // Only the operation holding the active ownershipToken may finalize the payment!
      if (current.refundReference !== ownershipToken) {
        throw new Error(
          `OPERATION_OWNERSHIP_LOST: The lease for Payment #${paymentId} was superseded by another process. Finalization aborted.`
        )
      }

      if (gatewaySuccess && resolvedRefundId) {
        await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: "REFUNDED",
            refundReference: resolvedRefundId,
            refundedAt: resolvedRefundedAt,
          },
        })

        return {
          success: true,
          status: "REFUNDED",
          paymentId: paymentId,
          orderId: orderId,
          refundReference: resolvedRefundId,
          refundedAt: resolvedRefundedAt.toISOString(),
          amountPaise: claimedPayment.amountPaise,
          amountRupees: claimedPayment.amountPaise / 100,
          idempotencyKey: idempotencyKey,
          message: "Refund successfully confirmed and recorded.",
        }
      }

      // Explicit Gateway Rejection (e.g., Insufficient balance, invalid account)
      // Roll back to REFUND_PENDING and clear ownershipToken so admin can correct and retry
      if (!isNetworkTimeout) {
        await tx.payment.update({
          where: { id: paymentId },
          data: {
            status: "REFUND_PENDING",
            refundReference: null,
          },
        })

        return {
          success: false,
          status: "REFUND_PENDING",
          error: `Razorpay rejected refund: ${failureReason}`,
        }
      }

      // Uncertain / Network Timeout outcome:
      // Keep in REFUND_PROCESSING with ownershipToken so stale lease recovery (>60s)
      // and pre-flight reconciliation can safely audit on next retry without duplicate execution
      return {
        success: false,
        status: "REFUND_PROCESSING",
        error: `Gateway communication timed out. Payment remains in REFUND_PROCESSING. Use Reconcile on retry.`,
      }
    })

    if (!finalResult.success) {
      return NextResponse.json({ error: finalResult.error }, { status: finalResult.status === "REFUND_PROCESSING" ? 504 : 400 })
    }

    return NextResponse.json(finalResult)
  } catch (finalizeErr) {
    console.error("[ADMIN REFUND FINALIZATION ERROR]", finalizeErr)
    const message = finalizeErr instanceof Error ? finalizeErr.message : "Finalization failed."
    return NextResponse.json({ error: message }, { status: 500 })
  }
}
