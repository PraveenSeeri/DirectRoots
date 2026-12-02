import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
const allowed = new Set(["HARVESTED", "PACKED", "QUALITY_CHECK", "DISPATCHED", "RECEIVED"])
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Producer sign-in required." }, { status: 401 })
  if (!["FARMER", "ARTISAN", "ADMIN"].includes(session.user.role || "")) return NextResponse.json({ error: "Producer account required." }, { status: 403 })
  try {
    const b = await req.json(), batchCode = String(b.batchCode || "").trim().toUpperCase(), eventType = String(b.eventType || "")
    if (!/^[A-Z0-9-]{4,40}$/.test(batchCode) || !allowed.has(eventType)) return NextResponse.json({ error: "Use a valid batch code and supported event type." }, { status: 400 })
    const ownerRecord = await prisma.innovationRecord.findFirst({ where: { userId: Number(session.user.id), type: "traceability", payload: { path: ["batchCode"], equals: batchCode } } })
    if (!ownerRecord) return NextResponse.json({ error: "Publish this batch from Innovation Studio before adding events." }, { status: 404 })
    let productId: number | null = null
    if (b.productId !== undefined && b.productId !== null && String(b.productId).trim() !== "") {
      productId = Number(b.productId)
      const ownedProduct = await prisma.product.findFirst({ where: { id: productId, farmerId: Number(session.user.id) }, select: { id: true } })
      if (!ownedProduct) return NextResponse.json({ error: "The selected product does not belong to your producer account." }, { status: 403 })
    }
    const details = { note: String(b.note || "").slice(0, 500), location: String(b.location || "").slice(0, 160), evidenceUrl: String(b.evidenceUrl || "").slice(0, 500) }
    const event = await prisma.traceabilityEvent.create({ data: { batchCode, producerId: Number(session.user.id), productId, eventType, details } })
    return NextResponse.json({ event }, { status: 201 })
  } catch { return NextResponse.json({ error: "Unable to record traceability event." }, { status: 500 }) }
}
export async function GET(req: Request) {
  const code = new URL(req.url).searchParams.get("batchCode")?.trim().toUpperCase() || ""
  if (!/^[A-Z0-9-]{4,40}$/.test(code)) return NextResponse.json({ error: "Valid batchCode is required." }, { status: 400 })
  const events = await prisma.traceabilityEvent.findMany({ where: { batchCode: code }, orderBy: { occurredAt: "asc" }, include: { producer: { select: { name: true, farmName: true } }, product: { select: { name: true } } } })
  return NextResponse.json({ batchCode: code, events, verification: "Producer-recorded event history. This is not government certification or independent food-safety verification." })
}
