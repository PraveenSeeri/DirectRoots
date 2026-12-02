// directroots-main/app/api/farmer/crops/[id]/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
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
      return NextResponse.json({ error: "Access denied: Farmer role required." }, { status: 403 })
    }

    const { id } = await params
    const cropId = parseInt(id)
    const farmerId = parseInt(session.user.id)

    const crop = await prisma.crop.findFirst({
      where: { id: cropId, farmerId },
      include: {
        activities: {
          orderBy: { dueDate: "asc" },
        },
      },
    })

    if (!crop) {
      return NextResponse.json({ error: "Crop not found or access denied." }, { status: 404 })
    }

    return NextResponse.json(crop)
  } catch (error) {
    console.error("[GET /api/farmer/crops/[id]]", error)
    return NextResponse.json({ error: "Failed to fetch crop." }, { status: 500 })
  }
}

export async function PUT(req: Request, { params }: { params: Promise<{ id: string }> }) {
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
      return NextResponse.json({ error: "Access denied: Farmer role required." }, { status: 403 })
    }

    const { id } = await params
    const cropId = parseInt(id)
    const farmerId = parseInt(session.user.id)

    const existing = await prisma.crop.findFirst({
      where: { id: cropId, farmerId },
    })

    if (!existing) {
      return NextResponse.json({ error: "Crop not found or access denied." }, { status: 404 })
    }

    const body = await req.json().catch(() => ({}))
    const { name, variety, areaAcres, farmLocation, notes, status } = body

    const updated = await prisma.crop.update({
      where: { id: cropId },
      data: {
        ...(name ? { name: name.trim() } : {}),
        ...(variety !== undefined ? { variety: variety ? variety.trim() : null } : {}),
        ...(areaAcres !== undefined
          ? { areaAcres: areaAcres ? parseFloat(areaAcres) : null }
          : {}),
        ...(farmLocation !== undefined ? { farmLocation: farmLocation ? farmLocation.trim() : null } : {}),
        ...(notes !== undefined ? { notes: notes ? notes.trim() : null } : {}),
        ...(status ? { status } : {}),
      },
      include: {
        activities: {
          orderBy: { dueDate: "asc" },
        },
      },
    })

    return NextResponse.json({ success: true, crop: updated })
  } catch (error) {
    console.error("[PUT /api/farmer/crops/[id]]", error)
    return NextResponse.json({ error: "Failed to update crop." }, { status: 500 })
  }
}

export async function DELETE(req: Request, { params }: { params: Promise<{ id: string }> }) {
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
      return NextResponse.json({ error: "Access denied: Farmer role required." }, { status: 403 })
    }

    const { id } = await params
    const cropId = parseInt(id)
    const farmerId = parseInt(session.user.id)

    const existing = await prisma.crop.findFirst({
      where: { id: cropId, farmerId },
    })

    if (!existing) {
      return NextResponse.json({ error: "Crop not found or access denied." }, { status: 404 })
    }

    // Delete associated activities first
    await prisma.cropActivity.deleteMany({
      where: { cropId },
    })

    await prisma.crop.delete({
      where: { id: cropId },
    })

    return NextResponse.json({ success: true, message: "Crop and all scheduled activities deleted successfully." })
  } catch (error) {
    console.error("[DELETE /api/farmer/crops/[id]]", error)
    return NextResponse.json({ error: "Failed to delete crop." }, { status: 500 })
  }
}
