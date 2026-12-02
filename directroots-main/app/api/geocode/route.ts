import { NextResponse } from "next/server"
import { boundsAround } from "@/lib/config"
import {
  acquireGlobalUpstreamSlot,
  checkRateLimitDistributed,
  getSharedCache,
  setSharedCache,
} from "@/lib/rate-limit"

const GEOCODE_TIMEOUT_MS = 6000
const GEOCODE_CACHE_TTL_SECONDS = 3600 // 1 hour positive-result cache
const NOMINATIM_GLOBAL_INTERVAL_MS = 1100 // Strictly respects OSM Nominatim <= 1 req/sec policy

interface CachedForwardGeocode {
  lat: number
  lng: number
  displayName: string
  confidence: number
  type: string
  lowPrecision: boolean
  found: true
  provider: "OpenCage" | "Nominatim"
  fallback: false
}

interface CachedReverseGeocode {
  displayName: string
  provider: "OpenCage" | "Nominatim"
  fallback: false
}

function isValidCoordinatePair(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  )
}

/**
 * Validates NOMINATIM_USER_AGENT from environment configuration.
 * Never falls back to an unverified domain, placeholder string, or fake email.
 */
export function resolveNominatimUserAgent(): string | null {
  const raw = process.env.NOMINATIM_USER_AGENT?.trim()
  if (!raw || raw.length < 10 || raw.length > 200) return null
  if (/example\.(com|org|net)|your-|YOUR_|placeholder|<|>|localhost|invalid/i.test(raw)) {
    return null
  }
  const hasEmail = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(raw)
  const hasHttpsUrl = /https:\/\/[A-Za-z0-9.-]+\.[A-Za-z]{2,}/.test(raw)
  if (!hasEmail && !hasHttpsUrl) return null
  return raw
}

function buildReverseCacheKey(lat: number, lng: number, providerScope: string): string {
  return `geocode:v1:rev:${providerScope}:${lat.toFixed(4)}:${lng.toFixed(4)}`
}

function normalizeAddressQuery(input: string): string | null {
  const cleaned = input.replace(/[\u0000-\u001F\u007F]/g, " ").trim().toLowerCase().replace(/\s+/g, " ")
  if (!cleaned || cleaned.length > 200) return null
  return cleaned
}

function buildForwardCacheKey(
  normalizedAddress: string,
  centerLat: number | null,
  centerLng: number | null,
  hasOpenCage: boolean
): string {
  const scope = hasOpenCage ? "opencage" : "nominatim"
  const boundsPart =
    hasOpenCage && centerLat !== null && centerLng !== null
      ? `:${centerLat.toFixed(2)},${centerLng.toFixed(2)}`
      : ""
  return `geocode:v1:fwd:${scope}:${encodeURIComponent(normalizedAddress)}${boundsPart}`
}

