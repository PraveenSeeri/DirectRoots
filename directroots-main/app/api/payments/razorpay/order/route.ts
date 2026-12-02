import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
export const runtime = "nodejs"
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to continue." }, { status: 401 })
  const keyId = process.env.RAZORPAY_KEY_ID, keySecret = process.env.RAZORPAY_KEY_SECRET
  if (!keyId || !keySecret) return NextResponse.json({ error: "Razorpay is not configured. Add server-side Razorpay keys." }, { status: 503 })
  try {
    const { orderId } = await req.json()
    const order = await prisma.order.findFirst({ where: { id: Number(orderId), userId: Number(session.user.id) } })
    if (!order) return NextResponse.json({ error: "Order not found." }, { status: 404 })
    const amountPaise = Math.round(order.total * 100)
    if (!Number.isSafeInteger(amountPaise) || amountPaise < 100) return NextResponse.json({ error: "Invalid payment amount." }, { status: 400 })
    const auth = Buffer.from(`${keyId}:${keySecret}`).toString("base64")
    const response = await fetch("https://api.razorpay.com/v1/orders", { method: "POST", headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/json" }, body: JSON.stringify({ amount: amountPaise, currency: "INR", receipt: `dr_order_${order.id}`, notes: { directrootsOrderId: String(order.id), userId: session.user.id } }), signal: AbortSignal.timeout(12000) })
    const data = await response.json()
    if (!response.ok) return NextResponse.json({ error: "Payment provider could not create an order." }, { status: 502 })
    await prisma.payment.create({ data: { userId: Number(session.user.id), orderId: order.id, provider: "RAZORPAY", providerOrderId: data.id, amountPaise, currency: "INR", status: "CREATED" } })
    return NextResponse.json({ keyId, razorpayOrderId: data.id, amount: amountPaise, currency: "INR", orderId: order.id })
  } catch (e) { console.error("razorpay order error", e); return NextResponse.json({ error: "Unable to initialize payment." }, { status: 500 }) }
}
