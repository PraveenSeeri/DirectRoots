// directroots-main/scripts/test-agmarknet-integration.ts
// Automated acceptance test for AGMARKNET Karnataka API integration

import path from "path"
import fs from "fs"

// Load .env variables into process.env if not already loaded
const envPath = path.resolve(__dirname, "../.env")
if (fs.existsSync(envPath)) {
  const envContent = fs.readFileSync(envPath, "utf8")
  for (const line of envContent.split("\n")) {
    const trimmed = line.trim()
    if (trimmed && !trimmed.startsWith("#") && trimmed.includes("=")) {
      const idx = trimmed.indexOf("=")
      const k = trimmed.slice(0, idx).trim()
      const v = trimmed.slice(idx + 1).trim().replace(/^["']|["']$/g, "")
      if (!process.env[k]) {
        process.env[k] = v
      }
    }
  }
}

import { fetchAgmarknetPrices, AGMARKNET_RESOURCE_ID } from "../lib/agmarknet"
import { getPriceGuidance } from "../lib/price-intelligence"

async function runAgmarknetTests() {
  console.log("================================================================")
  console.log(" DIRECTROOTS 2.1 — AGMARKNET KARNATAKA INTEGRATION ACCEPTANCE ")
  console.log("================================================================\n")

  let passed = 0
  let failed = 0

  function assert(condition: boolean, msg: string) {
    if (condition) {
      console.log(`  ✔ ${msg}`)
      passed++
    } else {
      console.error(`  ✖ FAIL: ${msg}`)
      failed++
    }
  }

  // Suite 1: Configuration & Resource Verification
  console.log("[Suite 1] Resource ID & Filter Configuration")
  assert(
    AGMARKNET_RESOURCE_ID === "9ef84268-d588-465a-a308-a864a43d0070",
    `Official Resource ID verified: ${AGMARKNET_RESOURCE_ID}`
  )
  assert(
    Boolean(process.env.DATA_GOV_IN_API_KEY && process.env.DATA_GOV_IN_API_KEY.length > 10),
    `Server-side DATA_GOV_IN_API_KEY is configured in environment (length: ${process.env.DATA_GOV_IN_API_KEY?.length || 0})`
  )

  // Suite 2: Official Karnataka Daily Mandi Fetch & Schema Validation
  console.log("\n[Suite 2] Official Karnataka Daily Mandi Fetch & Schema Validation")
  const result = await fetchAgmarknetPrices({ state: "Karnataka" })

  assert(result.configured === true, "Adapter reports configured: true")
  assert(
    result.sourceType === "LIVE" || result.sourceType === "CACHED",
    `Feed returns verified official data (sourceType: "${result.sourceType}")`
  )
  assert(
    result.records.length > 0,
    `Retrieved ${result.records.length} official Karnataka daily mandi arrival records`
  )

  if (result.records.length > 0) {
    console.log(`\n  All ${result.records.length} Karnataka Commodities returned today:`)
    result.records.forEach((rec, idx) => {
      console.log(`    [${idx + 1}] ${rec.commodity} (${rec.variety || "Std"}) - ${rec.market}, ${rec.district} - Modal: ₹${rec.modalPrice}/qtl (₹${rec.modalPricePerKg}/kg) - Date: ${rec.arrivalDate}`)
    })

    const r = result.records[0]
    console.log(`\n  Primary Sample Record Audit:`)
    console.log(`    Commodity:    ${r.commodity} (${r.variety || "Standard"})`)
    console.log(`    Market:       ${r.market}`)
    console.log(`    District:     ${r.district}`)
    console.log(`    Arrival Date: ${r.arrivalDate}`)
    console.log(`    Min Price:    ₹${r.minPrice} / quintal (₹${r.minPricePerKg} / kg)`)
    console.log(`    Max Price:    ₹${r.maxPrice} / quintal (₹${r.maxPricePerKg} / kg)`)
    console.log(`    Modal Price:  ₹${r.modalPrice} / quintal (₹${r.modalPricePerKg} / kg)`)
    console.log(`    Grade:        ${r.grade || "FAQ"}`)

    assert(Boolean(r.arrivalDate), `Record contains valid arrival_date: ${r.arrivalDate}`)
    assert(Boolean(r.market), `Record contains valid market: ${r.market}`)
    assert(Boolean(r.district), `Record contains valid district: ${r.district}`)
    assert(Boolean(r.commodity), `Record contains valid commodity: ${r.commodity}`)
    assert(r.minPrice > 0, `Record contains positive minPrice: ₹${r.minPrice}/qtl`)
    assert(r.maxPrice >= r.minPrice, `Record maxPrice >= minPrice: ₹${r.maxPrice}/qtl`)
    assert(r.modalPrice >= r.minPrice && r.modalPrice <= r.maxPrice, `Record modalPrice in [min, max] range: ₹${r.modalPrice}/qtl`)
    assert(r.modalPricePerKg === Number((r.modalPrice / 100).toFixed(2)), `Per-kg modal price correctly calculated: ₹${r.modalPricePerKg}/kg`)
  }

  // Suite 3: In-Memory Caching & Rate-Limit Shield (30m TTL)
  console.log("\n[Suite 3] In-Memory Caching & Rate-Limit Shield (30m TTL)")
  const cachedResult = await fetchAgmarknetPrices({ state: "Karnataka" })
  assert(
    cachedResult.sourceType === "CACHED",
    `Subsequent fetch within TTL returned sourceType: "CACHED"`
  )
  assert(
    cachedResult.records.length === result.records.length,
    `Cached record count matches initial record count (${cachedResult.records.length})`
  )

  // Suite 4: Commodity Specific Filtering
  console.log("\n[Suite 4] Commodity Filtering & Crop Aliases")
  if (result.records.length > 0) {
    const targetCrop = result.records[0].commodity
    const filterQuery = targetCrop.split(/[\s(/]/)[0]
    const filteredResult = await fetchAgmarknetPrices({ state: "Karnataka", commodity: filterQuery })
    assert(
      filteredResult.records.length > 0,
      `Filtering for "${filterQuery}" returned ${filteredResult.records.length} matching Karnataka mandi records`
    )
    if (filteredResult.records.length > 0) {
      assert(
        filteredResult.records[0].commodity.toLowerCase().includes(filterQuery.toLowerCase()),
        `Matched commodity name contains crop query: "${filteredResult.records[0].commodity}"`
      )
    }
  }

  // Suite 5: Fallback to Regional APMC Benchmark for Unreported Crops
  console.log("\n[Suite 5] Regional APMC Benchmark Fallback Preservation")
  const tomatoGuidance = getPriceGuidance("Tomato", "Vegetables", "kg")
  assert(
    tomatoGuidance.recommendedPrice === 28,
    `Preserved APMC benchmark for Tomato modal price: ₹${tomatoGuidance.recommendedPrice}/kg`
  )
  assert(
    tomatoGuidance.isLiveFeed === false,
    `APMC benchmark correctly marked as isLiveFeed: false (not mislabeled as live)`
  )
  assert(
    tomatoGuidance.source.includes("Karnataka APMC Market Benchmark"),
    `APMC benchmark source clearly attributed: "${tomatoGuidance.source}"`
  )

  // Suite 6: Terminology Audit
  console.log("\n[Suite 6] Daily-Data Terminology & Unit Audit")
  assert(
    !result.source.toLowerCase().includes("real-time auction"),
    "Terminology check: does not claim 'real-time auction' (uses official daily mandi arrival data)"
  )
  assert(
    result.source.includes("Daily Mandi Arrival Data"),
    "Terminology check: accurately identifies as 'Daily Mandi Arrival Data'"
  )

  console.log("\n================================================================")
  console.log(` AGMARKNET TEST SUMMARY: ${passed} PASSED, ${failed} FAILED`)
  console.log("================================================================\n")

  if (failed > 0) process.exit(1)
}

runAgmarknetTests().catch((e) => {
  console.error("FATAL TEST ERROR:", e)
  process.exit(1)
})
