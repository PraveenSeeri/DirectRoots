// directroots-main/app/api/orders/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { prisma } from "@/lib/prisma"
import { authOptions } from "../auth/[...nextauth]/route"
import { MAX_FARM_DELIVERY_KM } from "@/lib/config"
import { hasConfirmedLocation } from "@/lib/location"
import { calculateOrderPricing } from "@/lib/pricing"
import { parseFarmerAvailability } from "@/lib/farmer-availability"

function haversine(lat1: number, lng1: number, lat2: number, lng2: number) {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) *
    Math.cos((lat2 * Math.PI) / 180) *
    Math.sin(dLng / 2) ** 2
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
}

// ==============================================================================
// GET /api/orders
// Returns all orders for the logged-in customer, newest first.
// Items include product, farmer info, and community pickup hub details.
// ==============================================================================
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const orders = await prisma.order.findMany({
    take: 50,
    where: { userId: parseInt(session.user.id) },
    include: {
      payments: { select: { id: true, provider: true, status: true, amountPaise: true, createdAt: true } },
      pickupPoint: { select: { id: true, name: true, address: true, operatingHours: true, contactPhone: true } },
      pickupSlot: { select: { id: true, startTime: true, endTime: true } },
      items: {
        include: {
          product: {
            include: {
              farmer: {
                select: { id: true, name: true, farmName: true, profileImage: true },
              },
            },
          },
        },
      },
    },
    orderBy: { createdAt: "desc" },
  })

  return NextResponse.json(orders)
}

