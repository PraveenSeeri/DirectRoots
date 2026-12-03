// lib/rate-limit.ts
// Dual-engine rate limiter for DirectRoots:
// 1. Production Mode: Distributed atomic rate limiting via @upstash/ratelimit & @upstash/redis over REST.
// 2. Local/Dev Mode: In-memory sliding-window fallback for fast, zero-dependency development and testing.

import { Ratelimit } from "@upstash/ratelimit"
import { Redis } from "@upstash/redis"

interface RateLimitRecord {
  count: number
  resetTime: number
}

export interface RateLimitResult {
  allowed: boolean
  remaining: number
  retryAfter?: number
  isDistributed?: boolean
}

// ─────────────────────────────────────────────
// 1. In-Memory Sliding-Window Store (Fallback)
// ─────────────────────────────────────────────
const rateLimitStore = new Map<string, RateLimitRecord>()
let hasLoggedFallbackNotice = false

// Periodic cleanup of expired in-memory entries every 5 minutes
if (typeof setInterval !== "undefined") {
  const timer = setInterval(() => {
    const now = Date.now()
    for (const [key, record] of rateLimitStore.entries()) {
      if (now > record.resetTime) {
        rateLimitStore.delete(key)
      }
    }
  }, 5 * 60 * 1000)
  if (timer && typeof timer.unref === "function") {
    timer.unref()
  }
}

// ─────────────────────────────────────────────
// 2. Distributed Upstash Redis Engine (Production)
// ─────────────────────────────────────────────
const upstashLimiters = new Map<string, Ratelimit>()
const globalSlotTimestamps = new Map<string, number>()
const memoryCache = new Map<string, { value: unknown; expiresAt: number }>()
const MAX_MEMORY_CACHE_ENTRIES = 500
let cachedRedisClient: { key: string; client: Redis } | null = null

function getRedisConfig(): { url: string; token: string } | null {
  const url = process.env.UPSTASH_REDIS_REST_URL?.trim()
  const token = process.env.UPSTASH_REDIS_REST_TOKEN?.trim()
  if (
    url &&
    token &&
    !url.includes("PLACEHOLDER") &&
    !token.includes("PLACEHOLDER") &&
    !url.includes("<") &&
    !token.includes("<")
  ) {
    return { url, token }
  }
  return null
}

function getRedisClient(): Redis | null {
  const config = getRedisConfig()
  if (!config) return null
  const cacheKey = `${config.url}|${config.token}`
  if (cachedRedisClient && cachedRedisClient.key === cacheKey) {
    return cachedRedisClient.client
  }
  const client = new Redis({ url: config.url, token: config.token })
  cachedRedisClient = { key: cacheKey, client }
  return client
}

export function isMultiInstanceProduction(): boolean {
  if (process.env.NODE_ENV !== "production") return false
  return Boolean(
    process.env.VERCEL ||
      process.env.AWS_LAMBDA_FUNCTION_NAME ||
      process.env.K_SERVICE ||
      process.env.NOMINATIM_MULTI_INSTANCE === "true"
  )
}

export interface GlobalThrottleResult {
  allowed: boolean
  mode: "distributed" | "single-instance" | "disabled-multi-instance"
  globalComplianceGuaranteed: boolean
  retryAfter: number
}

/**
 * Application-wide minimum-interval throttle (e.g. Nominatim 1 req/sec policy).
 * Uses atomic Redis NX lock when configured; refuses silent multi-instance claims when unavailable.
 */
export async function acquireGlobalUpstreamSlot(
  scope: string,
  minIntervalMs: number = 1100
): Promise<GlobalThrottleResult> {
  const redis = getRedisClient()
  if (redis) {
    try {
      const lockKey = `@directroots/global-slot:${scope}`
      const acquired = await redis.set(lockKey, "1", { nx: true, px: minIntervalMs })
      if (acquired === "OK") {
        return {
          allowed: true,
          mode: "distributed",
          globalComplianceGuaranteed: true,
          retryAfter: 0,
        }
      }
      return {
        allowed: false,
        mode: "distributed",
        globalComplianceGuaranteed: true,
        retryAfter: Math.max(1, Math.ceil(minIntervalMs / 1000)),
      }
    } catch {
      console.warn(`[RateLimit] Distributed global slot error for ${scope}; evaluating safe fallback`)
    }
  }

  if (isMultiInstanceProduction()) {
    return {
      allowed: false,
      mode: "disabled-multi-instance",
      globalComplianceGuaranteed: false,
      retryAfter: 0,
    }
  }

  const now = Date.now()
  const lastMs = globalSlotTimestamps.get(scope) ?? 0
  const elapsed = now - lastMs
  if (elapsed < minIntervalMs) {
    return {
      allowed: false,
      mode: "single-instance",
      globalComplianceGuaranteed: false,
      retryAfter: Math.max(1, Math.ceil((minIntervalMs - elapsed) / 1000)),
    }
  }

  globalSlotTimestamps.set(scope, now)
  return {
    allowed: true,
    mode: "single-instance",
    globalComplianceGuaranteed: false,
    retryAfter: 0,
  }
}

