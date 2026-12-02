import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { prisma } from "@/lib/prisma"
import { authOptions } from "../../auth/[...nextauth]/route"
import {
  parseFarmerAvailability,
  encodeFarmerAvailabilityIntoBio,
  FarmerAvailability,
} from "@/lib/farmer-availability"

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const role = session.user.role
  if (role !== "FARMER" && role !== "ARTISAN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  const user = await prisma.user.findUnique({
    where: { id: parseInt(session.user.id) },
    select: { bio: true },
  })

  if (!user) {
    return NextResponse.json({ error: "User not found" }, { status: 404 })
  }

  const availability = parseFarmerAvailability(user.bio)
  return NextResponse.json({ availability })
}

export async function PUT(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const role = session.user.role
  if (role !== "FARMER" && role !== "ARTISAN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Forbidden" }, { status: 403 })
  }

  try {
    const body = await req.json()
    const { availability } = body

    if (
      availability !== "AVAILABLE" &&
      availability !== "TEMPORARILY_AWAY" &&
      availability !== "NOT_ACCEPTING_ORDERS"
    ) {
      return NextResponse.json(
        { error: "Invalid availability status. Must be AVAILABLE, TEMPORARILY_AWAY, or NOT_ACCEPTING_ORDERS." },
        { status: 400 }
      )
    }

    const userId = parseInt(session.user.id)
    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { bio: true },
    })

    if (!user) {
      return NextResponse.json({ error: "User not found" }, { status: 404 })
    }

    const updatedBio = encodeFarmerAvailabilityIntoBio(user.bio, availability as FarmerAvailability)

    await prisma.user.update({
      where: { id: userId },
      data: { bio: updatedBio },
    })

    return NextResponse.json({
      success: true,
      availability,
      message: `Farmer availability updated to ${availability}. Product stock and listings remain completely preserved.`,
    })
  } catch (err) {
    console.error("[PUT /api/farmer/availability]", err)
    return NextResponse.json({ error: "Failed to update availability" }, { status: 500 })
  }
}
