// app/api/products/[id]/reviews/report/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
import { checkRateLimit } from "@/lib/rate-limit"
import { Prisma } from "@prisma/client"

// ─── POST /api/products/[id]/reviews/report ──────────────────────────────────
// Protected endpoint. Allows authenticated users to report inappropriate reviews.
// Enforces:
// 1. Rate limiting: max 5 reports per 10 minutes per IP/user
// 2. Auth: Must be signed in
// 3. Product-review association mismatch guard
// 4. Self-report guard (cannot report own review)
// 5. Reason length bounds (5 to 500 characters, no silent truncation)
// 6. Duplicate prevention (unique reviewId + reporterId)
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1. Rate limiting defense against abuse (5 reports / 10 minutes)
  const rateLimit = checkRateLimit(req, "report_review", 5, 600)
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: "Too many reports submitted. Please wait before reporting again." },
      {
        status: 429,
        headers: rateLimit.retryAfter
          ? { "Retry-After": rateLimit.retryAfter.toString() }
          : undefined,
      }
    )
  }

  // 2. Authentication guard
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json(
      { error: "Please sign in to report a review." },
      { status: 401 }
    )
  }

  // 3. Product ID validation from URL
  const { id: rawId } = await params
  const productId = parseInt(rawId)
  if (isNaN(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product ID." }, { status: 400 })
  }

  const reporterId = parseInt(session.user.id)
  if (isNaN(reporterId)) {
    return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const { reviewId, reason } = body

    // 4. Review ID validation
    const rId = parseInt(reviewId)
    if (isNaN(rId) || rId <= 0) {
      return NextResponse.json(
        { error: "A valid positive review ID is required." },
        { status: 400 }
      )
    }

    // 5. Server-side Reason Bounds Validation (no silent truncation)
    if (typeof reason !== "string") {
      return NextResponse.json(
        { error: "Report reason must be a text string." },
        { status: 400 }
      )
    }

    const cleanReason = reason.trim()
    if (cleanReason.length < 5) {
      return NextResponse.json(
        { error: "Report reason must be at least 5 characters long." },
        { status: 400 }
      )
    }

    if (cleanReason.length > 500) {
      return NextResponse.json(
        { error: "Report reason cannot exceed 500 characters." },
        { status: 400 }
      )
    }

    // 6. Review existence & Product Match Guard
    const review = await prisma.productReview.findUnique({
      where: { id: rId },
      select: { id: true, productId: true, userId: true, isArchived: true },
    })

    if (!review) {
      return NextResponse.json({ error: "Review not found." }, { status: 404 })
    }

    if (review.productId !== productId) {
      return NextResponse.json(
        { error: "Review does not belong to the specified product." },
        { status: 400 }
      )
    }

    // 7. Self-report Guard
    if (review.userId === reporterId) {
      return NextResponse.json(
        { error: "You cannot report your own review." },
        { status: 400 }
      )
    }

    // 8. Create Report with unique constraint conflict handling
    const report = await prisma.reviewReport.create({
      data: {
        reviewId: rId,
        reporterId,
        reason: cleanReason,
        status: "PENDING",
      },
    })

    return NextResponse.json(
      {
        success: true,
        message: "Thank you. Your report has been submitted for moderation.",
        reportId: report.id,
      },
      { status: 201 }
    )
  } catch (error) {
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") {
      return NextResponse.json(
        { error: "You have already submitted a report for this review." },
        { status: 409 }
      )
    }

    console.error("[POST /api/products/[id]/reviews/report]", error)
    return NextResponse.json(
      { error: "Failed to submit report. Please try again." },
      { status: 500 }
    )
  }
}
