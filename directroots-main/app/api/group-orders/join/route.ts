import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
import { MAX_FARM_DELIVERY_KM } from "@/lib/config"
function haversine(a: number, b: number, c: number, d: number) { const r = 6371, x = (c-a)*Math.PI/180, y = (d-b)*Math.PI/180; const h = Math.sin(x/2)**2 + Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)**2; return 2*r*Math.atan2(Math.sqrt(h), Math.sqrt(1-h)) }
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to join a group order." }, { status: 401 })
  try {
    const { groupOrderId, quantity } = await req.json(), qty = Number(quantity), userId = Number(session.user.id)
    if (!Number.isInteger(Number(groupOrderId)) || !Number.isInteger(qty) || qty < 1 || qty > 100) return NextResponse.json({ error: "Invalid group or quantity." }, { status: 400 })
    const result = await prisma.$transaction(async tx => {
      const [group, customer] = await Promise.all([tx.groupOrder.findUnique({ where: { id: Number(groupOrderId) }, include: { members: true, product: { include: { farmer: { select: { lat: true, lng: true } } } } } }), tx.user.findUnique({ where: { id: userId }, select: { address: true, lat: true, lng: true } })])
      if (!group || group.status !== "OPEN" || group.cutoffAt <= new Date()) throw new Error("This group order is closed.")
      if (customer?.lat == null || customer.lng == null || group.product.farmer.lat == null || group.product.farmer.lng == null) throw new Error("Set your delivery location and ensure the producer has farm coordinates before joining.")
      if (haversine(customer.lat, customer.lng, group.product.farmer.lat, group.product.farmer.lng) > MAX_FARM_DELIVERY_KM) throw new Error(`This product is outside the ${MAX_FARM_DELIVERY_KM} km delivery radius from your saved location.`)
      const current = group.members.reduce((n, m) => n + m.quantity, 0)
      const existing = group.members.find(m => m.userId === userId)?.quantity || 0
      if (current - existing + qty > group.targetQty) throw new Error("This quantity exceeds the remaining group target.")
      if (current - existing + qty > group.product.stock) throw new Error("Not enough product stock for this group.")
      return tx.groupOrderMember.upsert({ where: { groupOrderId_userId: { groupOrderId: group.id, userId } }, create: { groupOrderId: group.id, userId, quantity: qty, deliveryAddress: customer.address, deliveryLat: customer.lat, deliveryLng: customer.lng }, update: { quantity: qty, deliveryAddress: customer.address, deliveryLat: customer.lat, deliveryLng: customer.lng } })
    }, { isolationLevel: "Serializable", maxWait: 10000, timeout: 10000 })
    return NextResponse.json({ membership: result }, { status: 200 })
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Unable to join group." }, { status: 409 }) }
}
