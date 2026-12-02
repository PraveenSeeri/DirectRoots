// app/api/farmer/products/[id]/rate/route.ts
// DirectRoots 2.1 — Farmer Price Control: Fix / Change Product Rate API
// Strictly enforced server-side authorization and price validation.

import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { prisma } from "@/lib/prisma"
import { authOptions } from "../../../../auth/[...nextauth]/route"

export const runtime = "nodejs"

export async function PUT(
  req: Request,
  { params }: { params: Promise<{ id: string }> }
) {
  // 1. Verify authentication
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized. Please sign in as a farmer or artisan." }, { status: 401 })
  }

  const userId = parseInt(session.user.id)
  const userRole = session.user.role

  // Strict role-based protection: CUSTOMER role is blocked immediately
  if (userRole !== "FARMER" && userRole !== "ARTISAN" && userRole !== "ADMIN") {
    return NextResponse.json(
      { error: "Access denied: Pricing control is strictly restricted to registered producers." },
      { status: 403 }
    )
  }

  // 2. Parse product ID
  const { id: rawId } = await params
  const productId = parseInt(rawId)
  if (isNaN(productId) || productId <= 0) {
    return NextResponse.json({ error: "Invalid product ID." }, { status: 400 })
  }

  // 3. Fetch product to verify existence and ownership
  const existingProduct = await prisma.product.findUnique({
    where: { id: productId },
    select: {
      id: true,
      name: true,
      price: true,
      unit: true,
      farmerId: true,
      category: true,
      stock: true,
    },
  })

  if (!existingProduct) {
    return NextResponse.json({ error: "Product not found." }, { status: 404 })
  }

  // Enforce ownership: only the product owner or an administrator can fix/change the rate
  const isOwner = existingProduct.farmerId === userId
  const isAdmin = userRole === "ADMIN"

  if (!isOwner && !isAdmin) {
    return NextResponse.json(
      { error: "Access denied: You do not have permission to modify pricing for this product." },
      { status: 403 }
    )
  }

  // 4. Validate incoming price payload
  try {
    const body = await req.json().catch(() => ({}))
    const { price } = body

    if (price === undefined || price === null || price === "") {
      return NextResponse.json({ error: "Selling price is required." }, { status: 400 })
    }

    const numericPrice = typeof price === "number" ? price : parseFloat(String(price))

    if (isNaN(numericPrice) || !Number.isFinite(numericPrice)) {
      return NextResponse.json({ error: "Price must be a valid number." }, { status: 400 })
    }

    if (numericPrice <= 0) {
      return NextResponse.json({ error: "Product selling price must be strictly greater than zero." }, { status: 400 })
    }

    if (numericPrice > 100000) {
      return NextResponse.json({ error: "Price exceeds maximum sensible threshold (₹1,00,000)." }, { status: 400 })
    }

    // Round to 2 decimal places to prevent float precision drift
    const roundedPrice = Math.round(numericPrice * 100) / 100

    // 5. Update only the price and timestamp (prevent mass assignment)
    const updated = await prisma.product.update({
      where: { id: productId },
      data: {
        price: roundedPrice,
        updatedAt: new Date(),
      },
      select: {
        id: true,
        name: true,
        price: true,
        unit: true,
        category: true,
        stock: true,
        updatedAt: true,
      },
    })

    return NextResponse.json({
      success: true,
      message: `Product rate successfully fixed at ₹${updated.price} / ${updated.unit}.`,
      previousPrice: existingProduct.price,
      currentPrice: updated.price,
      product: updated,
    })
  } catch (err: unknown) {
    console.error("[PUT /api/farmer/products/[id]/rate]", err)
    return NextResponse.json({ error: "Failed to update product rate. Please try again." }, { status: 500 })
  }
}

export const PATCH = PUT
