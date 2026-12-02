// app/api/admin/reviews/[id]/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

async function checkAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== "ADMIN") return null
  return session
}

// ─── PATCH /api/admin/reviews/[id] ────────────────────────────────────────────
// Protected. Admin only. Performs moderation actions:
// - "DISMISS": Clears pending flags on reports, leaving the review published.
// - "ARCHIVE": Archives the review (isArchived: true), hiding it from the marketplace,
//              and marks pending reports as RESOLVED.
// ─────────────────────────────────────────────────────────────────────────────
export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const session = await checkAdmin()
  if (!session) {
    return NextResponse.json({ error: "Forbidden: Admin access required." }, { status: 403 })
  }

  const { id: rawId } = await params
  const reviewId = parseInt(rawId)
  if (isNaN(reviewId) || reviewId <= 0) {
    return NextResponse.json({ error: "Invalid review ID." }, { status: 400 })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const { action } = body

    if (action !== "DISMISS" && action !== "ARCHIVE") {
      return NextResponse.json(
        { error: 'Invalid moderation action. Must be "DISMISS" or "ARCHIVE".' },
        { status: 400 }
      )
    }

    const review = await prisma.productReview.findUnique({
      where: { id: reviewId },
      select: { id: true, isArchived: true },
    })

    if (!review) {
      return NextResponse.json({ error: "Review not found." }, { status: 404 })
    }

    if (action === "DISMISS") {
      // Dismiss all pending reports for this review
      const updateResult = await prisma.reviewReport.updateMany({
        where: {
          reviewId,
          status: "PENDING",
        },
        data: {
          status: "DISMISSED",
        },
      })

      return NextResponse.json({
        success: true,
        action: "DISMISS",
        message: `Dismissed ${updateResult.count} pending report(s). Review remains active.`,
        isArchived: review.isArchived,
      })
    }

    if (action === "ARCHIVE") {
      // Mark review as archived and resolve all pending reports atomically
      const [updatedReview, updateReports] = await prisma.$transaction([
        prisma.productReview.update({
          where: { id: reviewId },
          data: { isArchived: true },
        }),
        prisma.reviewReport.updateMany({
          where: {
            reviewId,
            status: "PENDING",
          },
          data: {
            status: "RESOLVED",
          },
        }),
      ])

      return NextResponse.json({
        success: true,
        action: "ARCHIVE",
        message: `Review archived and ${updateReports.count} report(s) marked resolved.`,
        isArchived: updatedReview.isArchived,
      })
    }
  } catch (error) {
    console.error("[PATCH /api/admin/reviews/[id]]", error)
    return NextResponse.json({ error: "Failed to process moderation action." }, { status: 500 })
  }
}
