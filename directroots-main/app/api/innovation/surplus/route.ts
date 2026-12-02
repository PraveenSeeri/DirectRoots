import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
interface LegacySurplusPayload {
  quantity?: number | string
  expires?: string
  product?: string
  unit?: string
  normalPrice?: number | string
  offerPrice?: number | string
}

export async function GET() {
  const [live, legacy] = await Promise.all([
    prisma.surplusListing.findMany({ where: { status: "ACTIVE", expiresAt: { gt: new Date() }, quantityAvailable: { gt: 0 } }, include: { producer: { select: { name: true, farmName: true } } }, orderBy: { createdAt: "desc" }, take: 100 }),
    prisma.innovationRecord.findMany({ where: { type: "surplus" }, orderBy: { createdAt: "desc" }, take: 100, include: { user: { select: { name: true, farmName: true } } } }),
  ])
  const listings = live.map(r => ({ id: r.id, title: `${r.productName} surplus offer`, payload: { product: r.productName, quantity: r.quantityAvailable, unit: r.unit, normalPrice: r.normalPrice, offerPrice: r.offerPrice, expires: r.expiresAt.toISOString() }, createdAt: r.createdAt, producer: r.producer.farmName || r.producer.name, reservationEnabled: true }))
  const old = legacy.filter(r => {
    const p = (r.payload && typeof r.payload === "object" ? r.payload : {}) as LegacySurplusPayload
    return Number(p.quantity) > 0 && (!p.expires || new Date(p.expires) >= new Date())
  }).map(r => ({ id: r.id, title: r.title, payload: r.payload, createdAt: r.createdAt, producer: r.user.farmName || r.user.name, reservationEnabled: false }))
  return NextResponse.json({ listings: [...listings, ...old] })
}
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in as a farmer or artisan to publish surplus produce." }, { status: 401 })
  if (!["FARMER", "ARTISAN", "ADMIN"].includes(session.user.role || "")) return NextResponse.json({ error: "Only producers can publish surplus offers." }, { status: 403 })
  try {
    const body = await req.json(), p = body.payload || {}
    const quantity = Number(p.quantity), normalPrice = Number(p.normalPrice), offerPrice = Number(p.offerPrice)
    const productName = String(p.product || "").trim().slice(0, 100), unit = String(p.unit || "kg").slice(0, 20)
    const expiresAt = p.expires ? new Date(p.expires) : new Date(Date.now() + 24 * 60 * 60 * 1000)
    if (!productName || !Number.isFinite(quantity) || quantity <= 0 || quantity > 100000 || !Number.isFinite(normalPrice) || normalPrice <= 0 || !Number.isFinite(offerPrice) || offerPrice <= 0 || offerPrice > normalPrice || !Number.isFinite(expiresAt.getTime()) || expiresAt <= new Date() || expiresAt > new Date(Date.now() + 30 * 86400000)) return NextResponse.json({ error: "Enter a product, valid quantity/prices and expiry within the next 30 days." }, { status: 400 })
    const listing = await prisma.surplusListing.create({ data: { producerId: Number(session.user.id), productName, quantityAvailable: quantity, unit, normalPrice, offerPrice, expiresAt } })
    return NextResponse.json({ listing: { id: listing.id, title: `${listing.productName} surplus offer`, payload: { product: listing.productName, quantity: listing.quantityAvailable, unit: listing.unit, normalPrice: listing.normalPrice, offerPrice: listing.offerPrice, expires: listing.expiresAt.toISOString() }, createdAt: listing.createdAt } }, { status: 201 })
  } catch (e) { console.error("surplus publish", e); return NextResponse.json({ error: "Could not publish this offer. Check database setup." }, { status: 500 }) }
}
