export const UNCONFIRMED_DEFAULT_LAT = 17.91331
export const UNCONFIRMED_DEFAULT_LNG = 77.53011

export interface LocationUser {
  lat?: number | null
  lng?: number | null
}

/**
 * Returns true if the user has a confirmed GPS or pin location on the map.
 * Returns false if lat/lng is null, undefined, or matches the old registration default (17.91331, 77.53011).
 */
export function hasConfirmedLocation(user?: LocationUser | null): boolean {
  if (!user || user.lat === null || user.lat === undefined || user.lng === null || user.lng === undefined) {
    return false
  }

  // Check if coordinates match the old unconfirmed registration default
  const isOldDefault =
    Math.abs(user.lat - UNCONFIRMED_DEFAULT_LAT) < 0.0001 &&
    Math.abs(user.lng - UNCONFIRMED_DEFAULT_LNG) < 0.0001

  if (isOldDefault) {
    return false
  }

  // Validate range: lat -90..90 and lng -180..180
  if (user.lat < -90 || user.lat > 90 || user.lng < -180 || user.lng > 180) {
    return false
  }

  return true
}

// ─────────────────────────────────────────────────────────────────────────────
// Authoritative Allowlist for Public Producer Location Anonymization
// Excludes exact street, door/plot numbers, and PIN codes.
// Resolves safely to Taluk / District / State level.
// ─────────────────────────────────────────────────────────────────────────────

export const KARNATAKA_DISTRICTS: readonly string[] = [
  "Bagalkote", "Ballari", "Belagavi", "Bengaluru Rural", "Bengaluru Urban",
  "Bidar", "Chamarajanagar", "Chikkaballapura", "Chikkamagaluru", "Chitradurga",
  "Dakshina Kannada", "Davanagere", "Dharwad", "Gadag", "Hassan", "Haveri",
  "Kalaburagi", "Kodagu", "Kolar", "Koppal", "Mandya", "Mysuru", "Raichur",
  "Ramanagara", "Shivamogga", "Tumakuru", "Udupi", "Uttara Kannada",
  "Vijayanagara", "Vijayapura", "Yadgir"
]

export const REGIONAL_TALUKS: readonly string[] = [
  "Aurad", "Basavakalyan", "Bhalki", "Bidar", "Chitguppa", "Hulsoor", "Humnabad", "Kamalnagar",
  "Sedam", "Chincholi", "Aland", "Afzalpur", "Jewargi", "Shahabad"
]

/**
 * Returns an allowlisted, safe public location string (e.g. "Bidar District, Karnataka").
 * Never exposes street names, house numbers, or exact coordinates.
 * Falls back to "Karnataka, India" if no allowlisted district/taluk is positively matched.
 */
export function getPublicAnonymizedLocation(addressText?: string | null): string {
  if (!addressText || !addressText.trim()) {
    return "Karnataka, India"
  }

  const normalized = addressText.toLowerCase()

  // 1. Check for specific regional taluks
  for (const taluk of REGIONAL_TALUKS) {
    const regex = new RegExp(`\\b${taluk.toLowerCase()}\\b`, "i")
    if (regex.test(normalized)) {
      // Find matching district if also present, default to Bidar or Kalaburagi for regional taluks
      for (const district of KARNATAKA_DISTRICTS) {
        if (new RegExp(`\\b${district.toLowerCase()}\\b`, "i").test(normalized)) {
          return `${taluk} Taluk, ${district} District, Karnataka`
        }
      }
      return `${taluk} Taluk, Bidar District, Karnataka`
    }
  }

  // 2. Check for allowlisted Karnataka districts
  for (const district of KARNATAKA_DISTRICTS) {
    const regex = new RegExp(`\\b${district.toLowerCase()}\\b`, "i")
    if (regex.test(normalized)) {
      return `${district} District, Karnataka`
    }
  }

  // 3. Fallback when address cannot be safely mapped to allowlist
  return "Karnataka, India"
}
