import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
import { MAX_FARM_DELIVERY_KM } from "@/lib/config"
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in required." }, { status: 401 })
  try {
    const { groupOrderId } = await req.json(), groupId = Number(groupOrderId), userId = Number(session.user.id)
    const orders = await prisma.$transaction(async tx => {
      const group = await tx.groupOrder.findUnique({ where: { id: groupId }, include: { members: true, product: { include: { farmer: { select: { lat: true, lng: true } } } } } })
      if (!group || group.creatorId !== userId) throw new Error("Only the group creator can close this order.")
      if (group.status !== "OPEN") throw new Error("This group is no longer open.")
      const totalQty = group.members.reduce((sum, member) => sum + member.quantity, 0)
      if (group.product.farmer.lat == null || group.product.farmer.lng == null || group.members.some(m => m.deliveryLat == null || m.deliveryLng == null)) throw new Error("Every member and producer must have saved delivery coordinates before fulfilment.")
      const distanceKm = (a: number, b: number, c: number, d: number) => { const r = 6371, x = (c-a)*Math.PI/180, y = (d-b)*Math.PI/180; const h = Math.sin(x/2)**2 + Math.cos(a*Math.PI/180)*Math.cos(c*Math.PI/180)*Math.sin(y/2)**2; return 2*r*Math.atan2(Math.sqrt(h), Math.sqrt(1-h)) }
      if (group.members.some(m => distanceKm(m.deliveryLat!, m.deliveryLng!, group.product.farmer.lat!, group.product.farmer.lng!) > MAX_FARM_DELIVERY_KM)) throw new Error(`One or more group members are outside the ${MAX_FARM_DELIVERY_KM} km delivery radius.`)
      if (totalQty < group.minQty) throw new Error(`Minimum group quantity not reached (${totalQty}/${group.minQty}).`)
      const updated = await tx.product.updateMany({ where: { id: group.productId, stock: { gte: totalQty } }, data: { stock: { decrement: totalQty } } })
      if (!updated.count) throw new Error("Product stock is no longer sufficient.")
      const created: { orderId: number; userId: number; quantity: number; total: number }[] = []
      for (const member of group.members) {
        const order = await tx.order.create({ data: { userId: member.userId, total: group.product.price * member.quantity, status: "PENDING", deliveryAddress: member.deliveryAddress || group.deliveryArea, deliveryLat: member.deliveryLat, deliveryLng: member.deliveryLng, items: { create: { productId: group.productId, quantity: member.quantity, price: group.product.price } } } })
        await tx.groupOrderMember.update({ where: { id: member.id }, data: { orderId: order.id } })
        created.push({ orderId: order.id, userId: member.userId, quantity: member.quantity, total: order.total })
      }
      await tx.groupOrder.update({ where: { id: group.id }, data: { status: "LOCKED" } })
      return created
    }, { isolationLevel: "Serializable", maxWait: 10000, timeout: 20000 })
    return NextResponse.json({ fulfilled: true, orders }, { status: 201 })
  } catch (e) { return NextResponse.json({ error: e instanceof Error ? e.message : "Unable to close group order." }, { status: 409 }) }
}
