import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { requireCustomerSession } from "@/lib/customer-data"

export const dynamic = "force-dynamic"

const reviewPatchSchema = z.object({
  reviewId: z.number().int().positive(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().max(1000).optional().default(""),
})

export async function GET() {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const [reviews, deliveredOrders] = await Promise.all([
      prisma.productReview.findMany({
        where: { userId: auth.userId, isArchived: false },
        orderBy: { updatedAt: "desc" },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              category: true,
              imageUrl: true,
              price: true,
              unit: true,
              farmer: { select: { name: true, farmName: true } },
            },
          },
        },
      }),
      prisma.order.findMany({
        where: { userId: auth.userId, status: "DELIVERED" },
        orderBy: { createdAt: "desc" },
        include: {
          items: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  category: true,
                  imageUrl: true,
                  price: true,
                  unit: true,
                  farmerId: true,
                  farmer: { select: { name: true, farmName: true } },
                },
              },
            },
          },
        },
      }),
    ])

    const reviewedProductIds = new Set(reviews.map((r) => r.productId))
    const seenEligible = new Set<number>()
    const eligibleProducts: Array<{
      productId: number
      orderId: number
      deliveredAt: Date
      name: string
      category: string
      imageUrl: string | null
      farmerName: string
    }> = []

    for (const order of deliveredOrders) {
      for (const item of order.items) {
        const prod = item.product
        if (!prod) continue
        if (prod.farmerId === auth.userId) continue
        if (reviewedProductIds.has(prod.id) || seenEligible.has(prod.id)) continue
        seenEligible.add(prod.id)
        eligibleProducts.push({
          productId: prod.id,
          orderId: order.id,
          deliveredAt: order.createdAt,
          name: prod.name,
          category: prod.category,
          imageUrl: prod.imageUrl,
          farmerName: prod.farmer.farmName || prod.farmer.name,
        })
      }
    }

    return NextResponse.json({
      reviews: reviews.map((r) => ({
        id: r.id,
        productId: r.productId,
        orderId: null,
        rating: r.rating,
        comment: r.comment,
        status: r.isArchived ? "ARCHIVED" : "PUBLISHED",
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        product: {
          id: r.product.id,
          name: r.product.name,
          category: r.product.category,
          imageUrl: r.product.imageUrl,
          price: r.product.price,
          unit: r.product.unit,
          farmerName: r.product.farmer.farmName || r.product.farmer.name,
        },
      })),
      eligibleProducts,
    })
  } catch (error) {
    console.error("[GET /api/customer/reviews]", error)
    return NextResponse.json({ error: "Failed to load reviews." }, { status: 500 })
  }
}

export async function PATCH(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const body = await req.json()
    const parsed = reviewPatchSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid review input." },
        { status: 400 }
      )
    }

    const existing = await prisma.productReview.findFirst({
      where: { id: parsed.data.reviewId, userId: auth.userId },
    })
    if (!existing) {
      return NextResponse.json({ error: "Review not found." }, { status: 404 })
    }

    const updated = await prisma.productReview.update({
      where: { id: existing.id },
      data: {
        rating: parsed.data.rating,
        comment: parsed.data.comment || null,
      },
    })

    return NextResponse.json({ success: true, review: updated })
  } catch (error) {
    console.error("[PATCH /api/customer/reviews]", error)
    return NextResponse.json({ error: "Failed to update review." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const { searchParams } = new URL(req.url)
    const reviewId = Number.parseInt(searchParams.get("id") || "", 10)
    if (!Number.isInteger(reviewId) || reviewId <= 0) {
      return NextResponse.json({ error: "Valid review ID is required." }, { status: 400 })
    }

    const existing = await prisma.productReview.findFirst({
      where: { id: reviewId, userId: auth.userId },
    })
    if (!existing) {
      return NextResponse.json({ error: "Review not found." }, { status: 404 })
    }

    await prisma.productReview.delete({ where: { id: existing.id } })
    return NextResponse.json({ success: true, message: "Review deleted." })
  } catch (error) {
    console.error("[DELETE /api/customer/reviews]", error)
    return NextResponse.json({ error: "Failed to delete review." }, { status: 500 })
  }
}
