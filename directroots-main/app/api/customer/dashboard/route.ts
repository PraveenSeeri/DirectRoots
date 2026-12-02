import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { hasConfirmedLocation } from "@/lib/location"
import {
  MAX_HYPERLOCAL_RADIUS_KM,
  getCustomerAddresses,
  getCustomerBudgetConfig,
  getCustomerPreferences,
  getProductRatingMap,
  getRecentlyViewedProductIds,
  requireCustomerSession,
  serializeCustomerProduct,
} from "@/lib/customer-data"

export const dynamic = "force-dynamic"

const productInclude = {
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
} as const

export async function GET() {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  const userId = auth.userId
  const now = new Date()
  const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

  try {
    const [
      user,
      addresses,
      preferences,
      budgetConfig,
      recentViewedIds,
      orders,
      wishlistItems,
      cartAgg,
      unreadNotifications,
      trendingCounts,
      surplusListings,
      allActiveProducts,
    ] = await Promise.all([
      prisma.user.findUnique({
        where: { id: userId },
        select: { id: true, name: true, email: true, profileImage: true, address: true, lat: true, lng: true, role: true },
      }),
      getCustomerAddresses(userId),
      getCustomerPreferences(userId),
      getCustomerBudgetConfig(userId),
      getRecentlyViewedProductIds(userId),
      prisma.order.findMany({
        where: { userId },
        orderBy: { createdAt: "desc" },
        include: {
          payments: { select: { id: true, status: true, provider: true, amountPaise: true, createdAt: true } },
          pickupPoint: { select: { id: true, name: true, address: true, operatingHours: true } },
          pickupSlot: { select: { id: true, startTime: true, endTime: true } },
          items: {
            include: {
              product: {
                select: {
                  id: true,
                  name: true,
                  category: true,
                  unit: true,
                  imageUrl: true,
                  price: true,
                  stock: true,
                },
              },
            },
          },
        },
      }),
      prisma.wishlistItem.findMany({
        where: { userId },
        include: {
          product: {
            select: {
              id: true,
              name: true,
              category: true,
              price: true,
              stock: true,
            },
          },
        },
      }),
      prisma.cartItem.aggregate({
        where: { userId },
        _sum: { quantity: true },
      }),
      prisma.inAppNotification.count({
        where: { userId, isRead: false },
      }),
      prisma.orderItem.groupBy({
        by: ["productId"],
        where: { order: { status: { not: "CANCELLED" } } },
        _sum: { quantity: true },
        orderBy: { _sum: { quantity: "desc" } },
        take: 16,
      }),
      prisma.surplusListing.findMany({
        where: {
          status: "ACTIVE",
          quantityAvailable: { gt: 0 },
          expiresAt: { gt: now },
        },
        include: {
          producer: { select: { id: true, name: true, farmName: true, address: true } },
        },
        orderBy: { expiresAt: "asc" },
        take: 6,
      }),
      prisma.product.findMany({
        where: { stock: { gt: 0 } },
        include: productInclude,
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ])

    if (!user) {
      return NextResponse.json({ error: "Customer record not found." }, { status: 404 })
    }

    const defaultAddress = addresses.find((a) => a.isDefault) || addresses[0] || null
    const confirmedCoords =
      defaultAddress?.lat != null &&
      defaultAddress?.lng != null &&
      hasConfirmedLocation({ lat: defaultAddress.lat, lng: defaultAddress.lng })
        ? { lat: defaultAddress.lat, lng: defaultAddress.lng }
        : hasConfirmedLocation({ lat: user.lat, lng: user.lng }) && user.lat != null && user.lng != null
        ? { lat: user.lat, lng: user.lng }
        : null

    const productIds = allActiveProducts.map((p) => p.id)
    const ratingMap = await getProductRatingMap(productIds)
    const serialize = (p: (typeof allActiveProducts)[number]) => {
      const stats = ratingMap.get(p.id)
      return serializeCustomerProduct(p, confirmedCoords, stats?.avg ?? 0, stats?.count ?? 0)
    }

    const serializedById = new Map<number, ReturnType<typeof serialize>>()
    const serializedAll = allActiveProducts.map((p) => {
      const s = serialize(p)
      serializedById.set(p.id, s)
      return s
    })

    const activeStatuses = new Set(["PENDING", "PREPARING", "OUT_FOR_DELIVERY"])
    const activeOrdersList = orders.filter((o) => activeStatuses.has(o.status))
    const deliveredOrdersCount = orders.filter((o) => o.status === "DELIVERED").length
    const cancelledOrdersCount = orders.filter((o) => o.status === "CANCELLED").length

    const monthlySpend =
      Math.round(
        orders
          .filter((o) => {
            if (o.status === "CANCELLED" || o.createdAt < monthStart) return false
            const hasRefund = o.payments.some((p) => p.status === "REFUNDED" || p.status === "REFUND_PROCESSING")
            return !hasRefund
          })
          .reduce((sum, o) => sum + o.total, 0) * 100
      ) / 100

    let wishlistPriceDropsCount = 0
    let potentialWishlistSavings = 0
    for (const w of wishlistItems) {
      const drop = w.lastObservedPrice - w.product.price
      if (drop > 0.01) {
        wishlistPriceDropsCount++
        potentialWishlistSavings += drop
      }
    }

    const purchasedIds: number[] = []
    const preferredCategories = new Set<string>()
    for (const order of orders) {
      if (order.status === "CANCELLED") continue
      for (const item of order.items) {
        if (!item.product) continue
        preferredCategories.add(item.product.category)
        if (!purchasedIds.includes(item.product.id) && serializedById.has(item.product.id)) {
          purchasedIds.push(item.product.id)
        }
      }
    }
    for (const w of wishlistItems) {
      preferredCategories.add(w.product.category)
    }

    const recentlyPurchased = purchasedIds
      .slice(0, 8)
      .map((id) => serializedById.get(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))

    const recommended = [...serializedAll]
      .filter((p) => (confirmedCoords ? p.distanceKm === null || p.distanceKm <= MAX_HYPERLOCAL_RADIUS_KM : true))
      .sort((a, b) => {
        const aPref = preferredCategories.has(a.category) ? 1 : 0
        const bPref = preferredCategories.has(b.category) ? 1 : 0
        if (bPref !== aPref) return bPref - aPref
        if (b.rating !== a.rating) return b.rating - a.rating
        return b.stock - a.stock
      })
      .slice(0, 8)

    const orderVolumeMap = new Map<number, number>()
    for (const row of trendingCounts) {
      orderVolumeMap.set(row.productId, row._sum.quantity ?? 0)
    }
    const trending = [...serializedAll]
      .sort((a, b) => {
        const volDiff = (orderVolumeMap.get(b.id) ?? 0) - (orderVolumeMap.get(a.id) ?? 0)
        if (volDiff !== 0) return volDiff
        if (b.reviewCount !== a.reviewCount) return b.reviewCount - a.reviewCount
        return b.rating - a.rating
      })
      .slice(0, 8)
      .map((p) => ({ ...p, orderUnitsSold: orderVolumeMap.get(p.id) ?? 0 }))

    const nearby = confirmedCoords
      ? serializedAll
          .filter((p) => p.distanceKm !== null && p.distanceKm <= MAX_HYPERLOCAL_RADIUS_KM)
          .sort((a, b) => (a.distanceKm ?? 999) - (b.distanceKm ?? 999))
          .slice(0, 8)
      : []

    const seasonalCategories = new Set(["Vegetables", "Fruits", "Spices & Herbs", "Grains & Pulses"])
    const seasonal = [...serializedAll]
      .filter((p) => seasonalCategories.has(p.category) || p.isOrganic)
      .sort((a, b) => {
        const aHarv = a.harvestDate ? new Date(a.harvestDate).getTime() : 0
        const bHarv = b.harvestDate ? new Date(b.harvestDate).getTime() : 0
        if (bHarv !== aHarv) return bHarv - aHarv
        if (a.isOrganic !== b.isOrganic) return a.isOrganic ? -1 : 1
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
      })
      .slice(0, 8)

    const recentlyViewed = recentViewedIds
      .map((id) => serializedById.get(id))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .slice(0, 8)

    return NextResponse.json({
      customer: {
        id: user.id,
        name: user.name,
        email: user.email,
        profileImage: user.profileImage,
        address: defaultAddress?.formattedAddress || user.address || null,
        hasConfirmedLocation: Boolean(confirmedCoords),
        coordinates: confirmedCoords,
      },
      preferences,
      defaultAddress,
      kpis: {
        totalOrders: orders.length,
        activeOrders: activeOrdersList.length,
        deliveredOrders: deliveredOrdersCount,
        cancelledOrders: cancelledOrdersCount,
        wishlistCount: wishlistItems.length,
        wishlistPriceDropsCount,
        potentialWishlistSavings: Math.round(potentialWishlistSavings * 100) / 100,
        cartItemsCount: cartAgg._sum.quantity ?? 0,
        unreadNotifications,
        monthlySpend,
        monthlyBudgetLimit: budgetConfig.monthlyLimit,
      },
      activeOrders: activeOrdersList.slice(0, 5),
      recentOrders: orders.slice(0, 5),
      sections: {
        recentlyPurchased,
        recommended,
        trending,
        nearbyLocationSet: Boolean(confirmedCoords),
        nearby,
        seasonal,
        recentlyViewed,
        surplusOffers: surplusListings.map((s) => ({
          id: s.id,
          title: s.productName,
          category: "Farm Surplus",
          unit: s.unit,
          quantityRemaining: s.quantityAvailable,
          discountPrice: s.offerPrice,
          expiresAt: s.expiresAt,
          farmerName: s.producer.farmName || s.producer.name,
        })),
      },
    })
  } catch (error) {
    console.error("[GET /api/customer/dashboard]", error)
    return NextResponse.json({ error: "Failed to load customer dashboard data." }, { status: 500 })
  }
}
