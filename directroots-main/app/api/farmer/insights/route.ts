// directroots-main/app/api/farmer/insights/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export async function GET() {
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
      return NextResponse.json({ error: "Access denied: Farmer role required." }, { status: 403 })
    }

    const farmerId = parseInt(session.user.id)
    if (isNaN(farmerId) || farmerId <= 0) {
      return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
    }

    // 1. Fetch farmer's complete product catalog
    const products = await prisma.product.findMany({
      where: { farmerId },
      select: {
        id: true,
        name: true,
        category: true,
        price: true,
        stock: true,
        unit: true,
        isOrganic: true,
        createdAt: true,
      },
    })

    // 2. Fetch all non-cancelled order items for this farmer's products
    const orderItems = await prisma.orderItem.findMany({
      where: {
        product: { farmerId },
        order: { status: { not: "CANCELLED" } },
      },
      include: {
        order: {
          select: {
            id: true,
            createdAt: true,
            status: true,
          },
        },
        product: {
          select: {
            id: true,
            name: true,
            category: true,
            price: true,
            unit: true,
          },
        },
      },
      orderBy: { order: { createdAt: "desc" } },
    })

    // 3. Compute empirical baseline statistics
    let totalRevenue = 0
    let totalUnitsSold = 0
    const uniqueOrdersSet = new Set<number>()

    // Period comparison setup (current 14 days vs previous 14 days)
    const now = new Date()
    const fourteenDaysAgo = new Date(now.getTime() - 14 * 24 * 60 * 60 * 1000)
    const twentyEightDaysAgo = new Date(now.getTime() - 28 * 24 * 60 * 60 * 1000)

    let currentPeriodRevenue = 0
    let previousPeriodRevenue = 0

    // Day of week sales tracker
    const dayOfWeekCounts = [0, 0, 0, 0, 0, 0, 0] // Sun=0 .. Sat=6
    const dayNames = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]

    // Product performance map
    const productStatsMap = new Map<
      number,
      {
        id: number
        name: string
        category: string
        price: number
        stock: number
        unit: string
        unitsSold: number
        revenue: number
        orderCount: number
        lastSoldDate: Date | null
      }
    >()

    // Initialize with all listed products
    for (const p of products) {
      productStatsMap.set(p.id, {
        id: p.id,
        name: p.name,
        category: p.category,
        price: p.price,
        stock: p.stock,
        unit: p.unit,
        unitsSold: 0,
        revenue: 0,
        orderCount: 0,
        lastSoldDate: null,
      })
    }

    // Process actual historical sales
    for (const item of orderItems) {
      const lineTotal = item.price * item.quantity
      totalRevenue += lineTotal
      totalUnitsSold += item.quantity
      uniqueOrdersSet.add(item.order.id)

      const orderDate = new Date(item.order.createdAt)
      const dayIdx = orderDate.getDay()
      dayOfWeekCounts[dayIdx] += item.quantity

      if (orderDate >= fourteenDaysAgo) {
        currentPeriodRevenue += lineTotal
      } else if (orderDate >= twentyEightDaysAgo) {
        previousPeriodRevenue += lineTotal
      }

      const pStat = productStatsMap.get(item.productId)
      if (pStat) {
        pStat.unitsSold += item.quantity
        pStat.revenue += lineTotal
        pStat.orderCount += 1
        if (!pStat.lastSoldDate || orderDate > pStat.lastSoldDate) {
          pStat.lastSoldDate = orderDate
        }
      }
    }

    // Revenue growth calculation
    let revenueGrowthPercent = 0
    if (previousPeriodRevenue > 0) {
      revenueGrowthPercent = Math.round(
        ((currentPeriodRevenue - previousPeriodRevenue) / previousPeriodRevenue) * 100
      )
    } else if (currentPeriodRevenue > 0) {
      revenueGrowthPercent = 100
    }

    // Peak ordering day
    let peakDayIdx = 0
    let peakDayVolume = 0
    dayOfWeekCounts.forEach((vol, idx) => {
      if (vol > peakDayVolume) {
        peakDayVolume = vol
        peakDayIdx = idx
      }
    })
    const peakOrderingDay = dayNames[peakDayIdx]

    // Sort products by revenue and volume
    const allProductStats = Array.from(productStatsMap.values())
    const bestSellingProducts = [...allProductStats]
      .filter((p) => p.unitsSold > 0)
      .sort((a, b) => b.revenue - a.revenue)
      .slice(0, 5)

    const lowPerformingProducts = [...allProductStats]
      .filter((p) => p.stock > 0 && (p.unitsSold === 0 || p.unitsSold <= 2))
      .sort((a, b) => a.unitsSold - b.unitsSold)
      .slice(0, 5)

    const lowStockAlerts = allProductStats.filter(
      (p) => p.stock <= 5 && (p.unitsSold > 0 || p.stock === 0)
    )

    // 4. Generate Verified Rule-Based Analytical Recommendations
    const ruleBasedInsights = []

    if (bestSellingProducts.length > 0) {
      const top = bestSellingProducts[0]
      const revenueShare = totalRevenue > 0 ? Math.round((top.revenue / totalRevenue) * 100) : 0
      ruleBasedInsights.push({
        id: "rec-1",
        category: "INVENTORY_OPTIMIZATION",
        type: "SUCCESS",
        title: `Protect High-Demand Stock: ${top.name}`,
        message: `"${top.name}" generates ${revenueShare}% of your total sales (₹${top.revenue.toFixed(2)} across ${top.orderCount} orders). Current stock is ${top.stock} ${top.unit}. Ensure sufficient inventory to avoid stockouts.`,
        actionLabel: "Update Stock",
        actionLink: `/farmer`,
      })
    }

    if (lowPerformingProducts.length > 0) {
      const slow = lowPerformingProducts[0]
      ruleBasedInsights.push({
        id: "rec-2",
        category: "PRICING_ADVISORY",
        type: "WARNING",
        title: `Boost Slow-Moving Product: ${slow.name}`,
        message: `"${slow.name}" has only ${slow.unitsSold} sales recorded. Consider reviewing the price (currently ₹${slow.price.toFixed(2)}/${slow.unit}) or highlighting its organic certifications to attract buyers.`,
        actionLabel: "Edit Product",
        actionLink: `/farmer`,
      })
    }

    if (peakDayVolume > 0) {
      ruleBasedInsights.push({
        id: "rec-3",
        category: "FULFILLMENT_STRATEGY",
        type: "INFO",
        title: `Prepare for Peak Ordering on ${peakOrderingDay}`,
        message: `Your buyers order most actively on ${peakOrderingDay}s (${peakDayVolume} units ordered historically). Schedule harvests 24 hours prior to maximize freshness.`,
        actionLabel: "View Delivery Map",
        actionLink: `/farmer/delivery-map`,
      })
    }

    if (lowStockAlerts.length > 0) {
      ruleBasedInsights.push({
        id: "rec-4",
        category: "REORDER_WARNING",
        type: "ALERT",
        title: `Low Stock Warning for ${lowStockAlerts.length} Products`,
        message: `Products including ${lowStockAlerts.map((p) => p.name).join(", ")} have 5 or fewer units remaining in your active catalog.`,
        actionLabel: "Manage Inventory",
        actionLink: `/farmer`,
      })
    }

    // 5. Optional Google Gemini 1.5 Flash AI Synthesis
    let aiExplanation: string | null = null
    let aiProvider = "DirectRoots Verified Analytics Engine"

    const geminiKey = process.env.GEMINI_API_KEY
    if (geminiKey && geminiKey.length > 10 && !geminiKey.includes("your-api-key")) {
      try {
        const prompt = `You are an expert agricultural business consultant for Indian smallholder farmers.
Given these STRICTLY VERIFIED database metrics:
- Total Sales: ₹${totalRevenue.toFixed(2)}
- 14-Day Growth: ${revenueGrowthPercent}%
- Total Fulfilled Orders: ${uniqueOrdersSet.size}
- Best Selling Product: ${bestSellingProducts[0]?.name || "N/A"} (₹${bestSellingProducts[0]?.revenue || 0})
- Slow Moving Product: ${lowPerformingProducts[0]?.name || "N/A"} (${lowPerformingProducts[0]?.unitsSold || 0} units sold)
- Peak Demand Day: ${peakOrderingDay}

Provide 3 concise, highly actionable agricultural business recommendations for this farmer.
Rules:
1. Speak in warm, respectful, practical language suitable for farmers.
2. Reference the exact numbers given above. NEVER invent or hallucinate new figures.
3. Keep the total response under 120 words.`

        const response = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-flash:generateContent?key=${geminiKey}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
              generationConfig: { maxOutputTokens: 250, temperature: 0.2 },
            }),
            signal: AbortSignal.timeout(6000),
          }
        )

        if (response.ok) {
          const geminiData = await response.json()
          const text = geminiData?.candidates?.[0]?.content?.parts?.[0]?.text
          if (text) {
            aiExplanation = text.trim()
            aiProvider = "Google Gemini 1.5 Flash (Verified Data)"
          }
        }
      } catch (geminiErr) {
        console.warn("[Gemini Insights] Offline or timed out, seamlessly using rule-based engine:", geminiErr)
      }
    }

    return NextResponse.json({
      metrics: {
        totalRevenue: Math.round(totalRevenue * 100) / 100,
        totalUnitsSold,
        totalOrdersCount: uniqueOrdersSet.size,
        averageOrderValue:
          uniqueOrdersSet.size > 0
            ? Math.round((totalRevenue / uniqueOrdersSet.size) * 100) / 100
            : 0,
        currentPeriodRevenue: Math.round(currentPeriodRevenue * 100) / 100,
        previousPeriodRevenue: Math.round(previousPeriodRevenue * 100) / 100,
        revenueGrowthPercent,
        peakOrderingDay,
        activeCatalogCount: products.length,
      },
      bestSellingProducts,
      lowPerformingProducts,
      lowStockAlerts,
      recommendations: ruleBasedInsights,
      aiSummary: {
        provider: aiProvider,
        explanation:
          aiExplanation ||
          `Based on your verified historical sales of ₹${totalRevenue.toFixed(2)}, your platform demand shows a ${revenueGrowthPercent >= 0 ? "+" : ""}${revenueGrowthPercent}% trend with peak orders occurring on ${peakOrderingDay}s. Reinvest in high-velocity crops like ${bestSellingProducts[0]?.name || "millets"} to maximize your direct-trade income.`,
      },
    })
  } catch (error) {
    console.error("[GET /api/farmer/insights]", error)
    return NextResponse.json({ error: "Failed to compute business insights." }, { status: 500 })
  }
}
