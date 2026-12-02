import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { prisma } from "@/lib/prisma"
import { authOptions } from "../../../auth/[...nextauth]/route"

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) {
    return NextResponse.json({ error: "Sign in required." }, { status: 401 })
  }

  if (session.user.role !== "FARMER" && session.user.role !== "ARTISAN") {
    return NextResponse.json({ error: "Access denied." }, { status: 403 })
  }

  const farmerId = Number(session.user.id)

  if (!Number.isSafeInteger(farmerId) || farmerId <= 0) {
    return NextResponse.json({ error: "Invalid account." }, { status: 400 })
  }

  try {
    const body = await req.json()
    const orderId = Number(body.orderId)

    if (!Number.isSafeInteger(orderId) || orderId <= 0) {
      return NextResponse.json({ error: "Valid order ID is required." }, { status: 400 })
    }

    const result = await prisma.$transaction(async (tx) => {
      const order = await tx.order.findFirst({
        where: {
          id: orderId,
          status: "DELIVERED",
          items: { some: { product: { farmerId } } },
        },
        include: {
          items: {
            select: { product: { select: { farmerId: true } } },
          },
          payments: {
            where: { provider: "COD", status: "COD_PENDING" },
            select: { id: true },
          },
        },
      })

      if (!order) {
        throw new Error("Delivered order not found or access denied.")
      }

      if (
        order.items.length === 0 ||
        order.items.some((item) => item.product.farmerId !== farmerId)
      ) {
        throw new Error("This order contains products from multiple sellers. Payment must be reconciled separately.")
      }

      if (order.payments.length !== 1) {
        throw new Error("Exactly one pending COD payment is required.")
      }

      const updated = await tx.payment.updateMany({
        where: {
          id: order.payments[0].id,
          orderId: order.id,
          userId: order.userId,
          provider: "COD",
          status: "COD_PENDING",
        },
        data: {
          status: "CAPTURED",
        },
      })

      if (updated.count !== 1) {
        throw new Error("Payment was already processed or is no longer pending.")
      }

      return { orderId: order.id, paymentStatus: "CAPTURED" }
    })

    return NextResponse.json({
      success: true,
      message: "Cash collection confirmed.",
      ...result,
    })
  } catch (error) {
    const message = error instanceof Error
      ? error.message
      : "Unable to confirm cash collection."

    const status = message.includes("not found") ? 404 : 400
    return NextResponse.json({ error: message }, { status })
  }
}