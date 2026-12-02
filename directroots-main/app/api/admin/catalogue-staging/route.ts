// app/api/admin/catalogue-staging/route.ts
// DirectRoots 2.1 — Admin-Assisted Staging Product Catalogue Importer
// Protected: ADMIN role only. Rejects execution if database points to production.

import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "../../auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
import { REALISTIC_CATALOGUE } from "@/scripts/import-catalogue-staging"

export const runtime = "nodejs"

export async function POST() {
  // 1. Enforce Admin Session
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized." }, { status: 401 })
  }

  if (session.user.role !== "ADMIN") {
    return NextResponse.json({ error: "Access denied: Only administrators can import staging catalogue." }, { status: 403 })
  }

  // 2. Production Safety Guard
  if (process.env.NODE_ENV === "production") {
    return NextResponse.json({ error: "Catalogue import is disabled in production mode." }, { status: 403 })
  }

  const dbUrl = process.env.DATABASE_URL || ""
  if (dbUrl.includes("br-withered-bread-azwgadx8") || dbUrl.includes("production")) {
    return NextResponse.json({ error: "Refusing to import catalogue into production database branch." }, { status: 403 })
  }

  try {
    // 3. Find an eligible producer user in the database
    const producer = await prisma.user.findFirst({
      where: { role: { in: ["FARMER", "ARTISAN", "ADMIN"] } },
      select: { id: true, name: true, farmName: true },
    })

    if (!producer) {
      return NextResponse.json({ error: "No farmer or artisan account found to associate catalogue items with." }, { status: 400 })
    }

    let count = 0
    for (const p of REALISTIC_CATALOGUE) {
      const existing = await prisma.product.findFirst({
        where: { name: p.name, farmerId: producer.id },
      })

      if (existing) {
        await prisma.product.update({
          where: { id: existing.id },
          data: {
            price: p.price,
            stock: p.stock,
            unit: p.unit,
            description: p.description,
            imageUrl: p.imageUrl,
            category: p.category,
            isOrganic: p.isOrganic ?? false,
            isHandmade: p.isHandmade ?? false,
            craftType: p.craftType ?? null,
          },
        })
      } else {
        await prisma.product.create({
          data: {
            farmerId: producer.id,
            name: p.name,
            category: p.category,
            price: p.price,
            unit: p.unit,
            stock: p.stock,
            description: p.description,
            imageUrl: p.imageUrl,
            isOrganic: p.isOrganic ?? false,
            isHandmade: p.isHandmade ?? false,
            craftType: p.craftType ?? null,
          },
        })
      }
      count++
    }

    return NextResponse.json({
      success: true,
      message: `Successfully populated ${count} realistic Karnataka products in staging catalogue.`,
      producerId: producer.id,
      productCount: count,
    })
  } catch (err: unknown) {
    console.error("[POST /api/admin/catalogue-staging]", err)
    return NextResponse.json({ error: "Failed to import staging catalogue." }, { status: 500 })
  }
}
