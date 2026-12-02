import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

async function getProducer() {
  const session = await getServerSession(authOptions)

  if (!session?.user?.id) return null

  if (!["FARMER", "ARTISAN", "ADMIN"].includes(session.user.role || "")) {
    return null
  }

  return Number(session.user.id)
}

export async function GET() {
  const producerId = await getProducer()

  if (!producerId) {
    return NextResponse.json(
      { error: "Producer access required." },
      { status: 403 }
    )
  }

  try {
    const listings = await prisma.surplusListing.findMany({
      where: { producerId },
      include: {
        reservations: {
          orderBy: { createdAt: "desc" },
          include: {
            customer: {
              select: { name: true, email: true }
            }
          }
        }
      },
      orderBy: { createdAt: "desc" }
    })

    return NextResponse.json({ listings })
  } catch (error) {
    console.error("Farmer surplus GET:", error)
    return NextResponse.json(
      { error: "Unable to load surplus management data." },
      { status: 500 }
    )
  }
}

export async function PATCH(req: Request) {
  const producerId = await getProducer()

  if (!producerId) {
    return NextResponse.json(
      { error: "Producer access required." },
      { status: 403 }
    )
  }

  try {
    const body = await req.json()
    const listingId = Number(body.listingId)
    const reservationId = Number(body.reservationId)
    const action = String(body.action || "")

    if (
      !Number.isInteger(listingId) ||
      listingId <= 0 ||
      !Number.isInteger(reservationId) ||
      reservationId <= 0 ||
      !["FULFILLED", "CANCELLED"].includes(action)
    ) {
      return NextResponse.json(
        { error: "Invalid reservation update." },
        { status: 400 }
      )
    }

    await prisma.$transaction(async (tx) => {
      const listing = await tx.surplusListing.findFirst({
        where: { id: listingId, producerId }
      })

      if (!listing) {
        throw new Error("Surplus offer not found.")
      }

      const reservation = await tx.surplusReservation.findFirst({
        where: { id: reservationId, listingId, status: "RESERVED" }
      })

      if (!reservation) {
        throw new Error("Reservation is no longer active.")
      }

      const updated = await tx.surplusReservation.updateMany({
        where: {
          id: reservationId,
          listingId,
          status: "RESERVED"
        },
        data: { status: action }
      })

      if (updated.count !== 1) {
        throw new Error("Reservation was already updated.")
      }

      if (action === "CANCELLED") {
        await tx.surplusListing.update({
          where: { id: listingId },
          data: {
            quantityAvailable: { increment: reservation.quantity },
            status:
              listing.expiresAt > new Date()
                ? "ACTIVE"
                : listing.status
          }
        })
      }
    }, {
      isolationLevel: "Serializable",
      maxWait: 10000,
      timeout: 10000
    })

    return NextResponse.json({
      success: true,
      message:
        action === "FULFILLED"
          ? "Reservation marked as fulfilled."
          : "Reservation cancelled and quantity restored."
    })
  } catch (error) {
    const message =
      error instanceof Error
        ? error.message
        : "Unable to update reservation."

    return NextResponse.json({ error: message }, { status: 409 })
  }
}