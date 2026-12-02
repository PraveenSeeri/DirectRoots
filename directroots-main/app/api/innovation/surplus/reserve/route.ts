import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to reserve a surplus offer." }, { status: 401 })
  try {
    const { listingId, quantity } = await req.json(), id = Number(listingId), qty = Number(quantity), customerId = Number(session.user.id)
    if (!Number.isInteger(id) || !Number.isFinite(qty) || qty <= 0 || qty > 10000) return NextResponse.json({ error: "Enter a valid listing and quantity." }, { status: 400 })
    const reservation = await prisma.$transaction(async tx => {
      const listing = await tx.surplusListing.findUnique({ where: { id } })
      if (!listing || listing.status !== "ACTIVE" || listing.expiresAt <= new Date()) throw new Error("This offer is no longer available.")
      if (listing.producerId === customerId) throw new Error("You cannot reserve your own offer.")
      const updated = await tx.surplusListing.updateMany({ where: { id, status: "ACTIVE", quantityAvailable: { gte: qty }, expiresAt: { gt: new Date() } }, data: { quantityAvailable: { decrement: qty } } })
      if (!updated.count) throw new Error("Not enough quantity remains. Refresh the listing and try again.")
      const created = await tx.surplusReservation.create({ data: { listingId: id, customerId, quantity: qty } })
      await tx.surplusListing.updateMany({ where: { id, quantityAvailable: 0 }, data: { status: "SOLD_OUT" } })
      return created
    }, { isolationLevel: "Serializable", maxWait: 10000, timeout: 10000 })
    return NextResponse.json({ reservation, message: "Quantity reserved. Contact the producer to confirm collection/payment arrangements." }, { status: 201 })
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Unable to reserve this offer." }, { status: 409 }) }
}
