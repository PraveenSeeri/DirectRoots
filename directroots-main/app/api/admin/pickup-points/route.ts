// directroots-main/app/api/admin/pickup-points/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

// GET /api/admin/pickup-points - Admin view of all pickup points with utilization metrics
export async function GET() {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Access denied: Admin role required." }, { status: 403 })
    }

    const pickupPoints = await prisma.pickupPoint.findMany({
      include: {
        slots: {
          include: {
            orders: {
              where: { status: { not: "CANCELLED" } },
              select: { id: true, total: true, status: true },
            },
          },
          orderBy: { startTime: "asc" },
        },
        orders: {
          select: { id: true, total: true, status: true },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    return NextResponse.json(pickupPoints)
  } catch (error) {
    console.error("[GET /api/admin/pickup-points]", error)
    return NextResponse.json({ error: "Failed to fetch admin pickup points." }, { status: 500 })
  }
}

// POST /api/admin/pickup-points - Admin creates a new pickup point and initial slots
export async function POST(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Access denied: Admin role required." }, { status: 403 })
    }

    const body = await req.json().catch(() => ({}))
    const { name, address, landmark, lat, lng, operatingHours, contactPhone, slots } = body

    if (!name || !address) {
      return NextResponse.json({ error: "Name and address are required." }, { status: 400 })
    }

    const parsedLat = lat !== undefined && lat !== null && !isNaN(parseFloat(lat)) ? parseFloat(lat) : null
    const parsedLng = lng !== undefined && lng !== null && !isNaN(parseFloat(lng)) ? parseFloat(lng) : null

    const point = await prisma.pickupPoint.create({
      data: {
        name: name.trim(),
        address: address.trim(),
        landmark: landmark ? landmark.trim() : null,
        lat: parsedLat,
        lng: parsedLng,
        operatingHours: operatingHours || "08:00 AM - 08:00 PM",
        contactPhone: contactPhone ? contactPhone.trim() : null,
        isActive: true,
      },
    })

    // Create slots if provided
    if (Array.isArray(slots) && slots.length > 0) {
      for (const slot of slots) {
        if (slot.startTime && slot.endTime) {
          await prisma.pickupSlot.create({
            data: {
              pickupPointId: point.id,
              startTime: slot.startTime,
              endTime: slot.endTime,
              dayOfWeek: slot.dayOfWeek !== undefined ? slot.dayOfWeek : null,
              capacity: slot.capacity ? parseInt(slot.capacity) : 20,
              isActive: true,
            },
          })
        }
      }
    } else {
      // Default initial slots (Morning and Evening)
      await prisma.pickupSlot.createMany({
        data: [
          {
            pickupPointId: point.id,
            startTime: "08:00 AM",
            endTime: "11:30 AM",
            capacity: 25,
            isActive: true,
          },
          {
            pickupPointId: point.id,
            startTime: "04:30 PM",
            endTime: "07:30 PM",
            capacity: 25,
            isActive: true,
          },
        ],
      })
    }

    const fullPoint = await prisma.pickupPoint.findUnique({
      where: { id: point.id },
      include: { slots: true },
    })

    return NextResponse.json({
      success: true,
      message: `Pickup point "${point.name}" created with ${fullPoint?.slots.length || 0} time slots.`,
      pickupPoint: fullPoint,
    })
  } catch (error) {
    console.error("[POST /api/admin/pickup-points]", error)
    return NextResponse.json({ error: "Failed to create pickup point." }, { status: 500 })
  }
}
