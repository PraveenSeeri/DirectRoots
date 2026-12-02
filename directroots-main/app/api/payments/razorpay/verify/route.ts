import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
import { createHmac, timingSafeEqual } from "node:crypto"

export const runtime = "nodejs"

// ─── POST /api/payments/razorpay/verify ──────────────────────────────────────
// Verifies Razorpay checkout signature with shared Order row-locking.
// Protects against race conditions if customer cancelled while checkout was open.
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const secret = process.env.RAZORPAY_KEY_SECRET
  if (!secret) return NextResponse.json({ error: "Payment provider is not configured." }, { status: 503 })

  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = await req.json()
    if (![razorpay_order_id, razorpay_payment_id, razorpay_signature].every((v) => typeof v === "string" && v.length < 200)) {
      return NextResponse.json({ error: "Invalid payment response." }, { status: 400 })
    }

    const payment = await prisma.payment.findFirst({
      where: { providerOrderId: razorpay_order_id, userId: Number(session.user.id) },
    })
    if (!payment) return NextResponse.json({ error: "Payment session not found." }, { status: 404 })

    // Verify HMAC-SHA256 signature using timingSafeEqual
    const expected = createHmac("sha256", secret).update(`${razorpay_order_id}|${razorpay_payment_id}`).digest()
    const received = Buffer.from(razorpay_signature, "hex")
    if (received.length !== expected.length || !timingSafeEqual(received, expected)) {
      return NextResponse.json({ error: "Payment signature verification failed." }, { status: 400 })
    }

    // Shared Order-row locking protocol
    const verifyResult = await prisma.$transaction(async (tx) => {
      if (payment.orderId) {
        const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string }>>`
          SELECT "id", "status" 
          FROM "Order" 
          WHERE "id" = ${payment.orderId} 
          FOR UPDATE;
        `
        const orderStatus = lockedOrders?.[0]?.status

        // Re-read live payment under the lock
        const livePayment = await tx.payment.findUnique({
          where: { id: payment.id },
          select: { id: true, status: true },
        })

        if (!livePayment) throw new Error("Payment record missing.")

        if (orderStatus === "CANCELLED") {
          // If order was already cancelled, do not mark AUTHORIZED
          // Preserve REFUND_PENDING or REFUNDED if webhook already processed
          if (!["REFUND_PENDING", "REFUNDED"].includes(livePayment.status)) {
            await tx.payment.update({
              where: { id: payment.id },
              data: {
                providerPaymentId: razorpay_payment_id,
                signatureVerified: true,
                status: "CANCELLED",
              },
            })
          }
          return { status: "CANCELLED", orderCancelled: true }
        }

        // Active order: conditionally update to AUTHORIZED from CREATED
        await tx.payment.updateMany({
          where: { id: payment.id, status: "CREATED" },
          data: {
            providerPaymentId: razorpay_payment_id,
            signatureVerified: true,
            status: "AUTHORIZED",
          },
        })

        return { status: "AUTHORIZED", orderCancelled: false }
      }

      // Standalone payment without orderId: update directly
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          providerPaymentId: razorpay_payment_id,
          signatureVerified: true,
          status: "AUTHORIZED",
        },
      })
      return { status: "AUTHORIZED", orderCancelled: false }
    })

    if (verifyResult.orderCancelled) {
      return NextResponse.json({
        verified: true,
        status: "CANCELLED",
        message: "Payment signature verified, but order was cancelled.",
      })
    }

    return NextResponse.json({
      verified: true,
      status: "AUTHORIZED",
      message: "Payment signature verified. Capture/webhook reconciliation is still required before marking an order paid.",
    })
  } catch (e) {
    console.error("payment verify error", e)
    return NextResponse.json({ error: "Could not verify payment." }, { status: 500 })
  }
}
