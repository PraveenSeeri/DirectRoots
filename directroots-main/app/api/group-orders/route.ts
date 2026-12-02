import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
import { MAX_FARM_DELIVERY_KM } from "@/lib/config"
export async function GET() {
  const groups = await prisma.groupOrder.findMany({ where: { status: "OPEN", cutoffAt: { gt: new Date() } }, include: { product: { select: { id: true, name: true, price: true, unit: true, stock: true } }, creator: { select: { name: true, farmName: true } }, members: { select: { quantity: true } } }, orderBy: { cutoffAt: "asc" }, take: 100 })
  return NextResponse.json({ groups: groups.map(g => ({ ...g, committedQuantity: g.members.reduce((n, m) => n + m.quantity, 0), members: g.members.length })) })
}
function haversine(a: number, b: number, c: number, d: number) { const r = 6371, x = (c-a)*Math.PI/180, y = (d-b)*Math.PI/180; const h = Math.sin(x/2)**2 + Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)**2; return 2*r*Math.atan2(Math.sqrt(h), Math.sqrt(1-h)) }
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to create a group order." }, { status: 401 })
  try {
    const b = await req.json(), productId = Number(b.productId), targetQty = Number(b.targetQty), minQty = Number(b.minQty || 1), cutoffAt = new Date(b.cutoffAt)
    if (!Number.isInteger(productId) || !Number.isInteger(targetQty) || targetQty < 2 || !Number.isInteger(minQty) || minQty < 1 || minQty > targetQty || !Number.isFinite(cutoffAt.getTime()) || cutoffAt <= new Date() || cutoffAt > new Date(Date.now() + 30 * 86400000) || !String(b.deliveryArea || "").trim()) return NextResponse.json({ error: "Provide a valid product, target quantity, minimum quantity, delivery area and future cutoff (within 30 days)." }, { status: 400 })
    const initialQuantity = Number(b.initialQuantity || 1)
    if (!Number.isInteger(initialQuantity) || initialQuantity < 1 || initialQuantity > targetQty) return NextResponse.json({ error: "Initial quantity must be between 1 and the target quantity." }, { status: 400 })
    const [product, customer] = await Promise.all([prisma.product.findUnique({ where: { id: productId }, include: { farmer: { select: { lat: true, lng: true } } } }), prisma.user.findUnique({ where: { id: Number(session.user.id) }, select: { address: true, lat: true, lng: true } })])
    if (!product || product.stock < targetQty) return NextResponse.json({ error: "Product unavailable or insufficient listed stock." }, { status: 409 })
    if (customer?.lat == null || customer.lng == null || product.farmer.lat == null || product.farmer.lng == null) return NextResponse.json({ error: "Set your delivery location and ensure the producer has farm coordinates before creating a group." }, { status: 400 })
    if (haversine(customer.lat, customer.lng, product.farmer.lat, product.farmer.lng) > MAX_FARM_DELIVERY_KM) return NextResponse.json({ error: `This product is outside the ${MAX_FARM_DELIVERY_KM} km delivery radius from your saved location.` }, { status: 400 })
    const group = await prisma.groupOrder.create({ data: { title: String(b.title || `${product.name} community order`).slice(0, 100), description: String(b.description || "").slice(0, 500) || null, creatorId: Number(session.user.id), productId, targetQty, minQty, cutoffAt, deliveryArea: String(b.deliveryArea).slice(0, 160), members: { create: { userId: Number(session.user.id), quantity: initialQuantity, deliveryAddress: customer.address, deliveryLat: customer.lat, deliveryLng: customer.lng } } }, include: { product: true, members: true } })
    return NextResponse.json({ group }, { status: 201 })
  } catch (e) { console.error("group create", e); return NextResponse.json({ error: "Unable to create group order." }, { status: 500 }) }
}
