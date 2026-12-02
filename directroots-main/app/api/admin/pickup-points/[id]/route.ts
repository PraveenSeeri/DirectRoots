// directroots-main/app/api/admin/pickup-points/[id]/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Access denied: Admin role required." }, { status: 403 })
    }

    const { id } = await params
    const pointId = parseInt(id)
    const body = await req.json().catch(() => ({}))
    const { name, address, landmark, lat, lng, operatingHours, contactPhone, isActive, slots } = body

    const existing = await prisma.pickupPoint.findUnique({
      where: { id: pointId },
    })

    if (!existing) {
      return NextResponse.json({ error: "Pickup point not found." }, { status: 404 })
    }

    await prisma.pickupPoint.update({
      where: { id: pointId },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(address ? { address: address.trim() } : {}),
        ...(landmark !== undefined ? { landmark: landmark ? landmark.trim() : null } : {}),
        ...(lat !== undefined ? { lat: lat ? parseFloat(lat) : null } : {}),
        ...(lng !== undefined ? { lng: lng ? parseFloat(lng) : null } : {}),
        ...(operatingHours !== undefined ? { operatingHours } : {}),
        ...(contactPhone !== undefined ? { contactPhone: contactPhone ? contactPhone.trim() : null } : {}),
        ...(isActive !== undefined ? { isActive: Boolean(isActive) } : {}),
      },
      include: { slots: true },
    })

    // If slot updates provided
    if (Array.isArray(slots)) {
      for (const slot of slots) {
        if (slot.id) {
          await prisma.pickupSlot.update({
            where: { id: slot.id },
            data: {
              ...(slot.startTime ? { startTime: slot.startTime } : {}),
              ...(slot.endTime ? { endTime: slot.endTime } : {}),
              ...(slot.capacity !== undefined ? { capacity: parseInt(slot.capacity) } : {}),
              ...(slot.isActive !== undefined ? { isActive: Boolean(slot.isActive) } : {}),
            },
          })
        } else if (slot.startTime && slot.endTime) {
          await prisma.pickupSlot.create({
            data: {
              pickupPointId: pointId,
              startTime: slot.startTime,
              endTime: slot.endTime,
              capacity: slot.capacity ? parseInt(slot.capacity) : 20,
              isActive: true,
            },
          })
        }
      }
    }

    const refreshed = await prisma.pickupPoint.findUnique({
      where: { id: pointId },
      include: { slots: true },
    })

    return NextResponse.json({ success: true, pickupPoint: refreshed })
  } catch (error) {
    console.error("[PUT /api/admin/pickup-points/[id]]", error)
    return NextResponse.json({ error: "Failed to update pickup point." }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id || session.user.role !== "ADMIN") {
      return NextResponse.json({ error: "Access denied: Admin role required." }, { status: 403 })
    }

    const { id } = await params
    const pointId = parseInt(id)

    const existing = await prisma.pickupPoint.findUnique({
      where: { id: pointId },
      include: {
        orders: { where: { status: { not: "CANCELLED" } } },
      },
    })

    if (!existing) {
      return NextResponse.json({ error: "Pickup point not found." }, { status: 404 })
    }

    if (existing.orders.length > 0) {
      // Soft-deactivate if active orders exist
      await prisma.pickupPoint.update({
        where: { id: pointId },
        data: { isActive: false },
      })
      return NextResponse.json({
        success: true,
        message: "Pickup point has active orders; location has been deactivated rather than deleted.",
      })
    }

    await prisma.pickupPoint.delete({
      where: { id: pointId },
    })

    return NextResponse.json({ success: true, message: "Pickup point deleted successfully." })
  } catch (error) {
    console.error("[DELETE /api/admin/pickup-points/[id]]", error)
    return NextResponse.json({ error: "Failed to delete pickup point." }, { status: 500 })
  }
}
