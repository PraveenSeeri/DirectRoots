/**
 * Centralized frontend image resolver & category-specific fallback mapping.
 * Ensures accurate product-to-image matching using verified local assets
 * without mutating database records.
 */

export interface ProductImageInput {
  id?: number | string | null
  name?: string | null
  category?: string | null
  imageUrl?: string | null
}

const CATEGORY_FALLBACKS: Record<string, string> = {
  vegetables: "/images/fallbacks/vegetables.svg",
  fruits: "/images/fallbacks/fruits.svg",
  "grains & pulses": "/images/fallbacks/grains-pulses.svg",
  grains: "/images/fallbacks/grains-pulses.svg",
  pulses: "/images/fallbacks/grains-pulses.svg",
  dairy: "/images/fallbacks/dairy.svg",
  "spices & herbs": "/images/fallbacks/spices-herbs.svg",
  spices: "/images/fallbacks/spices-herbs.svg",
  handlooms: "/images/fallbacks/handlooms.svg",
  handicrafts: "/images/fallbacks/handicrafts.svg",
  "handmade crafts": "/images/fallbacks/handicrafts.svg",
  "village products": "/images/fallbacks/village-products.svg",
}

/**
 * Verified local asset overrides for products whose DB URLs were missing,
 * placeholder, duplicated across unrelated categories, or mismatched.
 */
const VERIFIED_LOCAL_PRODUCT_IMAGES_BY_ID: Record<number, string> = {
  9: "/images/products/red-onion.jpg",
  10: "/images/products/potato.jpg",
  11: "/images/products/brinjal.jpg",
  13: "/images/products/capsicum.jpg",
  15: "/images/products/beetroot.jpg",
  16: "/images/products/cabbage.jpg",
  18: "/images/products/spinach.jpg",
  19: "/images/fallbacks/vegetables.svg", // Fresh Methi (previously reused noodle/dal photo)
  22: "/images/products/alphonso-mango.jpg",
  23: "/images/products/banana.jpg",
  24: "/images/products/papaya.jpg",
  26: "/images/products/pomegranate.jpg",
  28: "/images/products/watermelon.jpg",
  29: "/images/products/lemon.jpg",
  32: "/images/fallbacks/grains-pulses.svg", // Finger Millet (Ragi) - local ragi.jpg was broccoli!
  33: "/images/products/rice.jpg",
  34: "/images/products/wheat.jpg",
  35: "/images/fallbacks/grains-pulses.svg", // Toor Dal (previously reused noodle/methi photo)
  36: "/images/fallbacks/grains-pulses.svg", // Chana Dal (previously reused noodle/methi photo)
  37: "/images/fallbacks/grains-pulses.svg", // Moong Dal (previously reused noodle/methi photo)
  38: "/images/products/cow-milk.jpg",
  39: "/images/products/curd.jpg",
  40: "/images/products/butter.jpg",
  42: "/images/products/red-chilli.jpg",
  43: "/images/products/turmeric.jpg",
  45: "/images/fallbacks/spices-herbs.svg", // Cumin Seeds (previously shared chilli bowl photo)
  46: "/images/fallbacks/handicrafts.svg", // Bidriware Decorative Bowl (shared ceramic planter)
  47: "/images/fallbacks/handicrafts.svg", // Bidriware Floral Vase (shared ceramic planter)
  48: "/images/products/terracotta-pot.jpg", // Terracotta Herb Planter
  88: "/images/fallbacks/grains-pulses.svg", // Tur Dal (previously showed rice)
  93: "/images/products/rice.jpg",
  95: "/images/products/red-chilli.jpg", // Dry Red Chili (previously showed turmeric!)
  96: "/images/fallbacks/grains-pulses.svg", // Traditional Poha (previously showed spice bowls!)
  98: "/images/products/bilona-ghee.jpg", // Bilona A2 Gir Cow Ghee (verified Wikimedia Desi_ghee.JPG; desi-ghee.jpg was fried chicken!)
  99: "/images/products/paneer.jpg", // Fresh Malai Paneer (previously showed milk bottle!)
  100: "/images/products/spinach.jpg",
  101: "/images/products/cow-milk.jpg",
  104: "/images/products/capsicum.jpg",
  106: "/images/products/sweet-corn.jpg",
  111: "/images/fallbacks/handicrafts.svg", // Bidri-Style Inlaid Brass Keychain (was generic /placeholder.svg)
}

export function getCategoryFallbackImage(category?: string | null): string {
  const key = (category || "").trim().toLowerCase()
  return CATEGORY_FALLBACKS[key] || "/images/fallbacks/village-products.svg"
}

export function resolveProductImage(product?: ProductImageInput | null): string {
  if (!product) return "/images/fallbacks/village-products.svg"

  const numId = typeof product.id === "number" ? product.id : Number(product.id)
  if (Number.isFinite(numId) && VERIFIED_LOCAL_PRODUCT_IMAGES_BY_ID[numId]) {
    return VERIFIED_LOCAL_PRODUCT_IMAGES_BY_ID[numId]
  }

  const raw = (product.imageUrl || "").trim()
  if (!raw || raw === "/placeholder.svg" || raw === "/placeholder.jpg") {
    return getCategoryFallbackImage(product.category)
  }

  return raw
}

export function resolveProducerAvatar(producer?: {
  profileImage?: string | null
  role?: string | null
} | null): string {
  const raw = (producer?.profileImage || "").trim()
  if (raw && !raw.includes("photo-1507003211169-0a1dd7228f2d")) return raw
  return producer?.role === "ARTISAN"
    ? "/images/fallbacks/producer-artisan.svg"
    : "/images/fallbacks/producer-farmer.svg"
}
