// app/api/farmer/price-guidance/route.ts
// DirectRoots 2.1 — Farmer Price Intelligence Guidance Endpoint

import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "../../auth/[...nextauth]/route"
import { getPriceGuidance } from "@/lib/price-intelligence"

export const runtime = "nodejs"

export async function GET(req: Request) {
  // 1. Protected endpoint: requires authenticated producer (FARMER / ARTISAN / ADMIN)
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized. Please sign in as a farmer or artisan." }, { status: 401 })
  }

  const role = session.user.role
  if (role !== "FARMER" && role !== "ARTISAN" && role !== "ADMIN") {
    return NextResponse.json({ error: "Access denied. Farmer price guidance is restricted to registered producers." }, { status: 403 })
  }

  const { searchParams } = new URL(req.url)
  const commodity = searchParams.get("commodity") || ""
  const category = searchParams.get("category") || "Vegetables"
  const unit = searchParams.get("unit") || "kg"

  const guidance = getPriceGuidance(commodity, category, unit)

  return NextResponse.json(guidance)
}
