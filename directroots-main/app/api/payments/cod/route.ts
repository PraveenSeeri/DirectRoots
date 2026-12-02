import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const runtime = "nodejs"

// ─── POST /api/payments/cod ──────────────────────────────────────────────────
// Selects Cash on Delivery for a PENDING order with shared Order row-locking.
// Prevents attaching payment to cancelled or processed orders.
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in required." }, { status: 401 })

  const userId = Number(session.user.id)
  if (isNaN(userId) || userId <= 0) return NextResponse.json({ error: "Invalid account." }, { status: 400 })

  try {
    const { orderId } = await req.json()
    const oId = Number(orderId)
    if (isNaN(oId) || oId <= 0) return NextResponse.json({ error: "Invalid order ID." }, { status: 400 })

    const payment = await prisma.$transaction(async (tx) => {
      // Shared Order row-lock: serialize against concurrent cancellation
      const lockedOrders = await tx.$queryRaw<Array<{ id: number; status: string; userId: number; total: number }>>`
        SELECT "id", "status", "userId", "total" 
        FROM "Order" 
        WHERE "id" = ${oId} 
        FOR UPDATE;
      `

      if (!lockedOrders || lockedOrders.length === 0) {
        throw new Error("Order not found.")
      }

      const order = lockedOrders[0]

      if (order.userId !== userId) {
        throw new Error("Access denied: You do not own this order.")
      }

      if (order.status !== "PENDING") {
        throw new Error(`Cannot select COD: Order is in '${order.status}' status (must be PENDING).`)
      }

      const existing = await tx.payment.findFirst({
        where: { orderId: order.id, provider: "COD", status: "COD_PENDING" },
      })
      if (existing) {
        return { paymentId: existing.id, status: existing.status }
      }

      const created = await tx.payment.create({
        data: {
          userId: userId,
          orderId: order.id,
          provider: "COD",
          amountPaise: Math.round(order.total * 100),
          status: "COD_PENDING",
        },
      })
      return { paymentId: created.id, status: created.status }
    })

    return NextResponse.json(payment, { status: 201 })
  } catch (error) {
    const message = error instanceof Error ? error.message : "Unable to select Cash on Delivery."
    const status = message.includes("not found") ? 404 : message.includes("Access denied") ? 403 : 400
    return NextResponse.json({ error: message }, { status })
  }
}
