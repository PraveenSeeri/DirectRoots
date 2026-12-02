import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const runtime = "nodejs"

// ─── POST /api/orders/[id]/cancel ───────────────────────────────────────────
// Authenticated customer endpoint to cancel an eligible PENDING order.
// Uses an exclusive Order row-lock to atomically transition Order and OrderItems
// to CANCELLED, restore inventory exactly once, and route payments safely.
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 })
  }

  const userId = parseInt(session.user.id)
  if (isNaN(userId) || userId <= 0) {
    return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
  }

  const { id: rawId } = await params
  const orderId = parseInt(rawId)
  if (isNaN(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 })
  }

  try {
    const result = await prisma.$transaction(
      async (tx) => {
        // 1. Acquire exclusive row-level write lock on the Order record
      // Serializes concurrent cancellations, webhooks, and payment verification
      const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string; userId: number }>>`
        SELECT "id", "status", "userId" 
        FROM "Order" 
        WHERE "id" = ${orderId} 
        FOR UPDATE;
      `

      if (!lockedOrders || lockedOrders.length === 0) {
        throw new Error("Order not found.")
      }

      const lockedOrder = lockedOrders[0]

      // 2. Ownership verification: authenticated customer must own the order
      if (lockedOrder.userId !== userId) {
        throw new Error("Access denied: You do not own this order.")
      }

      // 3. State verification: only PENDING orders can be cancelled
      if (lockedOrder.status !== "PENDING") {
        throw new Error(`Order cannot be cancelled. Current status is '${lockedOrder.status}' (only PENDING orders can be cancelled).`)
      }

      // 4. Atomically transition Order status to CANCELLED
      await tx.order.update({
        where: { id: orderId },
        data: { status: "CANCELLED" },
      })

      // 5. Atomically transition all associated OrderItem records to CANCELLED
      await tx.orderItem.updateMany({
        where: { orderId: orderId },
        data: { status: "CANCELLED" },
      })

      // 6. Restore product inventory exactly once
      const items = await tx.orderItem.findMany({
        where: { orderId: orderId },
        select: { productId: true, quantity: true },
      })

      for (const item of items) {
        await tx.product.update({
          where: { id: item.productId },
          data: { stock: { increment: item.quantity } },
        })
      }

      // 7. Conditional payment status transitions (live database state, never stale in-memory)
      // 7a. If payment was settled (CAPTURED), flag for administrator manual refund
      await tx.payment.updateMany({
        where: {
          orderId: orderId,
          status: "CAPTURED",
        },
        data: {
          status: "REFUND_PENDING",
        },
      })

      // 7b. If no funds were settled (CREATED, COD_PENDING, FAILED, AUTHORIZED), mark CANCELLED
      // Terminal states (REFUND_PENDING, REFUNDED) are strictly excluded from being overwritten
      await tx.payment.updateMany({
        where: {
          orderId: orderId,
          status: { in: ["CREATED", "COD_PENDING", "FAILED", "AUTHORIZED"] },
        },
        data: {
          status: "CANCELLED",
        },
      })

      return { orderId }
    },
    {
      maxWait: 15000,
      timeout: 30000,
    })

    return NextResponse.json({
      success: true,
      message: "Order successfully cancelled and inventory restored.",
      orderId: result.orderId,
    })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Cancellation failed."
    const status = message.includes("not found") ? 404 : message.includes("Access denied") ? 403 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
