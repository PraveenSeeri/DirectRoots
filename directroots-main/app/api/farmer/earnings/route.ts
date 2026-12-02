// directroots-main/app/api/farmer/earnings/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export async function GET(req: Request) {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    if (
      session.user.role !== "FARMER" &&
      session.user.role !== "ARTISAN" &&
      session.user.role !== "ADMIN"
    ) {
      return NextResponse.json({ error: "Access denied: Farmer or Artisan role required." }, { status: 403 })
    }

    const farmerId = parseInt(session.user.id)
    if (isNaN(farmerId) || farmerId <= 0) {
      return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
    }

    const { searchParams } = new URL(req.url)
    const statusFilter = searchParams.get("status") || "ALL"
    const dateFrom = searchParams.get("dateFrom")
    const dateTo = searchParams.get("dateTo")

    // Build date filter
    const createdAtFilter: Record<string, Date> = {}
    if (dateFrom) {
      const d = new Date(dateFrom)
      if (!isNaN(d.getTime())) createdAtFilter.gte = d
    }
    if (dateTo) {
      const d = new Date(dateTo)
      if (!isNaN(d.getTime())) {
        d.setHours(23, 59, 59, 999)
        createdAtFilter.lte = d
      }
    }

    // Query orders containing products owned by this farmer
    const orders = await prisma.order.findMany({
      where: {
        items: {
          some: {
            product: { farmerId },
          },
        },
        ...(Object.keys(createdAtFilter).length > 0 ? { createdAt: createdAtFilter } : {}),
      },
      include: {
        items: {
          where: { product: { farmerId } },
          include: {
            product: {
              select: {
                id: true,
                name: true,
                price: true,
                category: true,
                unit: true,
                imageUrl: true,
              },
            },
          },
        },
        payments: {
          select: {
            id: true,
            provider: true,
            status: true,
            amountPaise: true,
            createdAt: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            email: true,
          },
        },
        pickupPoint: {
          select: {
            id: true,
            name: true,
          },
        },
      },
      orderBy: { createdAt: "desc" },
    })

    const now = new Date()
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate())
    const startOfThisWeek = new Date(now)
    startOfThisWeek.setDate(now.getDate() - now.getDay())
    startOfThisWeek.setHours(0, 0, 0, 0)
    const startOfThisMonth = new Date(now.getFullYear(), now.getMonth(), 1)

    let totalGrossRevenue = 0
    let totalSettledRevenue = 0
    let totalPendingRevenue = 0
    let totalCancelledRevenue = 0

    let dailyEarnings = 0
    let weeklyEarnings = 0
    let monthlyEarnings = 0

    // Grouping for time-series charts (last 30 days default)
    const timeSeriesMap = new Map<string, { date: string; gross: number; settled: number; orderCount: number }>()

    const transactions = []

    for (const order of orders) {
      // Calculate farmer portion for this order
      const orderGross = order.items.reduce((sum, it) => sum + it.price * it.quantity, 0)
      const roundedGross = Math.round(orderGross * 100) / 100

      // Transparent fee structure: DirectRoots direct-to-farm model has 0% platform fee
      const platformFee = 0.0
      const netPayable = roundedGross - platformFee

      // Determine settlement status
      const isCancelled = order.status === "CANCELLED"
      const hasCapturedPayment = order.payments.some((p) => p.status === "CAPTURED")
      const isCodDelivered =
        order.payments.some((p) => p.provider === "COD") && order.status === "DELIVERED"

      let settlementStatus: "SETTLED" | "PENDING_SETTLEMENT" | "CANCELLED" = "PENDING_SETTLEMENT"
      if (isCancelled) {
        settlementStatus = "CANCELLED"
      } else if (hasCapturedPayment || isCodDelivered) {
        settlementStatus = "SETTLED"
      }

      // Filter by status if requested
      if (statusFilter !== "ALL" && settlementStatus !== statusFilter) {
        continue
      }

      // Aggregate revenue
      if (!isCancelled) {
        totalGrossRevenue += roundedGross
        if (settlementStatus === "SETTLED") {
          totalSettledRevenue += roundedGross
        } else {
          totalPendingRevenue += roundedGross
        }

        const orderDate = new Date(order.createdAt)
        if (orderDate >= startOfToday) dailyEarnings += roundedGross
        if (orderDate >= startOfThisWeek) weeklyEarnings += roundedGross
        if (orderDate >= startOfThisMonth) monthlyEarnings += roundedGross

        // Add to time series
        const dateKey = orderDate.toISOString().slice(0, 10)
        const currentSeries = timeSeriesMap.get(dateKey) || {
          date: dateKey,
          gross: 0,
          settled: 0,
          orderCount: 0,
        }
        currentSeries.gross += roundedGross
        if (settlementStatus === "SETTLED") currentSeries.settled += roundedGross
        currentSeries.orderCount += 1
        timeSeriesMap.set(dateKey, currentSeries)
      } else {
        totalCancelledRevenue += roundedGross
      }

      transactions.push({
        orderId: order.id,
        createdAt: order.createdAt,
        customerName: order.user?.name || "Customer",
        customerEmail: order.user?.email || "",
        orderStatus: order.status,
        settlementStatus,
        deliveryType: order.deliveryType,
        pickupPointName: order.pickupPoint?.name || null,
        itemsCount: order.items.reduce((acc, it) => acc + it.quantity, 0),
        items: order.items.map((it) => ({
          productId: it.productId,
          productName: it.product.name,
          category: it.product.category,
          unit: it.product.unit,
          unitPrice: it.price,
          quantity: it.quantity,
          lineTotal: Math.round(it.price * it.quantity * 100) / 100,
        })),
        grossProductValue: roundedGross,
        platformFeeDeduction: platformFee,
        netEarnings: netPayable,
        paymentProvider: order.payments[0]?.provider || "COD",
        paymentStatus: order.payments[0]?.status || "PENDING",
      })
    }

    // Sort time series chronologically
    const timeSeries = Array.from(timeSeriesMap.values()).sort((a, b) => a.date.localeCompare(b.date))

    return NextResponse.json({
      summary: {
        totalGrossRevenue: Math.round(totalGrossRevenue * 100) / 100,
        totalSettledRevenue: Math.round(totalSettledRevenue * 100) / 100,
        totalPendingRevenue: Math.round(totalPendingRevenue * 100) / 100,
        totalCancelledRevenue: Math.round(totalCancelledRevenue * 100) / 100,
        dailyEarnings: Math.round(dailyEarnings * 100) / 100,
        weeklyEarnings: Math.round(weeklyEarnings * 100) / 100,
        monthlyEarnings: Math.round(monthlyEarnings * 100) / 100,
        totalOrdersCount: transactions.length,
        platformFeeRate: "0.0% (Direct-to-Farm Model)",
        transparentMargin: 100.0,
      },
      timeSeries,
      transactions,
    })
  } catch (error) {
    console.error("[GET /api/farmer/earnings]", error)
    return NextResponse.json({ error: "Failed to fetch earnings transparency records." }, { status: 500 })
  }
}
