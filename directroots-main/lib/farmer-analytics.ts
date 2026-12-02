import { prisma } from "@/lib/prisma"
import { hasConfirmedLocation } from "@/lib/location"

export type FarmerOrderSummaryItem = {
  orderId: number
  createdAt: string
  customerName: string
  status: string
  deliveryType: string
  pickupPointName: string | null
  itemCount: number
  farmerSubtotal: number
  paymentProvider: string
  paymentStatus: string
  settlementStatus: "SETTLED" | "PENDING_SETTLEMENT" | "CANCELLED"
  items: Array<{
    productId: number
    productName: string
    quantity: number
    unit: string
    price: number
    lineTotal: number
  }>
}

export type FarmerProductMetric = {
  id: number
  name: string
  category: string
  price: number
  stock: number
  unit: string
  imageUrl: string | null
  isOrganic: boolean
  isHandmade: boolean
  craftType: string | null
  harvestDate: string | null
  createdAt: string
  updatedAt: string
  unitsSold: number
  revenue: number
  settledRevenue: number
  orderCount: number
  reviewCount: number
  averageRating: number
  hasHistory: boolean
}

export type FarmerDashboardPayload = {
  profile: {
    id: number
    name: string
    farmName: string
    role: string
    locationConfirmed: boolean
    hasBio: boolean
    address: string | null
  }
  kpis: {
    totalSales: number
    settledEarnings: number
    pendingSettlement: number
    cancelledValue: number
    refundPendingAmount: number
    refundedAmount: number
    todayEarnings: number
    weeklyEarnings: number
    monthlyEarnings: number
    platformFeeDeduction: number
    totalProducts: number
    activeProducts: number
    inactiveProducts: number
    lowStockProducts: number
    pendingOrders: number
    preparingOrders: number
    outForDeliveryOrders: number
    completedOrders: number
    cancelledOrders: number
    totalOrders: number
    averageOrderValue: number
    unreadNotificationsCount: number
    overdueCropTasks: number
    dueTodayCropTasks: number
    activeSurplusCount: number
    totalReviewsCount: number
    averageRating: number
  }
  lowStockList: Array<{
    id: number
    name: string
    category: string
    stock: number
    unit: string
    price: number
  }>
  recentOrders: FarmerOrderSummaryItem[]
  recentSales: FarmerOrderSummaryItem[]
  recentNotifications: Array<{
    id: number
    type: string
    title: string
    message: string
    link: string | null
    isRead: boolean
    createdAt: string
  }>
  upcomingCropTasks: Array<{
    id: number
    cropName: string
    title: string
    stage: string
    dueDate: string
    isOverdue: boolean
  }>
  categoryBreakdown: Array<{
    category: string
    productCount: number
    unitsSold: number
    revenue: number
  }>
  productBreakdown: FarmerProductMetric[]
  timeSeries: Array<{
    date: string
    gross: number
    settled: number
    orderCount: number
  }>
}

