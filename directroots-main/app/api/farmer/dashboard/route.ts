import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { authOptions } from "../../auth/[...nextauth]/route"
import { getFarmerDashboardData } from "@/lib/farmer-analytics"

export const dynamic = "force-dynamic"

// GET /api/farmer/dashboard
// Returns unified DB-backed KPI metrics, stock alerts, orders, sales, notifications,
// crop schedule reminders, category breakdown, and per-product analytics for the seller.
export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return NextResponse.json({ error: "Unauthorized" }, { status: 401 })
  }

  const role = session.user.role
  if (role !== "FARMER" && role !== "ARTISAN" && role !== "ADMIN") {
    return NextResponse.json(
      { error: "Access denied. Only registered farmers and artisans can access seller dashboard data." },
      { status: 403 }
    )
  }

  try {
    const farmerId = parseInt(session.user.id)
    const dashboard = await getFarmerDashboardData(farmerId)
    if (!dashboard) {
      return NextResponse.json({ error: "Seller account not found" }, { status: 404 })
    }
    return NextResponse.json(dashboard)
  } catch (error) {
    console.error("[GET /api/farmer/dashboard]", error)
    return NextResponse.json({ error: "Failed to load farmer dashboard metrics" }, { status: 500 })
  }
}
