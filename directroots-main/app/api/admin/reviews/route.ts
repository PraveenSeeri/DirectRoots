// app/api/admin/reviews/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

async function checkAdmin() {
  const session = await getServerSession(authOptions)
  if (!session || session.user.role !== "ADMIN") return null
  return session
}

// ─── GET /api/admin/reviews ───────────────────────────────────────────────────
// Protected. Admin only. Returns reported reviews with full moderation context:
// reports count, reporter identities, reasons, and review metadata.
// ─────────────────────────────────────────────────────────────────────────────
export async function GET(req: Request) {
  const session = await checkAdmin()
  if (!session) {
    return NextResponse.json({ error: "Forbidden: Admin access required." }, { status: 403 })
  }

  try {
    const url = new URL(req.url)
    const statusFilter = url.searchParams.get("status") // "PENDING" | "DISMISSED" | "RESOLVED" | "ALL"

    const reviews = await prisma.productReview.findMany({
      where: {
        reports:
          statusFilter && statusFilter !== "ALL"
            ? {
                some: {
                  status: statusFilter as "PENDING" | "DISMISSED" | "RESOLVED",
                },
              }
            : {
                some: {}, // Only reviews that have at least one report
              },
      },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            imageUrl: true,
            category: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        reports: {
          orderBy: { createdAt: "desc" },
          include: {
            reporter: {
              select: {
                id: true,
                name: true,
                email: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    const formattedReviews = reviews.map((r) => {
      const pendingCount = r.reports.filter((rep) => rep.status === "PENDING").length
      const dismissedCount = r.reports.filter((rep) => rep.status === "DISMISSED").length
      const resolvedCount = r.reports.filter((rep) => rep.status === "RESOLVED").length

      return {
        id: r.id,
        productId: r.productId,
        productName: r.product.name,
        productImage: r.product.imageUrl,
        category: r.product.category,
        reviewerId: r.userId,
        reviewerName: r.user?.name || "Former DirectRoots Customer",
        reviewerEmail: r.user?.email || "Deleted account",
        rating: r.rating,
        comment: r.comment,
        isArchived: r.isArchived,
        createdAt: r.createdAt,
        updatedAt: r.updatedAt,
        pendingReportsCount: pendingCount,
        totalReportsCount: r.reports.length,
        reportsSummary: {
          pending: pendingCount,
          dismissed: dismissedCount,
          resolved: resolvedCount,
        },
        reports: r.reports.map((rep) => ({
          id: rep.id,
          reporterName: rep.reporter?.name || "Anonymous User",
          reporterEmail: rep.reporter?.email || "N/A",
          reason: rep.reason,
          status: rep.status,
          createdAt: rep.createdAt,
        })),
      }
    })

    return NextResponse.json(formattedReviews)
  } catch (error) {
    console.error("[GET /api/admin/reviews]", error)
    return NextResponse.json({ error: "Failed to load reported reviews." }, { status: 500 })
  }
}
