// directroots-main/app/api/wishlist/route.ts
import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

export const dynamic = "force-dynamic"

// ==============================================================================
// GET /api/wishlist
// Protected. Returns all saved wishlist items for the authenticated user with live
// product stock, pricing, price change tracking, and target price monitoring.
// ==============================================================================
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please sign in to view your wishlist." }, { status: 401 })
  }

  const userId = parseInt(session.user.id)
  if (isNaN(userId)) {
    return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
  }

  try {
    const items = await prisma.wishlistItem.findMany({
      where: { userId },
      orderBy: { createdAt: "desc" },
      include: {
        product: {
          select: {
            id: true,
            name: true,
            price: true,
            unit: true,
            imageUrl: true,
            category: true,
            stock: true,
            description: true,
            isOrganic: true,
            isHandmade: true,
            farmer: {
              select: {
                id: true,
                name: true,
                farmName: true,
                profileImage: true,
                address: true,
              },
            },
          },
        },
      },
    })

    // Compute dynamic price watch metrics based on real database records
    const enhancedItems = items.map((item) => {
      const currentPrice = item.product.price
      const lastPrice = item.lastObservedPrice > 0 ? item.lastObservedPrice : currentPrice
      const priceDiff = currentPrice - lastPrice
      const hasPriceDropped = priceDiff < -0.01
      const priceDropPercent =
        hasPriceDropped && lastPrice > 0
          ? Math.round(((lastPrice - currentPrice) / lastPrice) * 100)
          : 0
      const isBelowTarget =
        item.targetPrice !== null && item.targetPrice > 0 && currentPrice <= item.targetPrice
      const isAvailable = item.product.stock > 0

      return {
        id: item.id,
        userId: item.userId,
        productId: item.productId,
        createdAt: item.createdAt,
        lastObservedPrice: lastPrice,
        targetPrice: item.targetPrice,
        notifyOnPriceDrop: item.notifyOnPriceDrop,
        notifyOnBackInStock: item.notifyOnBackInStock,
        lastNotifiedAt: item.lastNotifiedAt,
        product: item.product,
        currentPrice,
        priceChange: Math.round(priceDiff * 100) / 100,
        hasPriceDropped,
        priceDropPercent,
        isBelowTarget,
        isAvailable,
      }
    })

    return NextResponse.json(enhancedItems)
  } catch (error) {
    console.error("[GET /api/wishlist]", error)
    return NextResponse.json({ error: "Failed to fetch wishlist items." }, { status: 500 })
  }
}

// ==============================================================================
// POST /api/wishlist
// Protected. Adds/removes products and records initial observed price for watch.
// ==============================================================================
export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please sign in to manage your wishlist." }, { status: 401 })
  }

  const userId = parseInt(session.user.id)
  if (isNaN(userId)) {
    return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const { productId, action, targetPrice } = body

    const pId = parseInt(productId)
    if (isNaN(pId) || pId <= 0) {
      return NextResponse.json({ error: "A valid positive productId is required." }, { status: 400 })
    }

    const product = await prisma.product.findUnique({
      where: { id: pId },
      select: { id: true, name: true, price: true },
    })

    if (!product) {
      return NextResponse.json({ error: "Product not found." }, { status: 404 })
    }

    if (action !== "ADD" && action !== "REMOVE") {
      return NextResponse.json(
        { error: 'Invalid action. Explicit action "ADD" or "REMOVE" is required.' },
        { status: 400 }
      )
    }

    if (action === "ADD") {
      const parsedTarget =
        targetPrice !== undefined && targetPrice !== null && !isNaN(parseFloat(targetPrice))
          ? parseFloat(targetPrice)
          : null

      await prisma.wishlistItem.upsert({
        where: {
          userId_productId: { userId, productId: pId },
        },
        create: {
          userId,
          productId: pId,
          lastObservedPrice: product.price,
          targetPrice: parsedTarget,
          notifyOnPriceDrop: true,
          notifyOnBackInStock: true,
        },
        update: {
          lastObservedPrice: product.price,
          ...(parsedTarget !== null ? { targetPrice: parsedTarget } : {}),
        },
      })

      return NextResponse.json({
        inWishlist: true,
        message: `"${product.name}" added to your wishlist. Price watch active at ₹${product.price}.`,
      })
    }

    // REMOVE
    await prisma.wishlistItem.deleteMany({
      where: {
        userId,
        productId: pId,
      },
    })

    return NextResponse.json({
      inWishlist: false,
      message: `"${product.name}" removed from your wishlist.`,
    })
  } catch (error) {
    console.error("[POST /api/wishlist]", error)
    return NextResponse.json({ error: "Failed to update wishlist." }, { status: 500 })
  }
}

