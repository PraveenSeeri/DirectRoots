import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getPublicAnonymizedLocation } from "@/lib/location"
import { requireCustomerSession } from "@/lib/customer-data"

export const dynamic = "force-dynamic"

const STATUS_TIMELINE = [
  { key: "PENDING", label: "Order Placed", description: "Order received and awaiting producer preparation." },
  { key: "PREPARING", label: "Preparing", description: "Producer is harvesting, packing, and preparing your items." },
  { key: "OUT_FOR_DELIVERY", label: "Out for Delivery", description: "Order is on the way to your address or pickup point." },
  { key: "DELIVERED", label: "Delivered", description: "Order has been delivered successfully." },
] as const

export async function GET(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  const { id } = await context.params
  const orderId = Number.parseInt(id, 10)
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 })
  }

  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId: auth.userId },
      include: {
        payments: {
          orderBy: { createdAt: "desc" },
          select: {
            id: true,
            provider: true,
            providerOrderId: true,
            providerPaymentId: true,
            amountPaise: true,
            currency: true,
            status: true,
            signatureVerified: true,
            refundReference: true,
            refundedAt: true,
            createdAt: true,
            updatedAt: true,
          },
        },
        pickupPoint: {
          select: {
            id: true,
            name: true,
            address: true,
            landmark: true,
            operatingHours: true,
            contactPhone: true,
          },
        },
        pickupSlot: {
          select: { id: true, startTime: true, endTime: true },
        },
        items: {
          include: {
            product: {
              select: {
                id: true,
                name: true,
                category: true,
                unit: true,
                imageUrl: true,
                stock: true,
                price: true,
                farmer: {
                  select: {
                    id: true,
                    name: true,
                    farmName: true,
                    profileImage: true,
                    address: true,
                  },
                },
              },
            },
          },
        },
      },
    })

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 })
    }

    const itemsSubtotal =
      Math.round(order.items.reduce((sum, item) => sum + item.price * item.quantity, 0) * 100) / 100
    const deliveryFee =
      order.deliveryType === "PICKUP_POINT"
        ? 0
        : Math.max(0, Math.round((order.total - itemsSubtotal) * 100) / 100)

    const currentStepIndex = STATUS_TIMELINE.findIndex((s) => s.key === order.status)
    const timeline = STATUS_TIMELINE.map((step, index) => ({
      ...step,
      completed: order.status !== "CANCELLED" && currentStepIndex >= index,
      current: order.status === step.key,
    }))

    return NextResponse.json({
      order: {
        id: order.id,
        total: order.total,
        itemsSubtotal,
        deliveryFee,
        status: order.status,
        deliveryType: order.deliveryType,
        deliveryAddress: order.deliveryAddress,
        createdAt: order.createdAt,
        updatedAt: order.createdAt,
        pickupPoint: order.pickupPoint,
        pickupSlot: order.pickupSlot,
        payments: order.payments,
        canCancel: order.status === "PENDING",
        canReview: order.status === "DELIVERED",
        items: order.items.map((item) => ({
          id: item.id,
          productId: item.productId,
          quantity: item.quantity,
          priceAtPurchase: item.price,
          lineTotal: Math.round(item.price * item.quantity * 100) / 100,
          status: item.status,
          product: item.product
            ? {
                id: item.product.id,
                name: item.product.name,
                category: item.product.category,
                unit: item.product.unit,
                imageUrl: item.product.imageUrl,
                currentPrice: item.product.price,
                currentStock: item.product.stock,
                farmer: {
                  id: item.product.farmer.id,
                  name: item.product.farmer.farmName || item.product.farmer.name,
                  location: getPublicAnonymizedLocation(item.product.farmer.address),
                },
              }
            : null,
        })),
      },
      timeline,
    })
  } catch (error) {
    console.error("[GET /api/customer/orders/[id]]", error)
    return NextResponse.json({ error: "Failed to load order details." }, { status: 500 })
  }
}
