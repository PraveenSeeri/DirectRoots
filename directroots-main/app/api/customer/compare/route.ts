import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { hasConfirmedLocation } from "@/lib/location"
import {
  getCustomerAddresses,
  normalizeComparisonUnit,
  requireCustomerSession,
  serializeCustomerProduct,
} from "@/lib/customer-data"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  const { searchParams } = new URL(req.url)
  const rawQuery = (searchParams.get("q") || "").trim().slice(0, 80)
  const productIdParam = searchParams.get("productId")
  const categoryParam = (searchParams.get("category") || "").trim()

  try {
    const [user, addresses] = await Promise.all([
      prisma.user.findUnique({ where: { id: auth.userId }, select: { lat: true, lng: true } }),
      getCustomerAddresses(auth.userId),
    ])

    const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0]
    const customerCoords =
      defaultAddr?.lat != null && defaultAddr?.lng != null && hasConfirmedLocation({ lat: defaultAddr.lat, lng: defaultAddr.lng })
        ? { lat: defaultAddr.lat, lng: defaultAddr.lng }
        : user && hasConfirmedLocation(user) && user.lat != null && user.lng != null
        ? { lat: user.lat, lng: user.lng }
        : null

    let seedQuery = rawQuery
    let seedCategory = categoryParam
    let anchorUnitGroup: "weight" | "volume" | "count" | null = null
    let anchorUnit: string | null = null

    if (productIdParam) {
      const pid = Number.parseInt(productIdParam, 10)
      if (Number.isInteger(pid) && pid > 0) {
        const anchor = await prisma.product.findUnique({ where: { id: pid } })
        if (anchor) {
          if (!seedQuery) seedQuery = anchor.name
          if (!seedCategory) seedCategory = anchor.category
          const norm = normalizeComparisonUnit(anchor.unit, anchor.price)
          anchorUnitGroup = norm.unitGroup
          anchorUnit = anchor.unit
        }
      }
    }

    const searchTerms = seedQuery
      .toLowerCase()
      .split(/\s+/)
      .filter((t) => t.length >= 3 && !["organic", "fresh", "farm", "local", "desi", "pure"].includes(t))

    const whereClause =
      searchTerms.length > 0
        ? {
            stock: { gt: 0 },
            OR: searchTerms.map((term) => ({
              name: { contains: term, mode: "insensitive" as const },
            })),
          }
        : seedCategory
        ? { stock: { gt: 0 }, category: seedCategory }
        : { stock: { gt: 0 } }

    const candidates = await prisma.product.findMany({
      where: whereClause,
      include: {
        farmer: {
          select: {
            id: true,
            name: true,
            farmName: true,
            bio: true,
            profileImage: true,
            emailVerified: true,
            address: true,
            lat: true,
            lng: true,
          },
        },
      },
      orderBy: { price: "asc" },
      take: 40,
    })

    const enriched = candidates.map((p) => {
      const safe = serializeCustomerProduct(p, customerCoords)
      const norm = normalizeComparisonUnit(p.unit, p.price)
      const unitCompatible =
        anchorUnitGroup === null
          ? true
          : anchorUnitGroup === "count"
          ? norm.unitGroup === "count" && p.unit.toLowerCase() === (anchorUnit || "").toLowerCase()
          : norm.unitGroup === anchorUnitGroup

      return {
        ...safe,
        unitComparison: {
          ...norm,
          compatibleWithAnchor: unitCompatible,
        },
      }
    })

    const sorted = enriched.sort((a, b) => {
      if (a.unitComparison.compatibleWithAnchor !== b.unitComparison.compatibleWithAnchor) {
        return a.unitComparison.compatibleWithAnchor ? -1 : 1
      }
      return a.unitComparison.normalizedPrice - b.unitComparison.normalizedPrice
    })

    return NextResponse.json({
      query: seedQuery,
      category: seedCategory || null,
      locationSet: Boolean(customerCoords),
      items: sorted,
    })
  } catch (error) {
    console.error("[GET /api/customer/compare]", error)
    return NextResponse.json({ error: "Failed to compare products." }, { status: 500 })
  }
}
