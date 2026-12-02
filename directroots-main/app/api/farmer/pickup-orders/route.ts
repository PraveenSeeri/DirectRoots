// directroots-main/app/api/farmer/pickup-orders/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export async function GET() {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (
      session.user.role !== "FARMER" &&
      session.user.role !== "ARTISAN" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json({ error: "Access denied." }, { status: 403 })
    }

    const farmerId = parseInt(session.user.id)
    const isAdmin = session.user.role === "ADMIN"

    // Fetch active pickup points that have orders containing products from this farmer
    const pickupOrders = await prisma.order.findMany({
      where: {
        deliveryType: "PICKUP_POINT",
        status: { not: "CANCELLED" },
        ...(isAdmin
          ? {}
          : {
              items: {
                some: {
                  product: { farmerId },
                },
              },
            }),
      },
      include: {
        pickupPoint: true,
        pickupSlot: true,
        user: { select: { id: true, name: true, email: true } },
        items: {
          where: isAdmin ? {} : { product: { farmerId } },
          include: {
            product: { select: { id: true, name: true, unit: true, price: true } },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    // Group by Pickup Point
    const groupedMap = new Map<
      number,
      {
        point: (typeof pickupOrders)[number]["pickupPoint"]
        orders: Array<{
          orderId: number
          createdAt: Date
          status: string
          customerName: string
          slot: string
          items: Array<{ name: string; quantity: number; unit: string }>
        }>
        totalItems: number
      }
    >()

    for (const order of pickupOrders) {
      if (!order.pickupPoint) continue
      const pId = order.pickupPoint.id
      const entry = groupedMap.get(pId) || {
        point: order.pickupPoint,
        orders: [],
        totalItems: 0,
      }
      entry.orders.push({
        orderId: order.id,
        createdAt: order.createdAt,
        status: order.status,
        customerName: order.user?.name || "Customer",
        slot: order.pickupSlot
          ? `${order.pickupSlot.startTime} - ${order.pickupSlot.endTime}`
          : "Standard Hours",
        items: order.items.map((it) => ({
          name: it.product.name,
          quantity: it.quantity,
          unit: it.product.unit,
        })),
      })
      entry.totalItems += order.items.reduce((s, it) => s + it.quantity, 0)
      groupedMap.set(pId, entry)
    }

    return NextResponse.json(Array.from(groupedMap.values()))
  } catch (error) {
    console.error("[GET /api/farmer/pickup-orders]", error)
    return NextResponse.json({ error: "Failed to load consolidated pickup orders." }, { status: 500 })
  }
}
