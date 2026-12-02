const WEAK_SECRET_PATTERNS = [
  /your-/i,
  /YOUR_/i,
  /placeholder/i,
  /changeme/i,
  /example/i,
  /secret-here/i,
  /replace-/i,
  /<[^>]+>/,
]

let warnedInDev = false

export interface AuthSecretCheck {
  valid: boolean
  reason?: "missing" | "too_short" | "placeholder"
  secret?: string
}

export function validateAuthSecret(rawSecret = process.env.NEXTAUTH_SECRET): AuthSecretCheck {
  const trimmed = rawSecret?.trim() || ""
  if (!trimmed) {
    return { valid: false, reason: "missing" }
  }
  if (trimmed.length < 32) {
    return { valid: false, reason: "too_short" }
  }
  if (WEAK_SECRET_PATTERNS.some((re) => re.test(trimmed))) {
    return { valid: false, reason: "placeholder" }
  }
  return { valid: true, secret: trimmed }
}

/**
 * Ensures production server startup fails safely when NEXTAUTH_SECRET is missing,
 * shorter than 32 characters, or contains a template/placeholder string.
 * Never logs the secret value itself.
 */
export function assertProductionAuthSecret(): void {
  const isBuildPhase = process.env.NEXT_PHASE === "phase-production-build"
  if (isBuildPhase) return

  const check = validateAuthSecret()
  if (check.valid) return

  const guidance =
    `NEXTAUTH_SECRET is invalid (${check.reason}). ` +
    `Generate a secure secret with: openssl rand -base64 32`

  if (process.env.NODE_ENV === "production") {
    throw new Error(`[AuthSecurity] Refusing production startup: ${guidance}`)
  }

  if (!warnedInDev) {
    warnedInDev = true
    console.warn(`[AuthSecurity] Development warning: ${guidance}`)
  }
}

export function getAuthSecret(): string | undefined {
  assertProductionAuthSecret()
  return process.env.NEXTAUTH_SECRET
}
