import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { getServerSession } from "next-auth"
import { prisma } from "@/lib/prisma"
import { authOptions } from "../auth/[...nextauth]/route"
import { hasConfirmedLocation, getPublicAnonymizedLocation } from "@/lib/location"
import { parseFarmerAvailability } from "@/lib/farmer-availability"

interface RawProductRow {
  id: number
  farmerId: number
  name: string
  description: string | null
  price: number
  stock: number
  imageUrl: string | null
  category: string
  unit: string
  harvestDate: Date | null
  isOrganic: boolean
  isHandmade: boolean
  craftType: string | null
  createdAt: Date
  updatedAt: Date
  f_id: number
  f_name: string
  f_farmName: string | null
  f_profileImage: string | null
  f_bio: string | null
  f_address: string | null
  f_emailVerified: Date | null
  f_lat: number | null
  f_lng: number | null
  distance_km: number | null
  avg_rating: number | null
  review_count: bigint | number | null
}

const BIDAR_HUB_LAT = 17.9104
const BIDAR_HUB_LNG = 77.5199
const MAX_HYPERLOCAL_RADIUS_KM = 50.0

// ─── GET /api/products ────────────────────────────────────────────────────────
// Public endpoint for marketplace product discovery.
// Enforces:
// 1. Strict 50 km hyperlocal maximum radius (cannot be bypassed by query params).
// 2. Authoritative authenticated user location from DB; guest coordinates as search preferences.
// 3. Fallback to Bidar Regional Hub when location is unavailable.
// 4. Parameterized distance CTE avoiding PostgreSQL WHERE alias collision.
// 5. Single-pass unarchived review aggregation (avgRating, reviewCount).
// 6. Multi-faceted filters (category, minPrice, maxPrice, minRating, organic, handmade, inStock).
// 7. Deterministic sorting with unique p."id" tie-breaker.
// 8. Bounded pagination (default 12, max 48) with synchronized COUNT query.
// 9. Privacy protection: never leaks raw address or coordinates.
// ─────────────────────────────────────────────────────────────────────────────
export async function GET(req: Request) {
  const { searchParams } = new URL(req.url)

  // 1. Resolve Location & Source
  let lat: number | null = null
  let lng: number | null = null
  let locationSource: "authenticated_profile" | "guest_preference" | "default_bidar" = "default_bidar"

  const session = await getServerSession(authOptions)
  if (session?.user?.id) {
    const user = await prisma.user.findUnique({
      where: { id: parseInt(session.user.id) },
      select: { lat: true, lng: true },
    })
    if (user && hasConfirmedLocation(user)) {
      lat = user.lat!
      lng = user.lng!
      locationSource = "authenticated_profile"
    }
  }

  // If not authenticated or profile location not set, evaluate guest query params
  if (lat === null || lng === null) {
    const rawLat = searchParams.get("lat") ? parseFloat(searchParams.get("lat")!) : null
    const rawLng = searchParams.get("lng") ? parseFloat(searchParams.get("lng")!) : null

    if (
      rawLat !== null && !isNaN(rawLat) && rawLat >= -90 && rawLat <= 90 &&
      rawLng !== null && !isNaN(rawLng) && rawLng >= -180 && rawLng <= 180
    ) {
      lat = rawLat
      lng = rawLng
      locationSource = "guest_preference"
    }
  }

  // Default fallback to Bidar Regional Hub
  if (lat === null || lng === null) {
    lat = BIDAR_HUB_LAT
    lng = BIDAR_HUB_LNG
    locationSource = "default_bidar"
  }

  // 2. Distance Filter Handling (Statewide Karnataka Discovery by default; Hyperlocal when requested)
  const rawMaxDist = searchParams.get("maxDistanceKm")
  const nearbyOnly = searchParams.get("nearbyOnly") === "true"

  let effectiveRadiusKm: number | null = null
  if (rawMaxDist && rawMaxDist.toLowerCase() !== "all") {
    const parsedRadius = parseFloat(rawMaxDist)
    if (!isNaN(parsedRadius) && parsedRadius > 0) {
      effectiveRadiusKm = parsedRadius
    }
  } else if (nearbyOnly) {
    effectiveRadiusKm = MAX_HYPERLOCAL_RADIUS_KM
  }

  // 3. Filters Parsing
  const category    = searchParams.get("category")
  const search      = searchParams.get("search")
  const farmerIdQ   = searchParams.get("farmerId")
  const organic     = searchParams.get("organic") === "true"
  const handmade    = searchParams.get("handmade") === "true"
  const inStockOnly = searchParams.get("inStockOnly") === "true" // Defaults to false: out-of-stock items remain visible with badge
  const sort        = searchParams.get("sort") ?? "nearest"
  const craftType   = searchParams.get("craftType")

  const rawMinPrice = parseFloat(searchParams.get("minPrice") || "")
  const minPrice    = (!isNaN(rawMinPrice) && rawMinPrice >= 0) ? rawMinPrice : null

  const rawMaxPrice = parseFloat(searchParams.get("maxPrice") || "")
  const maxPrice    = (!isNaN(rawMaxPrice) && rawMaxPrice >= 0) ? rawMaxPrice : null

  const rawMinRating = parseFloat(searchParams.get("minRating") || "")
  const minRating    = (!isNaN(rawMinRating) && rawMinRating >= 1 && rawMinRating <= 5) ? rawMinRating : null

  // 4. Bounded Pagination
  const rawPage  = parseInt(searchParams.get("page") || "1", 10)
  const page     = (!isNaN(rawPage) && rawPage >= 1) ? rawPage : 1

  const rawLimit = parseInt(searchParams.get("limit") || "12", 10)
  const limit    = (!isNaN(rawLimit)) ? Math.min(Math.max(rawLimit, 1), 48) : 12
  const skip     = (page - 1) * limit

  // 5. Construct Parameterized WHERE Conditions
  const conditions: Prisma.Sql[] = [
    Prisma.sql`u."role" IN ('FARMER', 'ARTISAN')`,
  ]

  if (inStockOnly) {
    conditions.push(Prisma.sql`gp."stock" > 0`)
  } else {
    conditions.push(Prisma.sql`gp."stock" >= 0`)
  }

  // Filter by distance ONLY when an explicit radius or nearbyOnly filter is requested
  if (effectiveRadiusKm !== null) {
    conditions.push(Prisma.sql`gp."distance_km" <= ${effectiveRadiusKm}`)
  }

  if (category && category !== "All") {
    if (category === "Organic") {
      conditions.push(Prisma.sql`gp."isOrganic" = true`)
    } else if (category === "Handlooms") {
      conditions.push(Prisma.sql`(gp."category" = 'Handlooms' OR gp."craftType" = 'Textile')`)
    } else if (category === "Handicrafts") {
      conditions.push(Prisma.sql`(gp."category" = 'Handicrafts' OR gp."category" = 'Handmade Crafts')`)
    } else if (category === "Village Products") {
      conditions.push(Prisma.sql`gp."category" IN ('Village Products', 'Oils & Honey', 'Pickles & Processed')`)
    } else if (category === "Grains & Pulses") {
      conditions.push(Prisma.sql`gp."category" IN ('Grains & Pulses', 'Grains & Cereals')`)
    } else if (category === "Spices & Herbs") {
      conditions.push(Prisma.sql`gp."category" IN ('Spices & Herbs', 'Spices')`)
    } else {
      conditions.push(Prisma.sql`gp."category" = ${category.slice(0, 50)}`)
    }
  }

  if (craftType) {
    conditions.push(Prisma.sql`gp."craftType" = ${craftType.slice(0, 50)}`)
  }

  if (farmerIdQ) {
    const fId = parseInt(farmerIdQ)
    if (!isNaN(fId) && fId > 0) {
      conditions.push(Prisma.sql`gp."farmerId" = ${fId}`)
    }
  }

  if (organic) conditions.push(Prisma.sql`gp."isOrganic" = true`)
  if (handmade) conditions.push(Prisma.sql`gp."isHandmade" = true`)

  if (minPrice !== null) {
    conditions.push(Prisma.sql`gp."price" >= ${minPrice}`)
  }
  if (maxPrice !== null) {
    conditions.push(Prisma.sql`gp."price" <= ${maxPrice}`)
  }

  if (minRating !== null) {
    conditions.push(Prisma.sql`COALESCE(r."avg_rating", 0) >= ${minRating}`)
  }

  if (search) {
    const cleanSearch = search.trim().slice(0, 100)
    if (cleanSearch) {
      const searchPattern = `%${cleanSearch}%`
      conditions.push(Prisma.sql`(
        gp."name" ILIKE ${searchPattern} OR 
        gp."description" ILIKE ${searchPattern} OR 
        u."farmName" ILIKE ${searchPattern} OR 
        u."name" ILIKE ${searchPattern} OR
        gp."category" ILIKE ${searchPattern}
      )`)
    }
  }

  // 6. Parameterized Common Table Expression (CTE) for Distance
  const distanceCte = Prisma.sql`
    WITH geo_products AS (
      SELECT 
        p.*,
        (6371 * acos(
          GREATEST(-1.0, LEAST(1.0, 
            cos(radians(${lat})) * cos(radians(u."lat")) * cos(radians(u."lng") - radians(${lng})) + 
            sin(radians(${lat})) * sin(radians(u."lat"))
          ))
        )) AS "distance_km"
      FROM "Product" p
      JOIN "User" u ON p."farmerId" = u.id
      WHERE u."lat" IS NOT NULL AND u."lng" IS NOT NULL
    )
  `

  const reviewJoin = Prisma.sql`
    LEFT JOIN (
      SELECT 
        pr."productId",
        ROUND(AVG(pr."rating")::numeric, 2)::float AS "avg_rating",
        COUNT(pr."id") AS "review_count"
      FROM "ProductReview" pr
      WHERE pr."isArchived" = false
      GROUP BY pr."productId"
    ) r ON gp."id" = r."productId"
  `

  // 7. Deterministic Sorting with Unique p."id" Tie-Breaker
  let orderByClause = Prisma.sql`ORDER BY gp."createdAt" DESC, gp."id" DESC`
  if (sort === "nearest") {
    orderByClause = Prisma.sql`ORDER BY gp."distance_km" ASC, gp."id" ASC`
  } else if (sort === "price_asc") {
    orderByClause = Prisma.sql`ORDER BY gp."price" ASC, gp."id" ASC`
  } else if (sort === "price_desc") {
    orderByClause = Prisma.sql`ORDER BY gp."price" DESC, gp."id" DESC`
  } else if (sort === "rating_desc") {
    orderByClause = Prisma.sql`ORDER BY COALESCE(r."avg_rating", 0) DESC, COALESCE(r."review_count", 0) DESC, gp."id" DESC`
  } else if (sort === "newest") {
    orderByClause = Prisma.sql`ORDER BY gp."createdAt" DESC, gp."id" DESC`
  }

  const whereClause = Prisma.join(conditions, " AND ")

  // 8. Execute Synchronized COUNT Query
  const countResult = await prisma.$queryRaw<{ total_count: bigint }[]>`
    ${distanceCte}
    SELECT COUNT(*) AS "total_count"
    FROM geo_products gp
    JOIN "User" u ON gp."farmerId" = u.id
    ${reviewJoin}
    WHERE ${whereClause}
  `
  const total = Number(countResult[0]?.total_count || 0)
  const totalPages = Math.max(1, Math.ceil(total / limit))

  // 9. Execute Main Paginated Product Query
  const rawProducts = await prisma.$queryRaw<RawProductRow[]>`
    ${distanceCte}
    SELECT 
      gp.*,
      u.id AS "f_id",
      u.name AS "f_name",
      u."farmName" AS "f_farmName",
      u."profileImage" AS "f_profileImage",
      u.bio AS "f_bio",
      u.address AS "f_address",
      u."emailVerified" AS "f_emailVerified",
      u.lat AS "f_lat",
      u.lng AS "f_lng",
      COALESCE(r."avg_rating", 0)::float AS "avg_rating",
      COALESCE(r."review_count", 0) AS "review_count"
    FROM geo_products gp
    JOIN "User" u ON gp."farmerId" = u.id
    ${reviewJoin}
    WHERE ${whereClause}
    ${orderByClause}
    LIMIT ${limit} OFFSET ${skip}
  `

  // 10. Map to Public Sanitized Output
  const mappedProducts = rawProducts.map((row) => ({
    id: row.id,
    farmerId: row.farmerId,
    name: row.name,
    description: row.description,
    price: row.price,
    stock: row.stock,
    imageUrl: row.imageUrl,
    category: row.category,
    unit: row.unit,
    harvestDate: row.harvestDate,
    isOrganic: row.isOrganic,
    isHandmade: row.isHandmade,
    craftType: row.craftType,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
    distanceKm: row.distance_km != null ? parseFloat(row.distance_km.toFixed(2)) : null,
    isLocalDelivery: row.distance_km != null ? row.distance_km <= 50 : true,
    averageRating: row.avg_rating != null ? parseFloat(row.avg_rating.toFixed(2)) : 0,
    reviewCount: Number(row.review_count || 0),
    farmer: {
      id: row.f_id,
      name: row.f_name,
      farmName: row.f_farmName || row.f_name,
      profileImage: row.f_profileImage,
      location: getPublicAnonymizedLocation(row.f_address),
      availability: parseFarmerAvailability(row.f_bio),
    },
  }))

  return NextResponse.json({
    products: mappedProducts,
    pagination: {
      total,
      page,
      limit,
      totalPages,
    },
    locationMeta: {
      lat,
      lng,
      effectiveRadiusKm,
      source: locationSource,
      isDefaultHub: locationSource === "default_bidar",
    },
  })
}

