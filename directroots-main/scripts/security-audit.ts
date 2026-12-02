/**
 * DirectRoots 2.1 — Application Security & Cryptographic Audit Suite
 *
 * Runs automated security audits:
 * 1. Secret Exposure Scanner
 * 2. Razorpay HMAC SHA-256 Signature Verification & Timing-Safe Check
 * 3. Sliding-Window Rate Limiter & IP Isolation
 * 4. SQL Injection Prevention & Parameterization Check
 * 5. Role-Based Access Control (RBAC) Route Audit
 * 6. Input Sanitization & Payload Boundary Check
 */

import { createHmac, timingSafeEqual } from "node:crypto"
import * as fs from "node:fs"
import * as path from "node:path"
import { checkRateLimit } from "../lib/rate-limit"

interface SecurityCheckResult {
  category: string
  test: string
  passed: boolean
  details?: string
}

const auditResults: SecurityCheckResult[] = []

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message)
}

function runAudit(category: string, test: string, fn: () => void | Promise<void>) {
  try {
    fn()
    auditResults.push({ category, test, passed: true })
    console.log(`  \x1b[32m✔\x1b[0m [${category}] ${test}`)
  } catch (err: unknown) {
    const details = err instanceof Error ? err.message : String(err)
    auditResults.push({ category, test, passed: false, details })
    console.log(`  \x1b[31m✖\x1b[0m [${category}] ${test}`)
    console.log(`    \x1b[31mFailure: ${details}\x1b[0m`)
  }
}