export async function getFarmerDashboardData(farmerId: number): Promise<FarmerDashboardPayload | null> {
  const user = await prisma.user.findUnique({
    where: { id: farmerId },
    select: {
      id: true,
      name: true,
      farmName: true,
      role: true,
      bio: true,
      address: true,
      lat: true,
      lng: true,
    },
  })

  if (!user) return null

  const [products, orders, notifications, cropActivities, activeSurplusCount] = await Promise.all([
    prisma.product.findMany({
      where: { farmerId },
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
    prisma.order.findMany({
      where: {
        items: {
          some: {
            product: { farmerId },
          },
        },
      },
      include: {
        user: { select: { id: true, name: true } },
        pickupPoint: { select: { name: true } },
        payments: {
          select: { id: true, status: true, provider: true, createdAt: true },
          orderBy: { createdAt: "desc" },
        },
        items: {
          where: {
            product: { farmerId },
          },
          include: {
            product: {
              select: {
                id: true,
                name: true,
                category: true,
                unit: true,
              },
            },
          },
        },
      },
      orderBy: { createdAt: "desc" },
    }),
    prisma.inAppNotification.findMany({
      where: { userId: farmerId },
      orderBy: { createdAt: "desc" },
      take: 10,
    }),
    prisma.cropActivity.findMany({
      where: {
        isCompleted: false,
        crop: { farmerId },
      },
      include: {
        crop: { select: { name: true } },
      },
      orderBy: { dueDate: "asc" },
      take: 10,
    }),
    prisma.surplusListing.count({
      where: { producerId: farmerId, status: "ACTIVE" },
    }),
  ])

  const now = new Date()
  const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
  const startOfWeek = new Date(startOfToday)
  startOfWeek.setDate(startOfWeek.getDate() - 7)
  const startOfMonth = new Date(now.getFullYear(), now.getMonth(), 1)

  let totalSales = 0
  let settledEarnings = 0
  let pendingSettlement = 0
  let cancelledValue = 0
  let refundPendingAmount = 0
  let refundedAmount = 0
  let todayEarnings = 0
  let weeklyEarnings = 0
  let monthlyEarnings = 0

  let pendingOrders = 0
  let preparingOrders = 0
  let outForDeliveryOrders = 0
  let completedOrders = 0
  let cancelledOrders = 0
  let activeOrdersCount = 0

  const productStatsMap = new Map<
    number,
    { unitsSold: number; revenue: number; settledRevenue: number; orderIds: Set<number> }
  >()
  const dailyMap = new Map<string, { gross: number; settled: number; orderCount: number }>()
  const summarizedOrders: FarmerOrderSummaryItem[] = []

  for (const order of orders) {
    const farmerItems = order.items
    if (farmerItems.length === 0) continue

    const isOrderCancelled = order.status === "CANCELLED"
    const activeItems = isOrderCancelled
      ? farmerItems
      : farmerItems.filter((it) => it.status !== "CANCELLED")

    const effectiveItems = activeItems.length > 0 ? activeItems : farmerItems
    const farmerSubtotal = effectiveItems.reduce((sum, it) => sum + Number(it.price) * it.quantity, 0)

    const primaryPayment = order.payments[0]
    const paymentProvider = primaryPayment?.provider || "COD"
    const paymentStatus = primaryPayment?.status || "COD_PENDING"
    const isCaptured = order.payments.some((p) => p.status === "CAPTURED")
    const isCodDelivered = order.status === "DELIVERED" && order.payments.some((p) => p.provider === "COD")
    const isRefundPending = order.payments.some(
      (p) => p.status === "REFUND_PENDING" || p.status === "REFUND_PROCESSING"
    )
    const isRefunded = order.payments.some((p) => p.status === "REFUNDED")

    let settlementStatus: "SETTLED" | "PENDING_SETTLEMENT" | "CANCELLED" = "PENDING_SETTLEMENT"
    if (isOrderCancelled || effectiveItems.every((it) => it.status === "CANCELLED")) {
      settlementStatus = "CANCELLED"
      cancelledValue += farmerSubtotal
      cancelledOrders += 1
      if (isRefunded) {
        refundedAmount += farmerSubtotal
      } else if (isRefundPending) {
        refundPendingAmount += farmerSubtotal
      }
    } else {
      activeOrdersCount += 1
      totalSales += farmerSubtotal

      if (order.status === "PENDING") pendingOrders += 1
      else if (order.status === "PREPARING") preparingOrders += 1
      else if (order.status === "OUT_FOR_DELIVERY") outForDeliveryOrders += 1
      else if (order.status === "DELIVERED") completedOrders += 1

      if (isCaptured || isCodDelivered) {
        settlementStatus = "SETTLED"
        settledEarnings += farmerSubtotal
      } else {
        settlementStatus = "PENDING_SETTLEMENT"
        pendingSettlement += farmerSubtotal
      }

      const orderDate = new Date(order.createdAt)
      if (orderDate >= startOfToday) todayEarnings += farmerSubtotal
      if (orderDate >= startOfWeek) weeklyEarnings += farmerSubtotal
      if (orderDate >= startOfMonth) monthlyEarnings += farmerSubtotal

      const dateKey = orderDate.toISOString().slice(0, 10)
      const dayEntry = dailyMap.get(dateKey) || { gross: 0, settled: 0, orderCount: 0 }
      dayEntry.gross += farmerSubtotal
      if (settlementStatus === "SETTLED") dayEntry.settled += farmerSubtotal
      dayEntry.orderCount += 1
      dailyMap.set(dateKey, dayEntry)

      for (const it of activeItems) {
        const prev = productStatsMap.get(it.productId) || {
          unitsSold: 0,
          revenue: 0,
          settledRevenue: 0,
          orderIds: new Set<number>(),
        }
        const line = Number(it.price) * it.quantity
        prev.unitsSold += it.quantity
        prev.revenue += line
        if (settlementStatus === "SETTLED") prev.settledRevenue += line
        prev.orderIds.add(order.id)
        productStatsMap.set(it.productId, prev)
      }
    }

    summarizedOrders.push({
      orderId: order.id,
      createdAt: order.createdAt.toISOString(),
      customerName: order.user?.name || "Customer",
      status: order.status,
      deliveryType: order.deliveryType,
      pickupPointName: order.pickupPoint?.name || null,
      itemCount: farmerItems.reduce((sum, it) => sum + it.quantity, 0),
      farmerSubtotal: Number(farmerSubtotal.toFixed(2)),
      paymentProvider,
      paymentStatus,
      settlementStatus,
      items: farmerItems.map((it) => ({
        productId: it.productId,
        productName: it.product.name,
        quantity: it.quantity,
        unit: it.product.unit,
        price: Number(it.price),
        lineTotal: Number((Number(it.price) * it.quantity).toFixed(2)),
      })),
    })
  }

  let totalReviewsCount = 0
  let ratingSum = 0
  const categoryMap = new Map<string, { productCount: number; unitsSold: number; revenue: number }>()

  const productBreakdown: FarmerProductMetric[] = products.map((p) => {
    const stat = productStatsMap.get(p.id)
    const unitsSold = stat?.unitsSold || 0
    const revenue = Number((stat?.revenue || 0).toFixed(2))
    const settledRevenue = Number((stat?.settledRevenue || 0).toFixed(2))
    const orderCount = stat?.orderIds.size || 0

    const activeReviews = p.reviews || []
    const reviewCount = activeReviews.length
    const prodRatingSum = activeReviews.reduce((acc, r) => acc + r.rating, 0)
    const averageRating = reviewCount > 0 ? Number((prodRatingSum / reviewCount).toFixed(2)) : 0
    totalReviewsCount += reviewCount
    ratingSum += prodRatingSum

    const catEntry = categoryMap.get(p.category) || { productCount: 0, unitsSold: 0, revenue: 0 }
    catEntry.productCount += 1
    catEntry.unitsSold += unitsSold
    catEntry.revenue += revenue
    categoryMap.set(p.category, catEntry)

    const hasHistory =
      p._count.orderItems > 0 || p._count.groupOrders > 0 || p._count.reviews > 0

    return {
      id: p.id,
      name: p.name,
      category: p.category,
      price: Number(p.price),
      stock: p.stock,
      unit: p.unit,
      imageUrl: p.imageUrl,
      isOrganic: p.isOrganic,
      isHandmade: p.isHandmade,
      craftType: p.craftType,
      harvestDate: p.harvestDate ? p.harvestDate.toISOString() : null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      unitsSold,
      revenue,
      settledRevenue,
      orderCount,
      reviewCount,
      averageRating,
      hasHistory,
    }
  })

  const activeProducts = products.filter((p) => p.stock > 0).length
  const inactiveProducts = products.length - activeProducts
  const lowStockItems = products
    .filter((p) => p.stock > 0 && p.stock <= 5)
    .sort((a, b) => a.stock - b.stock)

  const todayDateStr = startOfToday.toISOString().slice(0, 10)
  let overdueCropTasks = 0
  let dueTodayCropTasks = 0
  const upcomingCropTasks = cropActivities.slice(0, 5).map((act) => {
    const dueStr = act.dueDate.toISOString().slice(0, 10)
    const isOverdue = dueStr < todayDateStr
    if (isOverdue) overdueCropTasks += 1
    else if (dueStr === todayDateStr) dueTodayCropTasks += 1
    return {
      id: act.id,
      cropName: act.crop.name,
      title: act.title,
      stage: act.stage,
      dueDate: act.dueDate.toISOString(),
      isOverdue,
    }
  })

  const unreadNotificationsCount = notifications.filter((n) => !n.isRead).length

  const timeSeries = Array.from(dailyMap.entries())
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, val]) => ({
      date,
      gross: Number(val.gross.toFixed(2)),
      settled: Number(val.settled.toFixed(2)),
      orderCount: val.orderCount,
    }))

  const categoryBreakdown = Array.from(categoryMap.entries())
    .map(([category, val]) => ({
      category,
      productCount: val.productCount,
      unitsSold: val.unitsSold,
      revenue: Number(val.revenue.toFixed(2)),
    }))
    .sort((a, b) => b.revenue - a.revenue)

  return {
    profile: {
      id: user.id,
      name: user.name,
      farmName: user.farmName || `${user.name}'s Farm`,
      role: user.role,
      locationConfirmed: hasConfirmedLocation(user),
      hasBio: Boolean(user.bio && user.bio.trim().length > 0),
      address: user.address,
    },
    kpis: {
      totalSales: Number(totalSales.toFixed(2)),
      settledEarnings: Number(settledEarnings.toFixed(2)),
      pendingSettlement: Number(pendingSettlement.toFixed(2)),
      cancelledValue: Number(cancelledValue.toFixed(2)),
      refundPendingAmount: Number(refundPendingAmount.toFixed(2)),
      refundedAmount: Number(refundedAmount.toFixed(2)),
      todayEarnings: Number(todayEarnings.toFixed(2)),
      weeklyEarnings: Number(weeklyEarnings.toFixed(2)),
      monthlyEarnings: Number(monthlyEarnings.toFixed(2)),
      platformFeeDeduction: 0,
      totalProducts: products.length,
      activeProducts,
      inactiveProducts,
      lowStockProducts: lowStockItems.length,
      pendingOrders,
      preparingOrders,
      outForDeliveryOrders,
      completedOrders,
      cancelledOrders,
      totalOrders: summarizedOrders.length,
      averageOrderValue:
        activeOrdersCount > 0 ? Number((totalSales / activeOrdersCount).toFixed(2)) : 0,
      unreadNotificationsCount,
      overdueCropTasks,
      dueTodayCropTasks,
      activeSurplusCount,
      totalReviewsCount,
      averageRating:
        totalReviewsCount > 0 ? Number((ratingSum / totalReviewsCount).toFixed(2)) : 0,
    },
    lowStockList: lowStockItems.slice(0, 8).map((p) => ({
      id: p.id,
      name: p.name,
      category: p.category,
      stock: p.stock,
      unit: p.unit,
      price: Number(p.price),
    })),
    recentOrders: summarizedOrders.slice(0, 6),
    recentSales: summarizedOrders.filter((o) => o.settlementStatus !== "CANCELLED").slice(0, 6),
    recentNotifications: notifications.slice(0, 6).map((n) => ({
      id: n.id,
      type: n.type,
      title: n.title,
      message: n.message,
      link: n.link,
      isRead: n.isRead,
      createdAt: n.createdAt.toISOString(),
    })),
    upcomingCropTasks,
    categoryBreakdown,
    productBreakdown,
    timeSeries,
  }
}
