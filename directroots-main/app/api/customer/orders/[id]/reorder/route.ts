import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"
import { requireCustomerSession } from "@/lib/customer-data"

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  const { id } = await context.params
  const orderId = Number.parseInt(id, 10)
  if (!Number.isInteger(orderId) || orderId <= 0) {
    return NextResponse.json({ error: "Invalid order ID." }, { status: 400 })
  }

  try {
    const order = await prisma.order.findFirst({
      where: { id: orderId, userId: auth.userId },
      include: {
        items: {
          include: {
            product: {
              select: { id: true, name: true, stock: true, price: true, unit: true },
            },
          },
        },
      },
    })

    if (!order) {
      return NextResponse.json({ error: "Order not found." }, { status: 404 })
    }

    const added: Array<{ productId: number; name: string; quantityAdded: number; livePrice: number; unit: string }> = []
    const skipped: Array<{ productId: number; name: string; reason: string }> = []

    await prisma.$transaction(async (tx) => {
      for (const item of order.items) {
        const liveProduct = await tx.product.findUnique({
          where: { id: item.productId },
          select: { id: true, name: true, stock: true, price: true, unit: true, farmerId: true },
        })

        if (!liveProduct || liveProduct.stock <= 0) {
          skipped.push({
            productId: item.productId,
            name: item.product?.name || `Product #${item.productId}`,
            reason: "Currently out of stock or unavailable.",
          })
          continue
        }

        if (liveProduct.farmerId === auth.userId) {
          skipped.push({
            productId: item.productId,
            name: liveProduct.name,
            reason: "Cannot add your own product.",
          })
          continue
        }

        const existingCartItem = await tx.cartItem.findUnique({
          where: {
            userId_productId: {
              userId: auth.userId,
              productId: liveProduct.id,
            },
          },
        })

        const currentQty = existingCartItem?.quantity ?? 0
        const maxPossible = Math.min(100, liveProduct.stock)
        const targetQty = Math.min(maxPossible, currentQty + item.quantity)
        const addedQty = targetQty - currentQty

        if (addedQty <= 0) {
          skipped.push({
            productId: liveProduct.id,
            name: liveProduct.name,
            reason: `Cart already holds maximum available stock (${liveProduct.stock}).`,
          })
          continue
        }

        await tx.cartItem.upsert({
          where: {
            userId_productId: {
              userId: auth.userId,
              productId: liveProduct.id,
            },
          },
          update: { quantity: targetQty },
          create: {
            userId: auth.userId,
            productId: liveProduct.id,
            quantity: targetQty,
          },
        })

        added.push({
          productId: liveProduct.id,
          name: liveProduct.name,
          quantityAdded: addedQty,
          livePrice: liveProduct.price,
          unit: liveProduct.unit,
        })
      }
    })

    if (added.length === 0) {
      return NextResponse.json(
        {
          error: "None of the items from this order could be reordered because they are currently out of stock.",
          added,
          skipped,
        },
        { status: 400 }
      )
    }

    return NextResponse.json({
      success: true,
      message: `Added ${added.length} item(s) to cart at live marketplace prices.`,
      added,
      skipped,
    })
  } catch (error) {
    console.error("[POST /api/customer/orders/[id]/reorder]", error)
    return NextResponse.json({ error: "Failed to reorder items." }, { status: 500 })
  }
}
