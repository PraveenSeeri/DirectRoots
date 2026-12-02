export type FarmerAvailability = "AVAILABLE" | "TEMPORARILY_AWAY" | "NOT_ACCEPTING_ORDERS"

const TAG_REGEX = /\[AVAILABILITY:(AVAILABLE|TEMPORARILY_AWAY|NOT_ACCEPTING_ORDERS)\]/i

/**
 * Extracts farmer availability status from their profile bio metadata.
 * Defaults to "AVAILABLE" if not explicitly specified.
 */
export function parseFarmerAvailability(bio: string | null | undefined): FarmerAvailability {
  if (!bio) return "AVAILABLE"
  const match = bio.match(TAG_REGEX)
  if (!match) return "AVAILABLE"
  const val = match[1].toUpperCase()
  if (val === "TEMPORARILY_AWAY") return "TEMPORARILY_AWAY"
  if (val === "NOT_ACCEPTING_ORDERS") return "NOT_ACCEPTING_ORDERS"
  return "AVAILABLE"
}

/**
 * Cleans the availability tag from the public bio text so customers see a clean bio.
 */
export function cleanFarmerBio(bio: string | null | undefined): string {
  if (!bio) return ""
  return bio.replace(TAG_REGEX, "").trim()
}

/**
 * Encodes the chosen availability status into the user's bio field.
 */
export function encodeFarmerAvailabilityIntoBio(bio: string | null | undefined, status: FarmerAvailability): string {
  const clean = cleanFarmerBio(bio)
  return clean ? `${clean} [AVAILABILITY:${status}]` : `[AVAILABILITY:${status}]`
}

export const AVAILABILITY_LABELS: Record<FarmerAvailability, { label: string; description: string; badgeClass: string }> = {
  AVAILABLE: {
    label: "Available",
    description: "Accepting new orders normally.",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
  },
  TEMPORARILY_AWAY: {
    label: "Temporarily Away",
    description: "Accepting orders, but deliveries may experience delays.",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
  },
  NOT_ACCEPTING_ORDERS: {
    label: "Not Accepting Orders",
    description: "Storefront visible for browsing, but new orders are currently paused.",
    badgeClass: "bg-rose-50 text-rose-800 border-rose-200",
  },
}