export async function getSharedCache<T>(key: string): Promise<T | null> {
  const now = Date.now()
  const local = memoryCache.get(key)
  if (local && local.expiresAt > now) {
    return local.value as T
  }
  if (local) memoryCache.delete(key)

  const redis = getRedisClient()
  if (redis) {
    try {
      const val = await redis.get<T>(key)
      if (val !== null && val !== undefined) {
        memoryCache.set(key, { value: val, expiresAt: now + 5 * 60 * 1000 })
        return val
      }
    } catch {
      // Non-blocking cache read failure
    }
  }
  return null
}

export async function setSharedCache<T>(key: string, value: T, ttlSeconds: number = 3600): Promise<void> {
  const now = Date.now()
  if (memoryCache.size >= MAX_MEMORY_CACHE_ENTRIES) {
    const oldestKey = memoryCache.keys().next().value
    if (oldestKey) memoryCache.delete(oldestKey)
  }
  memoryCache.set(key, { value, expiresAt: now + ttlSeconds * 1000 })

  const redis = getRedisClient()
  if (redis) {
    try {
      await redis.set(key, value, { ex: ttlSeconds })
    } catch {
      // Non-blocking cache write failure
    }
  }
}

function getUpstashLimiter(prefix: string, limit: number, windowSeconds: number): Ratelimit | null {
  const config = getRedisConfig()
  if (!config) return null

  const key = `${prefix}:${limit}:${windowSeconds}`
  let limiter = upstashLimiters.get(key)
  if (!limiter) {
    const redis = new Redis({
      url: config.url,
      token: config.token,
    })
    limiter = new Ratelimit({
      redis,
      limiter: Ratelimit.slidingWindow(limit, `${windowSeconds} s`),
      prefix: `@directroots/${prefix}`,
      analytics: false,
    })
    upstashLimiters.set(key, limiter)
  }
  return limiter
}

export function getRateLimiterStatus(): {
  mode: "distributed" | "in-memory"
  redisConfigured: boolean
  host?: string
} {
  const config = getRedisConfig()
  if (config) {
    try {
      const parsed = new URL(config.url)
      return { mode: "distributed", redisConfigured: true, host: parsed.host }
    } catch {
      return { mode: "distributed", redisConfigured: true }
    }
  }
  return { mode: "in-memory", redisConfigured: false }
}

function extractClientIp(req: Request): string {
  const forwarded = req.headers.get("x-forwarded-for")
  const realIp = req.headers.get("x-real-ip")
  return (forwarded ? forwarded.split(",")[0].trim() : realIp) || "127.0.0.1"
}

// ─────────────────────────────────────────────
// Synchronous Rate Limiting (In-Memory Engine)
// Preserves 100% backward compatibility for all existing route handlers and tests.
// ─────────────────────────────────────────────
export function checkRateLimit(
  req: Request,
  prefix: string,
  limit: number = 30,
  windowSeconds: number = 60
): { allowed: boolean; remaining: number; retryAfter?: number } {
  const config = getRedisConfig()
  if (!config && !hasLoggedFallbackNotice && process.env.NODE_ENV !== "production") {
    hasLoggedFallbackNotice = true
    console.info(
      "[RateLimit] Upstash Redis credentials not detected. Operating in local in-memory fallback mode (per-container limits apply)."
    )
  }

  const ip = extractClientIp(req)
  const key = `${prefix}:${ip}`
  const now = Date.now()
  const windowMs = windowSeconds * 1000

  const record = rateLimitStore.get(key)

  if (!record || now > record.resetTime) {
    rateLimitStore.set(key, { count: 1, resetTime: now + windowMs })
    return { allowed: true, remaining: limit - 1 }
  }

  if (record.count >= limit) {
    const retryAfter = Math.ceil((record.resetTime - now) / 1000)
    return { allowed: false, remaining: 0, retryAfter }
  }

  record.count += 1
  return { allowed: true, remaining: limit - record.count }
}

// ─────────────────────────────────────────────
// Distributed Rate Limiting (Async Upstash Engine)
// For routes that await distributed, concurrency-safe multi-node rate limiting.
// ─────────────────────────────────────────────
export async function checkRateLimitDistributed(
  req: Request,
  prefix: string,
  limit: number = 30,
  windowSeconds: number = 60
): Promise<RateLimitResult> {
  const ip = extractClientIp(req)
  const identifier = `${prefix}:${ip}`

  const limiter = getUpstashLimiter(prefix, limit, windowSeconds)
  if (limiter) {
    try {
      const result = await limiter.limit(identifier)
      const retryAfter = result.reset
        ? Math.max(1, Math.ceil((result.reset - Date.now()) / 1000))
        : undefined
      return {
        allowed: result.success,
        remaining: result.remaining,
        retryAfter: result.success ? undefined : retryAfter,
        isDistributed: true,
      }
    } catch (error) {
      const msg = error instanceof Error ? error.message : "unknown_error"
      console.warn(`[RateLimit] Upstash Redis call failed (${msg}); falling back to in-memory store.`)
    }
  }

  // Graceful fallback to in-memory store
  const fallback = checkRateLimit(req, prefix, limit, windowSeconds)
  return {
    ...fallback,
    isDistributed: false,
  }
}
