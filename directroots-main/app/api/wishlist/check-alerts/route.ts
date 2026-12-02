// directroots-main/app/api/wishlist/check-alerts/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

export async function POST() {
  try {
    const session = await getServerSession(authOptions)
    if (!session?.user?.id) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
    }

    const userId = parseInt(session.user.id)
    if (isNaN(userId)) {
      return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
    }

    const wishlistItems = await prisma.wishlistItem.findMany({
      where: { userId },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            price: true,
            stock: true,
          },
        },
      },
    })

    const generatedAlerts = []
    const now = new Date()

    for (const item of wishlistItems) {
      const currentPrice = item.product.price
      const lastPrice = item.lastObservedPrice > 0 ? item.lastObservedPrice : currentPrice

      // 1. Price Drop Alert
      if (item.notifyOnPriceDrop && currentPrice < lastPrice - 0.01) {
        const dropAmount = Math.round((lastPrice - currentPrice) * 100) / 100
        const dropPercent = Math.round((dropAmount / lastPrice) * 100)

        const title = `Price Drop Alert: ${item.product.name}`
        const message = `Great news! "${item.product.name}" has dropped from ₹${lastPrice.toFixed(2)} to ₹${currentPrice.toFixed(2)} (${dropPercent}% savings).`

        // Check if we already alerted recently (avoid duplicate notifications within 12 hours)
        const recentAlert = await prisma.inAppNotification.findFirst({
          where: {
            userId,
            type: "PRICE_DROP",
            title,
            createdAt: { gte: new Date(now.getTime() - 12 * 60 * 60 * 1000) },
          },
        })

        if (!recentAlert) {
          const notif = await prisma.inAppNotification.create({
            data: {
              userId,
              title,
              message,
              type: "PRICE_DROP",
              link: `/marketplace/${item.productId}`,
            },
          })
          generatedAlerts.push(notif)
        }

        // Update lastObservedPrice to current price
        await prisma.wishlistItem.update({
          where: { id: item.id },
          data: { lastObservedPrice: currentPrice, lastNotifiedAt: now },
        })
      }

      // 2. Target Price Met Alert
      if (
        item.targetPrice !== null &&
        item.targetPrice > 0 &&
        currentPrice <= item.targetPrice
      ) {
        const title = `Target Price Reached: ${item.product.name}`
        const message = `"${item.product.name}" is now available at ₹${currentPrice.toFixed(2)}, which meets your target price of ₹${item.targetPrice.toFixed(2)}!`

        const recentTargetAlert = await prisma.inAppNotification.findFirst({
          where: {
            userId,
            type: "PRICE_DROP",
            title,
            createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
          },
        })

        if (!recentTargetAlert) {
          const notif = await prisma.inAppNotification.create({
            data: {
              userId,
              title,
              message,
              type: "PRICE_DROP",
              link: `/marketplace/${item.productId}`,
            },
          })
          generatedAlerts.push(notif)
        }
      }

      // 3. Back in Stock Alert
      if (item.notifyOnBackInStock && item.product.stock > 0) {
        // Only alert if product was previously flagged or not notified
        if (!item.lastNotifiedAt) {
          const title = `Back in Stock: ${item.product.name}`
          const message = `"${item.product.name}" is back in stock with ${item.product.stock} units available at ₹${currentPrice.toFixed(2)}.`

          const recentStockAlert = await prisma.inAppNotification.findFirst({
            where: {
              userId,
              type: "BACK_IN_STOCK",
              title,
              createdAt: { gte: new Date(now.getTime() - 24 * 60 * 60 * 1000) },
            },
          })

          if (!recentStockAlert) {
            const notif = await prisma.inAppNotification.create({
              data: {
                userId,
                title,
                message,
                type: "BACK_IN_STOCK",
                link: `/marketplace/${item.productId}`,
              },
            })
            generatedAlerts.push(notif)
          }
        }
      }
    }

    return NextResponse.json({
      checkedCount: wishlistItems.length,
      alertsGenerated: generatedAlerts.length,
      alerts: generatedAlerts,
    })
  } catch (error) {
    console.error("[POST /api/wishlist/check-alerts]", error)
    return NextResponse.json({ error: "Failed to evaluate price watch alerts." }, { status: 500 })
  }
}
