/**
 * AGMARKNET / data.gov.in adapter for DirectRoots 2.1
 * Directorate of Marketing & Inspection (DMI), Ministry of Agriculture and Farmers Welfare
 * Resource ID: 9ef84268-d588-465a-a308-a864a43d0070
 * 
 * Strict isolation & resilience:
 * - API key kept strictly server-side
 * - No synthetic records fabricated
 * - Distinguishes LIVE, CACHED, and REGIONAL_BENCHMARK
 * - Two-tier caching (In-memory + File system persistence) with 30-min TTL
 * - Graceful fallback to cached observations or regional benchmarks on 429 rate limit
 */

import fs from "fs"
import path from "path"

export const AGMARKNET_RESOURCE_ID = "9ef84268-d588-465a-a308-a864a43d0070"

export type MandiFeedSourceType = "LIVE" | "CACHED" | "REGIONAL_BENCHMARK"

export type MarketPrice = {
  state: string
  district: string
  market: string
  commodity: string
  variety: string
  grade: string
  arrivalDate: string
  minPrice: number       // ₹ / quintal
  maxPrice: number       // ₹ / quintal
  modalPrice: number     // ₹ / quintal
  minPricePerKg: number   // ₹ / kg
  maxPricePerKg: number   // ₹ / kg
  modalPricePerKg: number // ₹ / kg
}

export interface AgmarknetResult {
  configured: boolean
  sourceType: MandiFeedSourceType
  source: string
  fetchedAt?: string
  isStale?: boolean
  totalRecords: number
  records: MarketPrice[]
  allKarnatakaRecordsCount?: number
  cachedFrom?: string
  error?: string
}

interface RawAgmarknetRecord {
  state?: unknown
  district?: unknown
  market?: unknown
  commodity?: unknown
  variety?: unknown
  grade?: unknown
  arrival_date?: unknown
  min_price?: unknown
  max_price?: unknown
  modal_price?: unknown
}

interface CacheEntry {
  timestamp: number
  records: MarketPrice[]
}

const CACHE_TTL_MS = 30 * 60 * 1000 // 30 minutes
const MAX_STALE_FALLBACK_MS = 24 * 60 * 60 * 1000 // 24 hours emergency fallback cap
let karnatakaMemoryCache: CacheEntry | null = null

function filterMarketPrices(
  records: MarketPrice[],
  filters: { district?: string; commodity?: string }
): MarketPrice[] {
  let matched = records
  if (filters.district) {
    const dist = filters.district.toLowerCase()
    matched = matched.filter((r) => r.district.toLowerCase().includes(dist))
  }
  if (filters.commodity) {
    matched = matched.filter((r) => commodityMatches(r.commodity, filters.commodity!))
  }
  return matched
}

function buildCachedFallbackResult(
  cache: CacheEntry,
  filters: { district?: string; commodity?: string },
  now: number,
  reasonLabel: string
): AgmarknetResult {
  const matched = filterMarketPrices(cache.records, filters)
  const isStale = now - cache.timestamp >= CACHE_TTL_MS
  return {
    configured: true,
    sourceType: "CACHED",
    source: `Official AGMARKNET Daily Mandi Arrival Data (Cached${isStale ? " — Stale Fallback" : ""} · ${reasonLabel})`,
    fetchedAt: new Date(cache.timestamp).toISOString(),
    isStale,
    totalRecords: matched.length,
    allKarnatakaRecordsCount: cache.records.length,
    cachedFrom: new Date(cache.timestamp).toLocaleTimeString("en-IN"),
    records: matched,
  }
}

function getCacheFilePath(): string {
  return path.join(process.cwd(), ".agmarknet-cache.json")
}

function loadDiskCache(): CacheEntry | null {
  try {
    const p = getCacheFilePath()
    if (fs.existsSync(p)) {
      const raw = fs.readFileSync(p, "utf8")
      const parsed = JSON.parse(raw)
      if (parsed && Array.isArray(parsed.records) && typeof parsed.timestamp === "number") {
        return parsed as CacheEntry
      }
    }
  } catch {
    // Non-blocking in read-only / restricted environments
  }
  return null
}

function saveDiskCache(entry: CacheEntry): void {
  try {
    const p = getCacheFilePath()
    fs.writeFileSync(p, JSON.stringify(entry), "utf8")
  } catch {
    // Non-blocking
  }
}

function getKarnatakaCache(): CacheEntry | null {
  if (karnatakaMemoryCache) return karnatakaMemoryCache
  const disk = loadDiskCache()
  if (disk) {
    karnatakaMemoryCache = disk
    return disk
  }
  return null
}

function mapRawRecord(r: RawAgmarknetRecord): MarketPrice | null {
  const min = Number(r.min_price)
  const max = Number(r.max_price)
  const modal = Number(r.modal_price)
  if (!Number.isFinite(modal) || modal <= 0) return null

  return {
    state: String(r.state || "").trim(),
    district: String(r.district || "").trim(),
    market: String(r.market || "").trim(),
    commodity: String(r.commodity || "").trim(),
    variety: String(r.variety || "").trim(),
    grade: String(r.grade || "").trim(),
    arrivalDate: String(r.arrival_date || "").trim(),
    minPrice: min,
    maxPrice: max,
    modalPrice: modal,
    minPricePerKg: Number((min / 100).toFixed(2)),
    maxPricePerKg: Number((max / 100).toFixed(2)),
    modalPricePerKg: Number((modal / 100).toFixed(2)),
  }
}