// ==============================================================================
// PATCH /api/wishlist
// Protected. Updates customer price watch settings (target price, notification toggles).
// ==============================================================================
export async function PATCH(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please sign in to manage price watch." }, { status: 401 })
  }

  const userId = parseInt(session.user.id)
  if (isNaN(userId)) {
    return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
  }

  try {
    const body = await req.json().catch(() => ({}))
    const { productId, targetPrice, notifyOnPriceDrop, notifyOnBackInStock } = body

    const pId = parseInt(productId)
    if (isNaN(pId) || pId <= 0) {
      return NextResponse.json({ error: "A valid positive productId is required." }, { status: 400 })
    }

    const existing = await prisma.wishlistItem.findUnique({
      where: { userId_productId: { userId, productId: pId } },
    })

    if (!existing) {
      return NextResponse.json({ error: "Item not found in your wishlist." }, { status: 404 })
    }

    const dataToUpdate: {
      targetPrice?: number | null
      notifyOnPriceDrop?: boolean
      notifyOnBackInStock?: boolean
    } = {}

    if (targetPrice !== undefined) {
      dataToUpdate.targetPrice =
        targetPrice === null || targetPrice === "" || isNaN(parseFloat(targetPrice))
          ? null
          : Math.max(0, parseFloat(targetPrice))
    }

    if (notifyOnPriceDrop !== undefined) {
      dataToUpdate.notifyOnPriceDrop = Boolean(notifyOnPriceDrop)
    }

    if (notifyOnBackInStock !== undefined) {
      dataToUpdate.notifyOnBackInStock = Boolean(notifyOnBackInStock)
    }

    const updated = await prisma.wishlistItem.update({
      where: { id: existing.id },
      data: dataToUpdate,
    })

    return NextResponse.json({
      success: true,
      message: "Price watch settings updated successfully.",
      item: updated,
    })
  } catch (error) {
    console.error("[PATCH /api/wishlist]", error)
    return NextResponse.json({ error: "Failed to update price watch settings." }, { status: 500 })
  }
}

// ==============================================================================
// DELETE /api/wishlist
// Protected. Removes item from wishlist.
// ==============================================================================
export async function DELETE(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Please sign in to manage your wishlist." }, { status: 401 })
  }

  const userId = parseInt(session.user.id)
  if (isNaN(userId)) {
    return NextResponse.json({ error: "Invalid user session." }, { status: 401 })
  }

  try {
    const url = new URL(req.url)
    let productId = parseInt(url.searchParams.get("productId") || "")

    if (isNaN(productId) || productId <= 0) {
      const body = await req.json().catch(() => ({}))
      productId = parseInt(body.productId)
    }

    if (isNaN(productId) || productId <= 0) {
      return NextResponse.json({ error: "A valid positive productId is required." }, { status: 400 })
    }

    await prisma.wishlistItem.deleteMany({
      where: {
        userId,
        productId,
      },
    })

    return NextResponse.json({
      success: true,
      inWishlist: false,
      message: "Item removed from wishlist.",
    })
  } catch (error) {
    console.error("[DELETE /api/wishlist]", error)
    return NextResponse.json({ error: "Failed to remove item from wishlist." }, { status: 500 })
  }
}
