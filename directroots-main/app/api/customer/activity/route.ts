import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { recordRecentlyViewedProduct, requireCustomerSession } from "@/lib/customer-data"

export async function POST(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const body = await req.json()
    const productId = Number(body.productId)
    if (!Number.isInteger(productId) || productId <= 0) {
      return NextResponse.json({ error: "Invalid product ID." }, { status: 400 })
    }

    const exists = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true },
    })
    if (!exists) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 })
    }

    const recentIds = await recordRecentlyViewedProduct(auth.userId, productId)
    return NextResponse.json({ success: true, recentIds })
  } catch (error) {
    console.error("[POST /api/customer/activity]", error)
    return NextResponse.json({ error: "Failed to track product activity." }, { status: 500 })
  }
}
