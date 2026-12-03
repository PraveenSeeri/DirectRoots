export type PendingShoppingAction = {
  type: "ADD_TO_CART" | "BUY_NOW" | "WISHLIST"
  productId: number
  quantity: number
  returnTo: string
  createdAt: number
}

const STORAGE_KEY = "dr_pending_shopping_action"
const MAX_AGE_MS = 30 * 60 * 1000 // 30 minutes

export function savePendingShoppingAction(
  action: Omit<PendingShoppingAction, "createdAt">
): void {
  if (typeof window === "undefined") return
  try {
    const payload: PendingShoppingAction = {
      ...action,
      createdAt: Date.now(),
    }
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload))
  } catch {
    // Ignore storage quota errors
  }
}

export function consumePendingShoppingAction(): PendingShoppingAction | null {
  if (typeof window === "undefined") return null
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY)
    if (!raw) return null
    sessionStorage.removeItem(STORAGE_KEY)
    const parsed = JSON.parse(raw) as PendingShoppingAction
    if (!parsed || typeof parsed.productId !== "number") return null
    if (Date.now() - (parsed.createdAt || 0) > MAX_AGE_MS) return null
    return parsed
  } catch {
    return null
  }
}

export function sanitizeCallbackUrl(raw: string | null | undefined, fallback = "/marketplace"): string {
  if (!raw) return fallback
  const trimmed = raw.trim()
  if (!trimmed.startsWith("/") || trimmed.startsWith("//")) return fallback
  if (trimmed.startsWith("/login") || trimmed.startsWith("/register")) return fallback
  return trimmed
}

export function redirectToLoginForShopping(returnTo: string): void {
  if (typeof window === "undefined") return
  const safeTarget = sanitizeCallbackUrl(returnTo, "/marketplace")
  const params = new URLSearchParams({
    reason: "shopping",
    callbackUrl: safeTarget,
  })
  window.location.href = `/login?${params.toString()}`
}