// ==============================================================================
// POST /api/orders
// Creates an order from the customer's cart.
// Enforces 50km seller service radius & Community Pickup Point capacity.
// ==============================================================================
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session) return NextResponse.json({ error: "Unauthorized" }, { status: 401 })

  const userId = parseInt(session.user.id)

  try {
    const body = await req.json().catch(() => ({}))
    const { deliveryAddress, deliveryLat, deliveryLng, deliveryType, pickupPointId, pickupSlotId } = body

    const isPickup = deliveryType === "PICKUP_POINT"
    const parsedPointId = pickupPointId ? parseInt(pickupPointId) : null
    const parsedSlotId = pickupSlotId ? parseInt(pickupSlotId) : null

    // Execute checkout atomically in a single database transaction
    const order = await prisma.$transaction(async (tx) => {
      // 1. Fetch current cart items with latest product stock and seller coordinates
      const cartItems = await tx.cartItem.findMany({
        where: { userId },
        include: {
          product: {
            include: { farmer: { select: { id: true, name: true, farmName: true, lat: true, lng: true, bio: true } } },
          },
        },
      })

      if (cartItems.length === 0) {
        throw new Error("Cart is empty")
      }

      let finalLat: number | null = null
      let finalLng: number | null = null
      let finalAddress: string | null = deliveryAddress ?? null

      if (isPickup) {
        if (!parsedPointId || !parsedSlotId) {
          throw new Error("Please select both a Community Pickup Point and an available time slot.")
        }

        const point = await tx.pickupPoint.findUnique({
          where: { id: parsedPointId, isActive: true },
        })
        if (!point) {
          throw new Error("Selected Community Pickup Point is inactive or not found.")
        }

        const slot = await tx.pickupSlot.findFirst({
          where: { id: parsedSlotId, pickupPointId: point.id, isActive: true },
        })
        if (!slot) {
          throw new Error("Selected pickup time slot is inactive or not found.")
        }

        // Prevent Overbooking: Count active non-cancelled bookings for this slot
        const activeBookings = await tx.order.count({
          where: {
            pickupSlotId: slot.id,
            status: { not: "CANCELLED" },
          },
        })

        if (activeBookings >= slot.capacity) {
          throw new Error(
            `Pickup slot (${slot.startTime} - ${slot.endTime}) has reached maximum capacity (${slot.capacity} orders). Please choose another time slot.`
          )
        }

        finalLat = point.lat
        finalLng = point.lng
        finalAddress = `${point.name}, ${point.address} (Slot: ${slot.startTime} - ${slot.endTime})`
      } else {
        // Home Delivery coordinate resolution
        finalLat = deliveryLat ?? null
        finalLng = deliveryLng ?? null

        if (!finalLat || !finalLng) {
          const user = await tx.user.findUnique({
            where: { id: userId },
            select: { lat: true, lng: true, address: true },
          })
          finalLat = user?.lat ?? null
          finalLng = user?.lng ?? null
        }

        if (!hasConfirmedLocation({ lat: finalLat, lng: finalLng })) {
          throw new Error(
            "Please drag the pin to your actual delivery location before confirming. The initial default location is not a valid delivery address."
          )
        }
      }

      // 2. Verify stock availability, seller status & 50km seller radius for each product
      for (const item of cartItems) {
        if (parseFarmerAvailability(item.product.farmer.bio) === "NOT_ACCEPTING_ORDERS") {
          throw new Error(
            `Producer "${item.product.farmer.farmName || item.product.farmer.name}" is currently not accepting new orders.`
          )
        }

        if (item.product.stock < item.quantity) {
          throw new Error(`Insufficient stock for product: ${item.product.name}`)
        }

        // Strict 50km radius validation
        if (item.product.farmer.lat === null || item.product.farmer.lng === null) {
          throw new Error(
            `Producer "${item.product.farmer.farmName || item.product.farmer.name}" does not have verified farm coordinates. Delivery distance cannot be validated.`
          )
        }

        if (finalLat !== null && finalLng !== null) {
          const dist = haversine(finalLat, finalLng, item.product.farmer.lat, item.product.farmer.lng)
          if (dist > MAX_FARM_DELIVERY_KM) {
            throw new Error(
              `Product "${item.product.name}" from ${item.product.farmer.farmName || item.product.farmer.name} is beyond your ${MAX_FARM_DELIVERY_KM} km delivery radius (${dist.toFixed(1)} km away).`
            )
          }
        }

        // Atomic stock decrement with concurrency check
        const updated = await tx.product.updateMany({
          where: {
            id: item.productId,
            stock: { gte: item.quantity },
          },
          data: { stock: { decrement: item.quantity } },
        })

        if (updated.count === 0) {
          throw new Error(`Insufficient stock for product: ${item.product.name} (it may have just sold out)`)
        }
      }

      // 3. Compute authoritative pricing
      const pricing = calculateOrderPricing(
        cartItems.map((item) => ({
          price: item.product.price,
          quantity: item.quantity,
        }))
      )

      // 4. Create order with grandTotal and snapshot prices
      const newOrder = await tx.order.create({
        data: {
          userId,
          total: pricing.grandTotal,
          status: "PENDING",
          deliveryType: isPickup ? "PICKUP_POINT" : "HOME_DELIVERY",
          deliveryAddress: finalAddress,
          deliveryLat: finalLat,
          deliveryLng: finalLng,
          pickupPointId: isPickup ? parsedPointId : null,
          pickupSlotId: isPickup ? parsedSlotId : null,
          items: {
            create: cartItems.map((item) => ({
              productId: item.productId,
              quantity: item.quantity,
              price: item.product.price,
            })),
          },
        },
        include: {
          pickupPoint: true,
          pickupSlot: true,
          items: {
            include: {
              product: {
                include: {
                  farmer: { select: { id: true, name: true, farmName: true } },
                },
              },
            },
          },
        },
      })

      // 5. Generate confirmation InAppNotification for customer
      await tx.inAppNotification.create({
        data: {
          userId,
          title: isPickup ? "Community Pickup Order Placed" : "Order Placed Successfully",
          message: isPickup
            ? `Order #${newOrder.id} is confirmed for pickup at ${finalAddress}.`
            : `Order #${newOrder.id} for ₹${pricing.grandTotal.toFixed(2)} has been placed.`,
          type: "ORDER_UPDATE",
          link: `/orders`,
        },
      })

      // 6. Clear user cart
      await tx.cartItem.deleteMany({ where: { userId } })

      return newOrder
    }, {
      maxWait: 10000,
      timeout: 30000,
    })

    return NextResponse.json(order, { status: 201 })
  } catch (error: unknown) {
    console.error("[POST /api/orders]", error)
    const errorMessage = error instanceof Error ? error.message : "Failed to create order"
    return NextResponse.json(
      { error: errorMessage },
      { status: 400 }
    )
  }
}
