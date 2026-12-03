import { NextResponse } from "next/server"
import { fetchAgmarknetPrices } from "@/lib/agmarknet"
import { getPriceGuidance } from "@/lib/price-intelligence"
import { checkRateLimitDistributed } from "@/lib/rate-limit"

export const runtime = "nodejs"

export async function GET(req: Request) {
  const q = new URL(req.url).searchParams
  const commodity = q.get("commodity")?.trim().slice(0, 80) || ""
  const state = q.get("state")?.trim().slice(0, 80) || "Karnataka"
  const district = q.get("district")?.trim().slice(0, 80) || ""
  const requestedRefresh = q.get("refresh") === "true" || q.get("forceRefresh") === "true"
  const forceRefresh = requestedRefresh
    ? (await checkRateLimitDistributed(req, "agmarknet-refresh", 6, 60)).allowed
    : false

  const benchmarkFallback = commodity ? getPriceGuidance(commodity) : null

  try {
    const result = await fetchAgmarknetPrices({ commodity, state, district, forceRefresh })

    if (!result.configured) {
      return NextResponse.json({
        configured: false,
        sourceType: "REGIONAL_BENCHMARK" as const,
        source: "Karnataka Regional APMC Benchmarks (lib/price-intelligence.ts)",
        message: "Add DATA_GOV_IN_API_KEY to enable official daily mandi prices. Regional benchmarks are provided below.",
        records: [],
        benchmarkFallback,
      })
    }

    return NextResponse.json({
      ...result,
      benchmarkFallback,
      timestamp: new Date().toISOString(),
    })
  } catch (e: unknown) {
    const errorMsg = e instanceof Error ? e.message : "Live market data is temporarily unavailable"
    console.error("AGMARKNET API error:", errorMsg)

    // Preserve the regional benchmark fallback so the farmer is never left stranded
    return NextResponse.json(
      {
        configured: true,
        sourceType: "REGIONAL_BENCHMARK" as const,
        source: "Karnataka Regional APMC Benchmarks (Fallback — Feed Temporarily Unavailable)",
        error: "Official AGMARKNET daily feed is temporarily unreachable or rate-limited. Deterministic regional APMC benchmarks are active.",
        records: [],
        benchmarkFallback,
        timestamp: new Date().toISOString(),
      },
      { status: 200 }
    )
  }
}
