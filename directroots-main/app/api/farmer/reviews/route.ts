import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { prisma } from "@/lib/prisma"
import { authOptions } from "../../auth/[...nextauth]/route"

export const dynamic = "force-dynamic"

// GET /api/farmer/reviews
// Returns non-archived verified customer reviews for products owned by the logged-in seller.
// Never exposes customer emails, phone numbers, addresses, or coordinates.
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const role = session.user.role
  if (role !== "FARMER" && role !== "ARTISAN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Access denied" }, { status: 403 })
  }

  try {
    const farmerId = parseInt(session.user.id)

    const reviews = await prisma.productReview.findMany({
      where: {
        isArchived: false,
        product: { farmerId },
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
        product: {
          select: {
            id: true,
            name: true,
            category: true,
            unit: true,
            imageUrl: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    const totalReviews = reviews.length
    const averageRating =
      totalReviews > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(2))
        : 0

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    const productStatsMap = new Map<
      number,
      {
        productId: number
        productName: string
        category: string
        reviewCount: number
        ratingSum: number
      }
    >()

    for (const r of reviews) {
      if (r.rating >= 1 && r.rating <= 5) {
        distribution[r.rating] += 1
      }
      const existing = productStatsMap.get(r.product.id) || {
        productId: r.product.id,
        productName: r.product.name,
        category: r.product.category,
        reviewCount: 0,
        ratingSum: 0,
      }
      existing.reviewCount += 1
      existing.ratingSum += r.rating
      productStatsMap.set(r.product.id, existing)
    }

    const productStats = Array.from(productStatsMap.values())
      .map((item) => ({
        productId: item.productId,
        productName: item.productName,
        category: item.category,
        reviewCount: item.reviewCount,
        averageRating: Number((item.ratingSum / item.reviewCount).toFixed(2)),
      }))
      .sort((a, b) => b.reviewCount - a.reviewCount || b.averageRating - a.averageRating)

    return NextResponse.json({
      summary: {
        totalReviews,
        averageRating,
        distribution,
        reviewedProductsCount: productStats.length,
      },
      productStats,
      reviews: reviews.map((r) => ({
        id: r.id,
        rating: r.rating,
        comment: r.comment,
        createdAt: r.createdAt.toISOString(),
        reviewerName: r.user?.name || "Customer",
        product: r.product,
      })),
    })
  } catch (error) {
    console.error("[GET /api/farmer/reviews]", error)
    return NextResponse.json({ error: "Failed to load customer reviews" }, { status: 500 })
  }
}
