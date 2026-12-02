// directroots-main/app/api/pickup-points/route.ts
import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

// GET /api/pickup-points - Public listing of active pickup locations and time slots with remaining capacities
export async function GET() {
  try {
    const pickupPoints = await prisma.pickupPoint.findMany({
      where: { isActive: true },
      include: {
        slots: {
          where: { isActive: true },
          include: {
            orders: {
              where: { status: { not: "CANCELLED" } },
              select: { id: true },
            },
          },
          orderBy: { startTime: "asc" },
        },
      },
      orderBy: { name: "asc" },
    })

    const response = pickupPoints.map((point) => ({
      id: point.id,
      name: point.name,
      address: point.address,
      landmark: point.landmark,
      lat: point.lat,
      lng: point.lng,
      operatingHours: point.operatingHours,
      contactPhone: point.contactPhone,
      slots: point.slots.map((slot) => {
        const bookedCount = slot.orders.length
        const remainingCapacity = Math.max(0, slot.capacity - bookedCount)
        const isFull = remainingCapacity === 0

        return {
          id: slot.id,
          dayOfWeek: slot.dayOfWeek,
          startTime: slot.startTime,
          endTime: slot.endTime,
          capacity: slot.capacity,
          bookedCount,
          remainingCapacity,
          isFull,
        }
      }),
    }))

    return NextResponse.json(response)
  } catch (error) {
    console.error("[GET /api/pickup-points]", error)
    return NextResponse.json({ error: "Failed to load community pickup points." }, { status: 500 })
  }
}
