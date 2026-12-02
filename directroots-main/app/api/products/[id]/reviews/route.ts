import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

// ─── GET /api/products/[id]/reviews ──────────────────────────────────────────
// Public endpoint. Returns active reviews, 5-star distribution, average rating,
// and review eligibility for the logged-in customer.
// ─────────────────────────────────────────────────────────────────────────────
export async function GET(
  _req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await params
  const productId = parseInt(rawId)
  if (isNaN(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product ID" }, { status: 400 })
  }

  try {
    const session = await getServerSession(authOptions)

    const reviews = await prisma.productReview.findMany({
      where: {
        productId,
        isArchived: false,
      },
      include: {
        user: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    const totalReviews = reviews.length
    const averageRating =
      totalReviews > 0
        ? parseFloat((reviews.reduce((sum, r) => sum + r.rating, 0) / totalReviews).toFixed(2))
        : 0

    const distribution: Record<number, number> = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 }
    for (const r of reviews) {
      if (r.rating >= 1 && r.rating <= 5) {
        distribution[r.rating]++
      }
    }

    let canReview = false
    let userReview = null

    if (session?.user?.id) {
      const currentUserId = parseInt(session.user.id)
      const existing = reviews.find((r) => r.userId === currentUserId)
      if (existing) {
        userReview = {
          id: existing.id,
          rating: existing.rating,
          comment: existing.comment,
          createdAt: existing.createdAt,
        }
      }

      // Check verified purchase eligibility (CUSTOMER role + DELIVERED order status)
      if (session.user.role === "CUSTOMER") {
        const verifiedDelivery = await prisma.orderItem.findFirst({
          where: {
            productId,
            order: {
              userId: currentUserId,
              status: "DELIVERED",
            },
          },
        })
        canReview = Boolean(verifiedDelivery)
      }
    }

    const sanitizedReviews = reviews.map((r) => ({
      id: r.id,
      rating: r.rating,
      comment: r.comment,
      createdAt: r.createdAt,
      reviewerName: r.user?.name || "Former DirectRoots Customer",
      isOwner: session?.user?.id ? r.userId === parseInt(session.user.id) : false,
    }))

    return NextResponse.json({
      averageRating,
      totalReviews,
      distribution,
      canReview,
      userReview,
      reviews: sanitizedReviews,
    })
  } catch (error) {
    console.error("[GET /api/products/[id]/reviews]", error)
    return NextResponse.json({ error: "Failed to fetch reviews." }, { status: 500 })
  }
}

// ─── POST /api/products/[id]/reviews ─────────────────────────────────────────
// Protected. Customer only. Requires a verified, completed order (status: DELIVERED).
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please sign in to submit a review." }, { status: 401 })
  }

  // 1. Role Enforcement: Only CUSTOMER role can submit product reviews by default
  if (session.user.role !== "CUSTOMER") {
    return NextResponse.json(
      { error: "Product reviews can only be submitted from customer accounts." },
      { status: 403 }
    )
  }

  const { id: rawId } = await params
  const productId = parseInt(rawId)
  if (isNaN(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product ID." }, { status: 400 })
  }

  try {
    const currentUserId = parseInt(session.user.id)

    // 2. Product verification & Producer self-review guard
    const product = await prisma.product.findUnique({
      where: { id: productId },
      select: { id: true, farmerId: true },
    })

    if (!product) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 })
    }

    if (product.farmerId === currentUserId) {
      return NextResponse.json(
        { error: "Producers cannot submit reviews on their own products." },
        { status: 403 }
      )
    }

    // 3. Body Parsing & Server-Side Input Bounds (No silent truncation)
    const body = await req.json().catch(() => ({}))
    const { rating, comment } = body

    const ratingNum = Number(rating)
    if (!Number.isInteger(ratingNum) || ratingNum < 1 || ratingNum > 5) {
      return NextResponse.json(
        { error: "Rating must be an integer between 1 and 5." },
        { status: 400 }
      )
    }

    let cleanComment: string | null = null
    if (comment !== undefined && comment !== null) {
      if (typeof comment !== "string") {
        return NextResponse.json({ error: "Review comment must be text." }, { status: 400 })
      }
      const trimmed = comment.trim()
      if (trimmed.length > 1000) {
        return NextResponse.json(
          { error: "Review comment cannot exceed 1,000 characters." },
          { status: 400 }
        )
      }
      cleanComment = trimmed.length > 0 ? trimmed : null
    }

    // 4. Verified Purchase Enforcement (status === "DELIVERED")
    const verifiedOrder = await prisma.orderItem.findFirst({
      where: {
        productId,
        order: {
          userId: currentUserId,
          status: "DELIVERED",
        },
      },
    })

    if (!verifiedOrder) {
      return NextResponse.json(
        { error: "Only verified buyers who have received a completed delivery can review this product." },
        { status: 403 }
      )
    }

    // 5. Concurrency-Safe Upsert (1 review per customer per product)
    const review = await prisma.productReview.upsert({
      where: {
        productId_userId: {
          productId,
          userId: currentUserId,
        },
      },
      create: {
        productId,
        userId: currentUserId,
        rating: ratingNum,
        comment: cleanComment,
      },
      update: {
        rating: ratingNum,
        comment: cleanComment,
        isArchived: false,
      },
    })

    return NextResponse.json({ success: true, review }, { status: 201 })
  } catch (error) {
    console.error("[POST /api/products/[id]/reviews]", error)
    return NextResponse.json({ error: "Failed to submit review." }, { status: 500 })
  }
}