/**
 * Normalizes commodity string for comparison (e.g., "Tomato" matches "Tomato", "Bajra" matches "Bajra(Pearl Millet/Cumbu)")
 */
function commodityMatches(recordCommodity: string, queryCommodity: string): boolean {
  if (!queryCommodity) return true
  const r = recordCommodity.toLowerCase()
  const q = queryCommodity.toLowerCase().trim()
  if (r.includes(q) || q.includes(r)) return true

  // Common aliases
  const aliases: Record<string, string[]> = {
    tomato: ["tomato"],
    onion: ["onion"],
    potato: ["potato"],
    capsicum: ["capsicum", "chilly capsicum"],
    chilly: ["chilly", "chilli", "capsicum"],
    bajra: ["bajra", "pearl millet", "cumbu"],
    ragi: ["ragi", "finger millet"],
    paddy: ["paddy", "rice", "sona masoori", "sona mahsuri"],
    maize: ["maize", "corn"],
    jowar: ["jowar", "sorghum"],
    tur: ["tur", "arhar", "red gram"],
    chana: ["chana", "bengal gram", "gram"],
    moong: ["moong", "green gram"],
    urad: ["urad", "black gram"],
    sunflower: ["sunflower"],
    groundnut: ["groundnut", "peanut"],
  }

  for (const [key, list] of Object.entries(aliases)) {
    if (q.includes(key)) {
      if (list.some((a) => r.includes(a))) return true
    }
  }

  return false
}

export async function fetchAgmarknetPrices(filters: {
  commodity?: string
  state?: string
  district?: string
  forceRefresh?: boolean
}): Promise<AgmarknetResult> {
  const key = process.env.DATA_GOV_IN_API_KEY?.trim()
  if (!key) {
    return {
      configured: false,
      sourceType: "REGIONAL_BENCHMARK",
      source: "Karnataka Regional APMC Benchmarks (DATA_GOV_IN_API_KEY Not Configured)",
      totalRecords: 0,
      records: [],
    }
  }

  const targetState = filters.state?.trim() || "Karnataka"
  const isKarnataka = targetState.toLowerCase() === "karnataka"
  const now = Date.now()
  const existingCache = isKarnataka ? getKarnatakaCache() : null
  const validFallbackCache =
    existingCache &&
    existingCache.records.length > 0 &&
    now - existingCache.timestamp < MAX_STALE_FALLBACK_MS
      ? existingCache
      : null

  // 1. Check fresh cache for Karnataka within 30-min TTL (unless force-refreshing)
  if (isKarnataka && validFallbackCache && !filters.forceRefresh && now - validFallbackCache.timestamp < CACHE_TTL_MS) {
    return buildCachedFallbackResult(validFallbackCache, filters, now, "30m TTL")
  }

  // 2. Fetch fresh daily mandi arrivals from data.gov.in
  try {
    const url = new URL(`https://api.data.gov.in/resource/${AGMARKNET_RESOURCE_ID}`)
    url.searchParams.set("api-key", key)
    url.searchParams.set("format", "json")
    url.searchParams.set("limit", "100")
    // Official OGD Elasticsearch exposed filter key for state is 'state.keyword'
    url.searchParams.set("filters[state.keyword]", targetState)

    const response = await fetch(url.toString(), {
      next: { revalidate: 1800 },
      signal: AbortSignal.timeout(12000),
    })

    if (!response.ok) {
      if (response.status === 429 && isKarnataka && validFallbackCache) {
        return buildCachedFallbackResult(validFallbackCache, filters, now, "Rate Limit Fallback")
      }
      throw new Error(`data.gov.in responded with HTTP ${response.status}`)
    }

    const data = await response.json()
    if (data.error) {
      throw new Error(`data.gov.in error: ${data.error}`)
    }

    const rawRecords = (data.records as RawAgmarknetRecord[]) || []
    const parsedRecords: MarketPrice[] = []
    for (const raw of rawRecords) {
      const mapped = mapRawRecord(raw)
      if (mapped) parsedRecords.push(mapped)
    }

    if (isKarnataka && parsedRecords.length > 0) {
      const newCacheEntry: CacheEntry = {
        timestamp: now,
        records: parsedRecords,
      }
      karnatakaMemoryCache = newCacheEntry
      saveDiskCache(newCacheEntry)
    }

    const matched = filterMarketPrices(parsedRecords, filters)

    return {
      configured: true,
      sourceType: "LIVE",
      source: "Official AGMARKNET Daily Mandi Arrival Data (APMC Wholesale — Live Daily Feed)",
      fetchedAt: new Date(now).toISOString(),
      isStale: false,
      totalRecords: matched.length,
      allKarnatakaRecordsCount: parsedRecords.length,
      records: matched,
    }
  } catch (err) {
    // If rate-limited or network error and a bounded fallback cache exists, serve cached data clearly labeled CACHED
    if (isKarnataka && validFallbackCache) {
      return buildCachedFallbackResult(validFallbackCache, filters, now, "Upstream Unavailable Fallback")
    }

    // Return regional benchmark fallback if no bounded cache is available
    return {
      configured: true,
      sourceType: "REGIONAL_BENCHMARK",
      source: "Karnataka Regional APMC Benchmarks (Live Mandi Feed Temporarily Busy)",
      isStale: true,
      error: err instanceof Error ? err.message : "Mandi feed temporarily rate-limited",
      totalRecords: 0,
      records: [],
    }
  }
}
