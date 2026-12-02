import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import {
  customerBudgetSchema,
  getCustomerBudgetConfig,
  requireCustomerSession,
  saveCustomerBudgetConfig,
} from "@/lib/customer-data"

export const dynamic = "force-dynamic"

export async function GET() {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const now = new Date()
    const weekStart = new Date(now)
    const dayOfWeek = weekStart.getDay()
    const diffToMonday = dayOfWeek === 0 ? 6 : dayOfWeek - 1
    weekStart.setDate(weekStart.getDate() - diffToMonday)
    weekStart.setHours(0, 0, 0, 0)

    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)

    const [config, monthOrders, budgetProducts] = await Promise.all([
      getCustomerBudgetConfig(auth.userId),
      prisma.order.findMany({
        where: {
          userId: auth.userId,
          createdAt: { gte: monthStart < weekStart ? monthStart : weekStart },
        },
        include: {
          payments: { select: { status: true } },
          items: {
            include: {
              product: { select: { id: true, name: true, category: true } },
            },
          },
        },
        orderBy: { createdAt: "desc" },
      }),
      prisma.product.findMany({
        where: { stock: { gt: 0 }, price: { lte: 300 } },
        select: { id: true, name: true, category: true, price: true, unit: true, stock: true, imageUrl: true, isOrganic: true },
        orderBy: { price: "asc" },
        take: 12,
      }),
    ])

    const isEligibleSpendOrder = (order: (typeof monthOrders)[number]) => {
      if (order.status === "CANCELLED") return false
      const hasRefund = order.payments.some((p) => p.status === "REFUNDED" || p.status === "REFUND_PROCESSING")
      return !hasRefund
    }

    const activeMonthOrders = monthOrders.filter(
      (o) => o.createdAt >= monthStart && isEligibleSpendOrder(o)
    )
    const activeWeekOrders = monthOrders.filter(
      (o) => o.createdAt >= weekStart && isEligibleSpendOrder(o)
    )

    const monthlySpent = Math.round(activeMonthOrders.reduce((s, o) => s + o.total, 0) * 100) / 100
    const weeklySpent = Math.round(activeWeekOrders.reduce((s, o) => s + o.total, 0) * 100) / 100

    const categoryTotals = new Map<string, number>()
    for (const o of activeMonthOrders) {
      for (const item of o.items) {
        const cat = item.product?.category || "Other"
        categoryTotals.set(cat, (categoryTotals.get(cat) ?? 0) + item.price * item.quantity)
      }
    }

    const categoryBreakdown = Array.from(categoryTotals.entries())
      .map(([category, amount]) => ({
        category,
        amount: Math.round(amount * 100) / 100,
      }))
      .sort((a, b) => b.amount - a.amount)

    const monthlyRemaining = Math.round((config.monthlyLimit - monthlySpent) * 100) / 100
    const weeklyRemaining = Math.round((config.weeklyLimit - weeklySpent) * 100) / 100

    const affordableSuggestions = budgetProducts.filter(
      (p) => p.price <= Math.max(0, monthlyRemaining > 0 ? monthlyRemaining : 150)
    )

    return NextResponse.json({
      budget: config,
      methodology:
        "Actual spending totals include placed orders except CANCELLED orders and orders with REFUNDED or REFUND_PROCESSING payments.",
      weekly: {
        periodStart: weekStart.toISOString(),
        limit: config.weeklyLimit,
        spent: weeklySpent,
        remaining: weeklyRemaining,
        percentUsed: config.weeklyLimit > 0 ? Math.min(999, Math.round((weeklySpent / config.weeklyLimit) * 100)) : 0,
      },
      monthly: {
        periodStart: monthStart.toISOString(),
        limit: config.monthlyLimit,
        spent: monthlySpent,
        remaining: monthlyRemaining,
        percentUsed: config.monthlyLimit > 0 ? Math.min(999, Math.round((monthlySpent / config.monthlyLimit) * 100)) : 0,
      },
      categoryBreakdown,
      recentEligibleOrders: activeMonthOrders.slice(0, 8).map((o) => ({
        id: o.id,
        total: o.total,
        status: o.status,
        createdAt: o.createdAt,
        itemCount: o.items.length,
      })),
      affordableSuggestions,
    })
  } catch (error) {
    console.error("[GET /api/customer/budget]", error)
    return NextResponse.json({ error: "Failed to load budget analytics." }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const body = await req.json()
    const parsed = customerBudgetSchema.safeParse({
      weeklyLimit: Number(body.weeklyLimit),
      monthlyLimit: Number(body.monthlyLimit),
      alertThresholdPct: body.alertThresholdPct !== undefined ? Number(body.alertThresholdPct) : 80,
    })
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid budget limits." },
        { status: 400 }
      )
    }

    if (parsed.data.monthlyLimit < parsed.data.weeklyLimit) {
      return NextResponse.json(
        { error: "Monthly grocery budget should be at least equal to your weekly budget." },
        { status: 400 }
      )
    }

    const updated = await saveCustomerBudgetConfig(auth.userId, parsed.data)
    return NextResponse.json({ success: true, budget: updated })
  } catch (error) {
    console.error("[PUT /api/customer/budget]", error)
    return NextResponse.json({ error: "Failed to save budget settings." }, { status: 500 })
  }
}