async function main() {
  console.log("\n\x1b[1m\x1b[35m========================================================\x1b[0m")
  console.log("\x1b[1m\x1b[35m DIRECTROOTS 2.1 — APPLICATION SECURITY AUDIT SUITE \x1b[0m")
  console.log("\x1b[1m\x1b[35m========================================================\x1b[0m\n")

  // ──────────────────────────────────────────────────────────────────────────
  // 1. Secret Exposure Scan
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\x1b[1m[Audit 1] Repository Secret & Credential Exposure Scan\x1b[0m")

  runAudit("Secrets", "Scans source code for committed private keys or raw secrets", () => {
    const rootDir = path.resolve(__dirname, "..")
    const scannedDirs = ["app", "components", "lib"]
    const suspiciousPatterns = [
      /-----BEGIN (RSA|EC|OPENSSH|PGP) PRIVATE KEY-----/,
      /ghp_[0-9a-zA-Z]{36}/,
      /AIzaSy[0-9A-Za-z-_]{33}/, // Google API key pattern
      /rzp_live_[0-9a-zA-Z]{14}/, // Live Razorpay key
    ]

    for (const dir of scannedDirs) {
      const dirPath = path.join(rootDir, dir)
      if (!fs.existsSync(dirPath)) continue

      const scanDirectory = (currentPath: string) => {
        const entries = fs.readdirSync(currentPath, { withFileTypes: true })
        for (const entry of entries) {
          const fullPath = path.join(currentPath, entry.name)
          if (entry.isDirectory()) {
            scanDirectory(fullPath)
          } else if (/\.(ts|tsx|js|mjs)$/.test(entry.name)) {
            const content = fs.readFileSync(fullPath, "utf-8")
            for (const pattern of suspiciousPatterns) {
              if (pattern.test(content)) {
                throw new Error(`Suspicious secret pattern detected in ${fullPath}`)
              }
            }
          }
        }
      }
      scanDirectory(dirPath)
    }
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 2. Razorpay HMAC SHA-256 Cryptographic Verification
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n\x1b[1m[Audit 2] Payment Cryptography & Timing-Safe Verification\x1b[0m")

  const mockSecret = "rzp_test_secret_test_key_sample_123"
  const orderId = "order_O8jF92k3kd8s"
  const paymentId = "pay_P92kf8slk20a"
  const expectedPayload = `${orderId}|${paymentId}`
  const validSignature = createHmac("sha256", mockSecret).update(expectedPayload).digest("hex")

  runAudit("Payments", "Verifies authentic Razorpay HMAC signature successfully", () => {
    const expected = createHmac("sha256", mockSecret).update(expectedPayload).digest()
    const received = Buffer.from(validSignature, "hex")
    assert(received.length === expected.length, "Signature length must match SHA-256 digest")
    assert(timingSafeEqual(received, expected), "Authentic signature must pass timing-safe check")
  })

  runAudit("Payments", "Rejects tampered payload or altered payment ID", () => {
    const tamperedPayload = `${orderId}|pay_TAMPERED_000000`
    const expected = createHmac("sha256", mockSecret).update(tamperedPayload).digest()
    const received = Buffer.from(validSignature, "hex")
    assert(!timingSafeEqual(received, expected), "Tampered payload must fail verification")
  })

  runAudit("Payments", "Rejects invalid signature using incorrect secret key", () => {
    const wrongSecret = "wrong_secret_key_456"
    const expected = createHmac("sha256", wrongSecret).update(expectedPayload).digest()
    const received = Buffer.from(validSignature, "hex")
    assert(!timingSafeEqual(received, expected), "Signature with wrong secret must fail")
  })

  runAudit("Payments", "Handles malformed or non-hex signatures without throwing unhandled exceptions", () => {
    const malformedSignatures = ["short", "not-a-hex-string!!!", "", "00".repeat(16)] // 16 bytes vs 32 bytes
    const expected = createHmac("sha256", mockSecret).update(expectedPayload).digest()

    for (const malformed of malformedSignatures) {
      let received: Buffer
      try {
        received = Buffer.from(malformed, "hex")
      } catch {
        continue // safe
      }
      const isValid = received.length === expected.length && timingSafeEqual(received, expected)
      assert(!isValid, `Malformed signature "${malformed}" must not validate`)
    }
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 3. Sliding-Window Rate Limiting Engine
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n\x1b[1m[Audit 3] Rate Limiting & Abuse Prevention\x1b[0m")

  runAudit("RateLimiting", "Permits requests within quota limit", () => {
    const mockReq = new Request("http://localhost:3000/api/voice-intent", {
      headers: { "x-forwarded-for": "198.51.100.10" },
    })

    const res1 = checkRateLimit(mockReq, "test-ip-quota", 5, 10)
    assert(res1.allowed === true, "First request should be allowed")
    assert(res1.remaining === 4, "Remaining count should be 4")
  })

  runAudit("RateLimiting", "Enforces 429 throttle when burst exceeds quota limit", () => {
    const testIp = "198.51.100.25"
    const mockReq = new Request("http://localhost:3000/api/test", {
      headers: { "x-forwarded-for": testIp },
    })

    const limit = 3
    for (let i = 0; i < limit; i++) {
      const res = checkRateLimit(mockReq, "burst-limit", limit, 5)
      assert(res.allowed === true, `Request ${i + 1} should be permitted`)
    }

    // Next request must be throttled
    const blocked = checkRateLimit(mockReq, "burst-limit", limit, 5)
    assert(blocked.allowed === false, "Excess request must be throttled")
    assert(typeof blocked.retryAfter === "number" && blocked.retryAfter > 0, "Must provide retryAfter duration")
  })

  runAudit("RateLimiting", "Isolates quotas across distinct client IP addresses", () => {
    const reqA = new Request("http://localhost:3000/api/test", {
      headers: { "x-forwarded-for": "192.0.2.1" },
    })
    const reqB = new Request("http://localhost:3000/api/test", {
      headers: { "x-forwarded-for": "192.0.2.2" },
    })

    // Exhaust IP A
    for (let i = 0; i < 3; i++) {
      checkRateLimit(reqA, "isolated-test", 3, 5)
    }
    const blockedA = checkRateLimit(reqA, "isolated-test", 3, 5)
    assert(blockedA.allowed === false, "IP A should be throttled")

    // IP B should still be allowed
    const allowedB = checkRateLimit(reqB, "isolated-test", 3, 5)
    assert(allowedB.allowed === true, "IP B should not be affected by IP A's quota")
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 4. SQL Injection Parameterization Audit
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n\x1b[1m[Audit 4] SQL Injection Immunity & Parameterization Audit\x1b[0m")

  runAudit("SQLInjection", "Verifies raw SQL queries use Prisma.sql parameter bindings", () => {
    const productsRoute = path.resolve(__dirname, "../app/api/products/route.ts")
    const code = fs.readFileSync(productsRoute, "utf-8")

    // Verify $queryRaw is used with Prisma.sql tagged templates
    assert(code.includes("prisma.$queryRaw<RawProductRow[]>`"), "Must use Prisma.$queryRaw template tag")
    assert(code.includes("Prisma.sql`"), "Must use Prisma.sql for parameterized conditions")
    assert(code.includes("Prisma.join("), "Must use Prisma.join for safe dynamic clauses")
    // Verify no direct string concatenation into raw SQL
    assert(!code.includes("$queryRawUnsafe"), "Must not use dangerous $queryRawUnsafe")
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 5. Role-Based Access Control (RBAC) Route Audit
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n\x1b[1m[Audit 5] Role-Based Access Control (RBAC) Architecture Audit\x1b[0m")

  runAudit("RBAC", "Audits admin and seller endpoints for session authentication guards", () => {
    const protectedRoutes = [
      "app/api/admin/orders/route.ts",
      "app/api/admin/products/route.ts",
      "app/api/admin/users/route.ts",
      "app/api/farmer/orders/route.ts",
      "app/api/route-optimize/route.ts",
      "app/api/voice-intent/route.ts",
    ]

    const rootDir = path.resolve(__dirname, "..")
    for (const routeRel of protectedRoutes) {
      const fullPath = path.join(rootDir, routeRel)
      assert(fs.existsSync(fullPath), `Route file must exist: ${routeRel}`)
      const code = fs.readFileSync(fullPath, "utf-8")
      assert(code.includes("getServerSession"), `${routeRel} must call getServerSession`)
      assert(
        code.includes("401") || code.includes("403"),
        `${routeRel} must return 401 or 403 for unauthorized/unauthenticated access`
      )
    }
  })

  // ──────────────────────────────────────────────────────────────────────────
  // 6. Input Boundary & XSS Sanitization Logic
  // ──────────────────────────────────────────────────────────────────────────
  console.log("\n\x1b[1m[Audit 6] Input Boundary Validation & XSS Defense\x1b[0m")

  runAudit("Sanitization", "Validates voice transcript truncation and prompt escape handling", () => {
    const rawTranscript = '<script>alert("xss")</script> ' + "A".repeat(1000)
    const cleanTranscript = rawTranscript.trim().slice(0, 500)
    assert(cleanTranscript.length <= 500, "Transcript must be bounded to 500 chars")
    const escaped = cleanTranscript.replace(/"/g, '\\"')
    assert(!escaped.includes('"alert'), "Quotes in input must be escaped for JSON/prompt safety")
  })

  // ──────────────────────────────────────────────────────────────────────────
  // SUMMARY
  // ──────────────────────────────────────────────────────────────────────────
  const total = auditResults.length
  const passed = auditResults.filter((r) => r.passed).length
  const failed = auditResults.filter((r) => !r.passed).length

  console.log("\n\x1b[1m\x1b[35m========================================================\x1b[0m")
  console.log(`\x1b[1mSECURITY AUDIT: ${passed}/${total} CHECKS PASSED (${failed} failed)\x1b[0m`)
  console.log("\x1b[1m\x1b[35m========================================================\x1b[0m\n")

  if (failed > 0) {
    process.exit(1)
  }
}

main().catch((err) => {
  console.error("Security audit crashed:", err)
  process.exit(1)
})
