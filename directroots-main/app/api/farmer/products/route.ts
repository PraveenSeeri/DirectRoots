import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { prisma } from "@/lib/prisma"
import { authOptions } from "../../auth/[...nextauth]/route"

export const dynamic = "force-dynamic"

// ─── GET /api/farmer/products ──────────────────────────────────────────────────
// Returns only products owned by the logged-in FARMER, ARTISAN, or ADMIN.
// Supports ?includeInactive=true to include deactivated/archived (stock === 0) items
// and computes per-product sales + rating performance from real database records.
// ──────────────────────────────────────────────────────────────────────────────
export async function GET(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  const role = session.user.role
  if (role !== "FARMER" && role !== "ARTISAN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Access denied" }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const includeInactive = searchParams.get("includeInactive") === "true"
  const farmerId = parseInt(session.user.id)

  const [products, activeOrderItems] = await Promise.all([
    prisma.product.findMany({
      where: {
        farmerId,
        ...(includeInactive ? {} : { stock: { gt: 0 } }),
      },
      include: {
        _count: {
          select: {
            orderItems: true,
            groupOrders: true,
            reviews: true,
          },
        },
        reviews: {
          where: { isArchived: false },
          select: { rating: true },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.orderItem.findMany({
      where: {
        product: { farmerId },
        status: { not: "CANCELLED" },
        order: { status: { not: "CANCELLED" } },
      },
      select: {
        productId: true,
        orderId: true,
        quantity: true,
        price: true,
      },
    }),
  ])

  const salesByProduct = new Map<
    number,
    { unitsSold: number; revenue: number; orderIds: Set<number> }
  >()
  for (const item of activeOrderItems) {
    const entry = salesByProduct.get(item.productId) || {
      unitsSold: 0,
      revenue: 0,
      orderIds: new Set<number>(),
    }
    entry.unitsSold += item.quantity
    entry.revenue += Number(item.price) * item.quantity
    entry.orderIds.add(item.orderId)
    salesByProduct.set(item.productId, entry)
  }

  const enriched = products.map(({ reviews, _count, ...p }) => {
    const perf = salesByProduct.get(p.id)
    const reviewCount = reviews.length
    const averageRating =
      reviewCount > 0
        ? Number((reviews.reduce((sum, r) => sum + r.rating, 0) / reviewCount).toFixed(2))
        : 0
    const hasHistory =
      _count.orderItems > 0 || _count.groupOrders > 0 || _count.reviews > 0

    return {
      ...p,
      unitsSold: perf?.unitsSold || 0,
      revenue: Number((perf?.revenue || 0).toFixed(2)),
      orderCount: perf?.orderIds.size || 0,
      reviewCount,
      averageRating,
      hasHistory,
      isActive: p.stock > 0,
    }
  })

  return NextResponse.json(enriched)
}