export async function GET(req: Request) {
  // Per-IP abuse rate limit (distributed via Upstash when configured)
  const ipRateLimit = await checkRateLimitDistributed(req, "geocode", 25, 60)
  if (!ipRateLimit.allowed) {
    return NextResponse.json(
      { error: `Too many location requests. Please wait ${ipRateLimit.retryAfter || 10} seconds.` },
      { status: 429 }
    )
  }

  const { searchParams } = new URL(req.url)
  const address = searchParams.get("address")
  const reverse = searchParams.get("reverse") === "true"
  const rawCenterLat = searchParams.get("centerLat") ?? searchParams.get("lat")
  const rawCenterLng = searchParams.get("centerLng") ?? searchParams.get("lng")
  const openCageRaw = process.env.OPENCAGE_API_KEY || process.env.OPEN_CAGE_API_KEY
  const openCageKey =
    openCageRaw && !/YOUR_OPENCAGE|PLACEHOLDER|example/i.test(openCageRaw) ? openCageRaw.trim() : null

  let centerLat: number | null = null
  let centerLng: number | null = null
  if (rawCenterLat && rawCenterLng) {
    const parsedLat = parseFloat(rawCenterLat)
    const parsedLng = parseFloat(rawCenterLng)
    if (isValidCoordinatePair(parsedLat, parsedLng)) {
      centerLat = parsedLat
      centerLng = parsedLng
    }
  }

  // ===========================================================================
  // Reverse Geocoding Mode (lat/lng -> address text)
  // ===========================================================================
  if (reverse && centerLat !== null && centerLng !== null) {
    const cacheKey = buildReverseCacheKey(centerLat, centerLng, openCageKey ? "opencage" : "nominatim")
    const cached = await getSharedCache<CachedReverseGeocode>(cacheKey)
    if (cached && typeof cached.displayName === "string" && cached.fallback === false) {
      return NextResponse.json({ ...cached, cached: true })
    }

    if (openCageKey) {
      try {
        const revUrl = `https://api.opencagedata.com/geocode/v1/json?q=${centerLat}+${centerLng}&key=${openCageKey}&limit=1&countrycode=in`
        const res = await fetch(revUrl, { signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS) })
        if (res.ok) {
          const data = await res.json().catch(() => null)
          const formatted = data?.results?.[0]?.formatted
          if (typeof formatted === "string" && formatted.trim().length > 0) {
            const payload: CachedReverseGeocode = {
              displayName: formatted.trim(),
              provider: "OpenCage",
              fallback: false,
            }
            await setSharedCache(cacheKey, payload, GEOCODE_CACHE_TTL_SECONDS)
            return NextResponse.json({ ...payload, cached: false })
          }
        }
      } catch {
        console.warn("[reverse geocode] OpenCage request failed, falling back")
      }
    }

    const nominatimUa = resolveNominatimUserAgent()
    if (!nominatimUa) {
      return NextResponse.json({
        displayName: `${centerLat.toFixed(4)}, ${centerLng.toFixed(4)}`,
        provider: "coordinate-fallback",
        fallback: true,
        cached: false,
        reason: "nominatim_user_agent_missing_or_invalid",
      })
    }

    const slot = await acquireGlobalUpstreamSlot("nominatim", NOMINATIM_GLOBAL_INTERVAL_MS)
    if (!slot.allowed) {
      return NextResponse.json({
        displayName: `${centerLat.toFixed(4)}, ${centerLng.toFixed(4)}`,
        provider: "coordinate-fallback",
        fallback: true,
        cached: false,
        throttled: slot.mode !== "disabled-multi-instance",
        throttleMode: slot.mode,
      })
    }

    try {
      const nomRevUrl = `https://nominatim.openstreetmap.org/reverse?lat=${centerLat}&lon=${centerLng}&format=json`
      const res = await fetch(nomRevUrl, {
        headers: {
          "User-Agent": nominatimUa,
          Accept: "application/json",
          "Accept-Language": "en-IN,en;q=0.9",
        },
        signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
      })
      if (res.ok) {
        const data = await res.json().catch(() => null)
        if (data && typeof data.display_name === "string" && data.display_name.trim().length > 0) {
          const payload: CachedReverseGeocode = {
            displayName: data.display_name.trim(),
            provider: "Nominatim",
            fallback: false,
          }
          await setSharedCache(cacheKey, payload, GEOCODE_CACHE_TTL_SECONDS)
          return NextResponse.json({
            ...payload,
            cached: false,
            throttleMode: slot.mode,
          })
        }
      } else {
        console.warn(`[reverse geocode] Nominatim responded with HTTP ${res.status}`)
      }
    } catch {
      console.warn("[reverse geocode] Nominatim request failed")
    }

    // Do NOT cache coordinate fallbacks as provider results
    return NextResponse.json({
      displayName: `${centerLat.toFixed(4)}, ${centerLng.toFixed(4)}`,
      provider: "coordinate-fallback",
      fallback: true,
      cached: false,
    })
  }

  // ===========================================================================
  // Forward Geocoding Mode (address -> coordinates)
  // ===========================================================================
  const normalizedAddress = typeof address === "string" ? normalizeAddressQuery(address) : null
  if (!normalizedAddress) {
    return NextResponse.json({ error: "A valid address parameter is required" }, { status: 400 })
  }

  const cacheKey = buildForwardCacheKey(normalizedAddress, centerLat, centerLng, Boolean(openCageKey))
  const cachedFwd = await getSharedCache<CachedForwardGeocode>(cacheKey)
  if (cachedFwd && cachedFwd.found === true && isValidCoordinatePair(cachedFwd.lat, cachedFwd.lng)) {
    return NextResponse.json({ ...cachedFwd, cached: true })
  }

  const cleanAddress = address!.trim().slice(0, 200)
  let boundsParam = ""
  if (centerLat !== null && centerLng !== null) {
    boundsParam = `&bounds=${boundsAround(centerLat, centerLng)}`
  }

  // 1. Primary: OpenCage API if configured
  if (openCageKey) {
    try {
      const encoded = encodeURIComponent(cleanAddress)
      const openCageUrl = `https://api.opencagedata.com/geocode/v1/json?q=${encoded}&key=${openCageKey}&limit=1&countrycode=in${boundsParam}`
      const res = await fetch(openCageUrl, { signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS) })

      if (res.ok) {
        const data = await res.json().catch(() => null)
        if (Array.isArray(data?.results) && data.results.length > 0) {
          const first = data.results[0]
          const parsedLat = parseFloat(String(first?.geometry?.lat))
          const parsedLng = parseFloat(String(first?.geometry?.lng))
          if (isValidCoordinatePair(parsedLat, parsedLng)) {
            const formatted = typeof first.formatted === "string" ? first.formatted : cleanAddress
            const confidence = Number.isFinite(Number(first.confidence)) ? Number(first.confidence) : 7
            const resultType = String(first.components?._type ?? "road")
            const lowPrecisionTypes = ["city", "state", "county", "country", "province", "region"]
            const isLowPrecision = lowPrecisionTypes.includes(resultType.toLowerCase()) || confidence < 5

            const payload: CachedForwardGeocode = {
              lat: parsedLat,
              lng: parsedLng,
              displayName: formatted,
              confidence,
              type: resultType,
              lowPrecision: isLowPrecision,
              found: true,
              provider: "OpenCage",
              fallback: false,
            }
            await setSharedCache(cacheKey, payload, GEOCODE_CACHE_TTL_SECONDS)
            return NextResponse.json({ ...payload, cached: false })
          }
        }
      }
    } catch {
      console.warn("[GET /api/geocode] OpenCage failed, falling back")
    }
  }

  // 2. Fallback: OpenStreetMap Nominatim (requires valid NOMINATIM_USER_AGENT + 1 req/s global throttle)
  const nominatimUa = resolveNominatimUserAgent()
  if (!nominatimUa) {
    console.warn("[GET /api/geocode] NOMINATIM_USER_AGENT is missing or invalid; Nominatim disabled.")
    return NextResponse.json(
      {
        error: "Geocoding service requires verified contact configuration (NOMINATIM_USER_AGENT).",
        lat: null,
        lng: null,
        found: false,
        fallback: true,
        cached: false,
      },
      { status: 503 }
    )
  }

  const slot = await acquireGlobalUpstreamSlot("nominatim", NOMINATIM_GLOBAL_INTERVAL_MS)
  if (!slot.allowed) {
    if (slot.mode === "disabled-multi-instance") {
      return NextResponse.json(
        {
          error: "Nominatim geocoding disabled in multi-instance production without shared Upstash Redis throttling.",
          lat: null,
          lng: null,
          found: false,
          fallback: true,
          cached: false,
          throttleMode: slot.mode,
        },
        { status: 503 }
      )
    }
    return NextResponse.json(
      {
        error: "Geocoding provider rate limit active (max 1 request/sec). Please retry shortly.",
        lat: null,
        lng: null,
        found: false,
        retryAfter: slot.retryAfter,
        cached: false,
        throttleMode: slot.mode,
      },
      {
        status: 429,
        headers: { "Retry-After": String(slot.retryAfter) },
      }
    )
  }

  try {
    const encoded = encodeURIComponent(cleanAddress)
    const nominatimUrl = `https://nominatim.openstreetmap.org/search?q=${encoded}&format=json&limit=1&countrycodes=in`

    const res = await fetch(nominatimUrl, {
      headers: {
        "User-Agent": nominatimUa,
        Accept: "application/json",
        "Accept-Language": "en-IN,en;q=0.9",
      },
      signal: AbortSignal.timeout(GEOCODE_TIMEOUT_MS),
    })

    if (!res.ok) {
      console.warn(`[GET /api/geocode] Nominatim responded with HTTP ${res.status}`)
      return NextResponse.json(
        { error: "Geocoding provider temporarily unavailable", lat: null, lng: null, found: false, fallback: true, cached: false },
        { status: 503 }
      )
    }

    const data = await res.json().catch(() => null)
    if (!Array.isArray(data) || data.length === 0) {
      return NextResponse.json({
        lat: null,
        lng: null,
        found: false,
        provider: "Nominatim",
        fallback: false,
        cached: false,
        throttleMode: slot.mode,
      })
    }

    const top = data[0] as Record<string, unknown>
    const parsedLat = parseFloat(String(top?.lat))
    const parsedLng = parseFloat(String(top?.lon))
    if (!isValidCoordinatePair(parsedLat, parsedLng)) {
      console.warn("[GET /api/geocode] Nominatim returned malformed coordinates")
      return NextResponse.json({
        lat: null,
        lng: null,
        found: false,
        provider: "Nominatim",
        fallback: false,
        cached: false,
      })
    }

    const displayName =
      typeof top.display_name === "string" && top.display_name.trim()
        ? top.display_name.trim()
        : cleanAddress
    const typeStr = typeof top.type === "string" && top.type ? top.type : "unknown"
    const placeRank = Number(top.place_rank)
    const confidence = Number.isFinite(placeRank) ? Math.min(10, Math.max(1, Math.round(placeRank / 3))) : 5
    const lowPrecisionTypes = ["city", "state", "county", "country", "administrative"]
    const isLowPrecision = lowPrecisionTypes.includes(typeStr.toLowerCase()) || confidence < 5

    const payload: CachedForwardGeocode = {
      lat: parsedLat,
      lng: parsedLng,
      displayName,
      confidence,
      type: typeStr,
      lowPrecision: isLowPrecision,
      found: true,
      provider: "Nominatim",
      fallback: false,
    }
    await setSharedCache(cacheKey, payload, GEOCODE_CACHE_TTL_SECONDS)

    return NextResponse.json({
      ...payload,
      cached: false,
      throttleMode: slot.mode,
    })
  } catch {
    console.error("[GET /api/geocode] Geocoding service error")
    return NextResponse.json(
      { error: "Geocoding service unavailable", lat: null, lng: null, found: false, fallback: true, cached: false },
      { status: 503 }
    )
  }
}
