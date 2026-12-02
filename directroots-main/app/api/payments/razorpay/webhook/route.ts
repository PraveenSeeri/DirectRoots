import { NextResponse } from "next/server"
import { createHmac, timingSafeEqual } from "node:crypto"
import { prisma } from "@/lib/prisma"

export const runtime = "nodejs"

// ─── POST /api/payments/razorpay/webhook ─────────────────────────────────────
// Razorpay webhook endpoint with shared Order row-locking.
// Prevents race conditions between order cancellation and delayed payment.captured.
// Guarantees that completed refunds (REFUNDED) and active refund queues (REFUND_PENDING)
// can never be overwritten by late, duplicate, or out-of-order events.
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  const secret = process.env.RAZORPAY_WEBHOOK_SECRET
  if (!secret) return NextResponse.json({ error: "Webhook is not configured." }, { status: 503 })

  const raw = await req.text()
  const signature = req.headers.get("x-razorpay-signature") || ""
  const expected = createHmac("sha256", secret).update(raw).digest()
  let received: Buffer
  try {
    received = Buffer.from(signature, "hex")
  } catch {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 })
  }

  if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
    return NextResponse.json({ error: "Invalid signature." }, { status: 400 })
  }

  try {
    const event = JSON.parse(raw)
    const entity = event.payload?.payment?.entity

    if (!entity?.order_id) {
      return NextResponse.json({ received: true })
    }

    await prisma.$transaction(async (tx) => {
      // 1. Identify target payment and order linkage
      const initialPayment = await tx.payment.findFirst({
        where: { providerOrderId: entity.order_id, provider: "RAZORPAY" },
        select: { id: true, orderId: true },
      })

      if (!initialPayment || !initialPayment.orderId) {
        console.warn(`[WEBHOOK] No associated order found for providerOrderId: ${entity.order_id}`)
        return
      }

      // 2. ACQUIRE EXCLUSIVE ROW LOCK ON THE PARENT ORDER FIRST
      // Enforces strict serialization with any concurrent cancellation or checkout
      const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string }>>`
        SELECT "id", "status" 
        FROM "Order" 
        WHERE "id" = ${initialPayment.orderId} 
        FOR UPDATE;
      `

      if (!lockedOrders || lockedOrders.length === 0) return
      const orderStatus = lockedOrders[0].status

      // 3. RE-READ LIVE PAYMENT UNDER THE EXCLUSIVE LOCK
      const livePayment = await tx.payment.findUnique({
        where: { id: initialPayment.id },
        select: { id: true, status: true, providerPaymentId: true },
      })

      if (!livePayment) return

      // 4. TERMINAL STATE GUARD: Never overwrite REFUNDED, REFUND_PENDING, or REFUND_PROCESSING
      if (livePayment.status === "REFUNDED" || livePayment.status === "REFUND_PENDING" || livePayment.status === "REFUND_PROCESSING") {
        if (!livePayment.providerPaymentId && entity.id) {
          await tx.payment.update({
            where: { id: livePayment.id },
            data: { providerPaymentId: entity.id, signatureVerified: true },
          })
        }
        return // IDEMPOTENT EXIT: Terminal and active refund states are strictly immutable
      }

      // 5. PROCESS payment.captured
      if (event.event === "payment.captured" && entity.id) {
        if (orderStatus === "CANCELLED") {
          // ORDER WAS CANCELLED: Captured funds MUST route to REFUND_PENDING
          // Strict SQL condition guarantees active refund states can NEVER be overwritten
          await tx.payment.updateMany({
            where: {
              id: livePayment.id,
              status: { notIn: ["REFUND_PENDING", "REFUNDED", "REFUND_PROCESSING"] },
            },
            data: {
              providerPaymentId: entity.id,
              signatureVerified: true,
              status: "REFUND_PENDING",
            },
          })
          console.warn(`[REFUND REQUIRED] Captured payment ${entity.id} received for cancelled Order #${initialPayment.orderId}. Routed to REFUND_PENDING.`)
        } else {
          // ACTIVE ORDER: Transition to CAPTURED conditionally from CREATED or AUTHORIZED
          await tx.payment.updateMany({
            where: {
              id: livePayment.id,
              status: { in: ["CREATED", "AUTHORIZED"] },
            },
            data: {
              providerPaymentId: entity.id,
              signatureVerified: true,
              status: "CAPTURED",
            },
          })
        }
      }

      // 6. PROCESS payment.failed
      else if (event.event === "payment.failed") {
        // Transition to FAILED ONLY if currently CREATED or AUTHORIZED
        // NEVER overwrite CAPTURED, REFUND_PENDING, REFUNDED, or CANCELLED
        await tx.payment.updateMany({
          where: {
            id: livePayment.id,
            status: { in: ["CREATED", "AUTHORIZED"] },
          },
          data: {
            status: "FAILED",
          },
        })
      }
    })

    return NextResponse.json({ received: true })
  } catch (err) {
    console.error("[WEBHOOK ERROR]", err)
    return NextResponse.json({ error: "Webhook processing failed." }, { status: 500 })
  }
}