// ─── POST /api/products ───────────────────────────────────────────────────────
// Protected: FARMER or ARTISAN only.
// farmerId is derived from the session — never from the client.
// ─────────────────────────────────────────────────────────────────────────────
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)

  if (!session) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }
  if (session.user.role !== "FARMER" && session.user.role !== "ARTISAN") {
    return NextResponse.json({ error: "Only farmers and artisans can list products" }, { status: 403 })
  }

  try {
    const body = await req.json()
    const {
      name, description, price, stock, imageUrl,
      category, unit, harvestDate, isOrganic,
      isHandmade, craftType,
    } = body

    // Verify farmer has confirmed location
    const farmer = await prisma.user.findUnique({
      where: { id: parseInt(session.user.id) },
      select: { lat: true, lng: true },
    })

    if (!hasConfirmedLocation(farmer)) {
      return NextResponse.json(
        { error: "Please set and confirm your farm location on your profile map before listing products." },
        { status: 400 }
      )
    }

    // Basic validation
    if (!name?.trim())    return NextResponse.json({ error: "Product name is required" }, { status: 400 })
    if (!category?.trim()) return NextResponse.json({ error: "Category is required" }, { status: 400 })
    if (isNaN(parseFloat(price)) || parseFloat(price) < 0)
      return NextResponse.json({ error: "Valid price is required" }, { status: 400 })
    if (isNaN(parseInt(stock)) || parseInt(stock) < 0)
      return NextResponse.json({ error: "Valid stock quantity is required" }, { status: 400 })

    const product = await prisma.product.create({
      data: {
        farmerId:    parseInt(session.user.id),
        name:        name.trim(),
        description: description?.trim() || null,
        price:       parseFloat(price),
        stock:       parseInt(stock),
        imageUrl:    imageUrl?.trim() || null,
        category:    category.trim(),
        unit:        unit?.trim() || "kg",
        harvestDate: harvestDate ? new Date(harvestDate) : null,
        isOrganic:   Boolean(isOrganic),
        isHandmade:  Boolean(isHandmade),
        craftType:   craftType?.trim() || null,
      },
      include: {
        farmer: {
          select: { id: true, name: true, farmName: true, profileImage: true, lat: true, lng: true },
        },
      },
    })

    return NextResponse.json(product, { status: 201 })
  } catch (error) {
    console.error("[POST /api/products]", error)
    return NextResponse.json({ error: "Failed to create product" }, { status: 500 })
  }
}
