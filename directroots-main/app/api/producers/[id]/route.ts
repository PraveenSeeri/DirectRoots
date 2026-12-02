import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { getPublicAnonymizedLocation, hasConfirmedLocation } from "@/lib/location"
import { parseFarmerAvailability, cleanFarmerBio } from "@/lib/farmer-availability"

// ─── GET /api/producers/[id] ──────────────────────────────────────────────────
// Public. Returns a producer's public profile, catalog, and verified statistics.
// Restricts queries strictly to FARMER and ARTISAN roles.
// Protects seller privacy: does not expose exact private coordinates or street addresses.
// ─────────────────────────────────────────────────────────────────────────────
export async function GET(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id: rawId } = await params
  const id = parseInt(rawId)
  if (isNaN(id) || id <= 0) {
    return NextResponse.json({ error: "Invalid producer ID" }, { status: 400 })
  }

  const { searchParams } = new URL(req.url)
  const rawLat = searchParams.get("lat")
  const rawLng = searchParams.get("lng")
  const customerLat = (rawLat && !isNaN(parseFloat(rawLat))) ? parseFloat(rawLat) : null
  const customerLng = (rawLng && !isNaN(parseFloat(rawLng))) ? parseFloat(rawLng) : null

  // 1. Fetch Producer Record (Strictly FARMER or ARTISAN)
  const producer = await prisma.user.findFirst({
    where: {
      id,
      role: { in: ["FARMER", "ARTISAN"] },
    },
    select: {
      id: true,
      name: true,
      farmName: true,
      bio: true,
      profileImage: true,
      role: true,
      address: true,
      lat: true,
      lng: true,
      emailVerified: true,
      createdAt: true,
      products: {
        where: { stock: { gte: 0 } },
        select: {
          id: true,
          name: true,
          description: true,
          price: true,
          stock: true,
          imageUrl: true,
          category: true,
          unit: true,
          harvestDate: true,
          isOrganic: true,
          isHandmade: true,
          craftType: true,
          createdAt: true,
        },
        orderBy: { createdAt: "desc" },
      },
    },
  })

  // Return 404 for non-existent users, customer accounts, or admin accounts (prevent role enumeration)
  if (!producer) {
    return NextResponse.json({ error: "Producer not found" }, { status: 404 })
  }

  // 2. Compute Haversine distance if customer coordinates provided
  let distanceKm: number | null = null
  if (
    customerLat !== null &&
    customerLng !== null &&
    producer.lat !== null &&
    producer.lng !== null &&
    !isNaN(customerLat) &&
    !isNaN(customerLng) &&
    customerLat >= -90 && customerLat <= 90 &&
    customerLng >= -180 && customerLng <= 180
  ) {
    const R = 6371
    const dLat = ((producer.lat - customerLat) * Math.PI) / 180
    const dLng = ((producer.lng - customerLng) * Math.PI) / 180
    const a =
      Math.sin(dLat / 2) ** 2 +
      Math.cos((customerLat * Math.PI) / 180) *
      Math.cos((producer.lat * Math.PI) / 180) *
      Math.sin(dLng / 2) ** 2
    distanceKm = parseFloat((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))).toFixed(2))
  }

  // 3. Aggregate unarchived reviews across all of this producer's products (Zero N+1)
  const [reviewAggregate, completedDeliveries, rawProductStats, recentReviews] = await Promise.all([
    // Producer overall rating & review count
    prisma.productReview.aggregate({
      where: {
        product: { farmerId: id },
        isArchived: false,
      },
      _avg: { rating: true },
      _count: { id: true },
    }),
    // Count of completed buyer orders delivered
    prisma.orderItem.count({
      where: {
        product: { farmerId: id },
        order: { status: "DELIVERED" },
      },
    }),
    // Per-product review stats for catalog products
    prisma.$queryRaw<{ productId: number; avgRating: number; reviewCount: bigint }[]>`
      SELECT 
        pr."productId",
        ROUND(AVG(pr."rating")::numeric, 2)::float AS "avgRating",
        COUNT(pr."id") AS "reviewCount"
      FROM "ProductReview" pr
      JOIN "Product" p ON pr."productId" = p."id"
      WHERE p."farmerId" = ${id} AND pr."isArchived" = false
      GROUP BY pr."productId"
    `,
    // Up to 10 latest unarchived buyer reviews for the storefront testimonials
    prisma.productReview.findMany({
      where: {
        product: { farmerId: id },
        isArchived: false,
      },
      select: {
        id: true,
        rating: true,
        comment: true,
        createdAt: true,
        product: { select: { id: true, name: true } },
        user: { select: { name: true } },
      },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
  ])

  // Build lookup map for product review statistics
  const productStatsMap = new Map<number, { avgRating: number; reviewCount: number }>()
  for (const row of rawProductStats) {
    productStatsMap.set(row.productId, {
      avgRating: row.avgRating || 0,
      reviewCount: Number(row.reviewCount || 0),
    })
  }

  const enrichedProducts = producer.products.map((p) => {
    const stats = productStatsMap.get(p.id) || { avgRating: 0, reviewCount: 0 }
    return {
      ...p,
      averageRating: stats.avgRating,
      reviewCount: stats.reviewCount,
    }
  })

  const sanitizedReviews = recentReviews.map((r) => ({
    id: r.id,
    rating: r.rating,
    comment: r.comment,
    createdAt: r.createdAt,
    productName: r.product?.name || "DirectRoots Product",
    reviewerName: r.user?.name || "Verified Customer",
  }))

  const averageRating = reviewAggregate._avg.rating
    ? parseFloat(reviewAggregate._avg.rating.toFixed(2))
    : 0
  const totalReviews = reviewAggregate._count.id || 0

  // 4. Location Anonymization via Authoritative Allowlist
  const anonymizedLocation = getPublicAnonymizedLocation(producer.address)

  // 5. Return Public Sanitized Response
  return NextResponse.json({
    id: producer.id,
    name: producer.name,
    farmName: producer.farmName || producer.name,
    bio: cleanFarmerBio(producer.bio),
    availability: parseFarmerAvailability(producer.bio),
    profileImage: producer.profileImage,
    role: producer.role,
    location: anonymizedLocation,
    distanceKm,
    createdAt: producer.createdAt,
    stats: {
      averageRating,
      totalReviews,
      completedDeliveries,
    },
    trustBadges: {
      locationConfirmed: hasConfirmedLocation(producer),
      emailConfirmed: producer.emailVerified !== null,
    },
    products: enrichedProducts,
    reviews: sanitizedReviews,
  })
}
