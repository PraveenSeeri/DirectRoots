import { NextResponse } from "next/server"
import { getServerSession } from "next-auth"
import { Prisma } from "@prisma/client"
import { z } from "zod"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"
import { getPublicAnonymizedLocation, hasConfirmedLocation } from "@/lib/location"

export const MAX_HYPERLOCAL_RADIUS_KM = 50.0

export const CUSTOMER_META_TYPES = {
  PREFERENCES: "customer-preferences",
  ADDRESS: "customer-address",
  BUDGET: "customer-budget",
  RECENTLY_VIEWED: "customer-recently-viewed",
} as const

export interface SavedAddress {
  id: number
  label: string
  fullName: string
  phone: string
  houseBuilding: string
  street: string
  area: string
  city: string
  taluk: string
  district: string
  state: string
  pinCode: string
  deliveryInstructions: string
  lat: number | null
  lng: number | null
  isDefault: boolean
  formattedAddress: string
  updatedAt: string
}

export interface CustomerPreferences {
  phone: string
  preferredLanguage: "en" | "kn"
  notifyOrderUpdates: boolean
  notifyPriceDrops: boolean
  notifyBackInStock: boolean
  defaultDeliveryMode: "HOME_DELIVERY" | "PICKUP_POINT"
  dietaryPreference: string
}

export interface CustomerBudgetConfig {
  weeklyLimit: number
  monthlyLimit: number
  alertThresholdPct: number
}

export const savedAddressInputSchema = z.object({
  id: z.number().int().positive().optional(),
  label: z.string().trim().min(1, "Address label is required").max(40),
  fullName: z.string().trim().min(2, "Full name must be at least 2 characters").max(80),
  phone: z
    .string()
    .trim()
    .regex(/^[6-9]\d{9}$/, "Enter a valid 10-digit Indian mobile number"),
  houseBuilding: z.string().trim().min(1, "House / Building is required").max(120),
  street: z.string().trim().min(2, "Street / Road is required").max(120),
  area: z.string().trim().min(2, "Area / Locality is required").max(120),
  city: z.string().trim().min(2, "City / Town / Village is required").max(80),
  taluk: z.string().trim().max(80).default(""),
  district: z.string().trim().min(2, "District is required").max(80),
  state: z.string().trim().min(2, "State is required").max(60).default("Karnataka"),
  pinCode: z.string().trim().regex(/^\d{6}$/, "PIN code must be exactly 6 digits"),
  deliveryInstructions: z.string().trim().max(240).default(""),
  lat: z.number().min(-90).max(90).nullable().optional(),
  lng: z.number().min(-180).max(180).nullable().optional(),
  isDefault: z.boolean().optional().default(false),
})

export const customerPreferencesSchema = z.object({
  phone: z
    .string()
    .trim()
    .refine((val) => val === "" || /^[6-9]\d{9}$/.test(val), "Enter a valid 10-digit mobile number or leave empty")
    .default(""),
  preferredLanguage: z.enum(["en", "kn"]).default("en"),
  notifyOrderUpdates: z.boolean().default(true),
  notifyPriceDrops: z.boolean().default(true),
  notifyBackInStock: z.boolean().default(true),
  defaultDeliveryMode: z.enum(["HOME_DELIVERY", "PICKUP_POINT"]).default("HOME_DELIVERY"),
  dietaryPreference: z.string().trim().max(60).default("All Fresh Produce"),
})

export const customerBudgetSchema = z.object({
  weeklyLimit: z.number().min(100, "Weekly budget must be at least ₹100").max(250000),
  monthlyLimit: z.number().min(200, "Monthly budget must be at least ₹200").max(1000000),
  alertThresholdPct: z.number().int().min(50).max(100).default(80),
})

export const DEFAULT_PREFERENCES: CustomerPreferences = {
  phone: "",
  preferredLanguage: "en",
  notifyOrderUpdates: true,
  notifyPriceDrops: true,
  notifyBackInStock: true,
  defaultDeliveryMode: "HOME_DELIVERY",
  dietaryPreference: "All Fresh Produce",
}

export const DEFAULT_BUDGET: CustomerBudgetConfig = {
  weeklyLimit: 2000,
  monthlyLimit: 8000,
  alertThresholdPct: 80,
}

export async function requireCustomerSession(): Promise<
  | {
      userId: number
      role: "CUSTOMER"
      email: string
      name: string
      errorResponse?: never
    }
  | {
      userId?: never
      role?: never
      email?: never
      name?: never
      errorResponse: NextResponse
    }
> {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) {
    return {
      errorResponse: NextResponse.json({ error: "Please sign in as a customer to continue." }, { status: 401 }),
    }
  }

  const userId = Number.parseInt(session.user.id, 10)
  if (!Number.isInteger(userId) || userId <= 0) {
    return {
      errorResponse: NextResponse.json({ error: "Invalid user session." }, { status: 401 }),
    }
  }

  const dbUser = await prisma.user.findUnique({
    where: { id: userId },
    select: { id: true, role: true, email: true, name: true },
  })

  if (!dbUser) {
    return {
      errorResponse: NextResponse.json({ error: "Account not found." }, { status: 401 }),
    }
  }

  if (dbUser.role !== "CUSTOMER") {
    return {
      errorResponse: NextResponse.json(
        { error: "Forbidden: This endpoint is strictly restricted to customer accounts." },
        { status: 403 }
      ),
    }
  }

  return {
    userId: dbUser.id,
    role: "CUSTOMER",
    email: dbUser.email,
    name: dbUser.name,
  }
}

export function calculateDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const R = 6371
  const dLat = ((lat2 - lat1) * Math.PI) / 180
  const dLng = ((lng2 - lng1) * Math.PI) / 180
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLng / 2) ** 2
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a))
  return Math.round(R * c * 10) / 10
}

export function formatStructuredAddress(addr: Omit<SavedAddress, "id" | "formattedAddress" | "updatedAt">): string {
  const parts = [
    addr.houseBuilding,
    addr.street,
    addr.area,
    addr.city,
    addr.taluk ? `${addr.taluk} Taluk` : "",
    addr.district ? `${addr.district} District` : "",
    `${addr.state} - ${addr.pinCode}`,
  ].filter(Boolean)
  return parts.join(", ")
}

export async function getCustomerAddresses(userId: number): Promise<SavedAddress[]> {
  const records = await prisma.innovationRecord.findMany({
    where: { userId, type: CUSTOMER_META_TYPES.ADDRESS },
    orderBy: [{ updatedAt: "desc" }, { id: "desc" }],
  })

  const parsed: SavedAddress[] = []
  for (const r of records) {
    if (!r.payload || typeof r.payload !== "object" || Array.isArray(r.payload)) continue
    const p = r.payload as Record<string, unknown>
    const base = {
      label: typeof p.label === "string" ? p.label : r.title,
      fullName: typeof p.fullName === "string" ? p.fullName : "",
      phone: typeof p.phone === "string" ? p.phone : "",
      houseBuilding: typeof p.houseBuilding === "string" ? p.houseBuilding : "",
      street: typeof p.street === "string" ? p.street : "",
      area: typeof p.area === "string" ? p.area : "",
      city: typeof p.city === "string" ? p.city : "",
      taluk: typeof p.taluk === "string" ? p.taluk : "",
      district: typeof p.district === "string" ? p.district : "",
      state: typeof p.state === "string" ? p.state : "Karnataka",
      pinCode: typeof p.pinCode === "string" ? p.pinCode : "",
      deliveryInstructions: typeof p.deliveryInstructions === "string" ? p.deliveryInstructions : "",
      lat: typeof p.lat === "number" && Number.isFinite(p.lat) ? p.lat : null,
      lng: typeof p.lng === "number" && Number.isFinite(p.lng) ? p.lng : null,
      isDefault: Boolean(p.isDefault),
    }
    parsed.push({
      id: r.id,
      ...base,
      formattedAddress:
        typeof p.formattedAddress === "string" && p.formattedAddress.trim()
          ? p.formattedAddress
          : formatStructuredAddress(base),
      updatedAt: r.updatedAt.toISOString(),
    })
  }
  return parsed.sort((a, b) => Number(b.isDefault) - Number(a.isDefault))
}

export async function getCustomerPreferences(userId: number): Promise<CustomerPreferences> {
  const record = await prisma.innovationRecord.findFirst({
    where: { userId, type: CUSTOMER_META_TYPES.PREFERENCES },
    orderBy: { updatedAt: "desc" },
  })
  if (!record || !record.payload || typeof record.payload !== "object" || Array.isArray(record.payload)) {
    return DEFAULT_PREFERENCES
  }
  const parsed = customerPreferencesSchema.safeParse(record.payload)
  return parsed.success ? parsed.data : DEFAULT_PREFERENCES
}

export async function saveCustomerPreferences(
  userId: number,
  prefs: CustomerPreferences
): Promise<CustomerPreferences> {
  const existing = await prisma.innovationRecord.findFirst({
    where: { userId, type: CUSTOMER_META_TYPES.PREFERENCES },
    orderBy: { id: "asc" },
  })
  const payload = prefs as unknown as Prisma.InputJsonValue
  if (existing) {
    await prisma.innovationRecord.update({
      where: { id: existing.id },
      data: { title: "Customer Preferences", payload },
    })
  } else {
    await prisma.innovationRecord.create({
      data: { userId, type: CUSTOMER_META_TYPES.PREFERENCES, title: "Customer Preferences", payload },
    })
  }
  return prefs
}

export async function getCustomerBudgetConfig(userId: number): Promise<CustomerBudgetConfig> {
  const record = await prisma.innovationRecord.findFirst({
    where: { userId, type: CUSTOMER_META_TYPES.BUDGET },
    orderBy: { updatedAt: "desc" },
  })
  if (!record || !record.payload || typeof record.payload !== "object" || Array.isArray(record.payload)) {
    return DEFAULT_BUDGET
  }
  const parsed = customerBudgetSchema.safeParse(record.payload)
  return parsed.success ? parsed.data : DEFAULT_BUDGET
}

export async function saveCustomerBudgetConfig(
  userId: number,
  config: CustomerBudgetConfig
): Promise<CustomerBudgetConfig> {
  const existing = await prisma.innovationRecord.findFirst({
    where: { userId, type: CUSTOMER_META_TYPES.BUDGET },
    orderBy: { id: "asc" },
  })
  const payload = config as unknown as Prisma.InputJsonValue
  if (existing) {
    await prisma.innovationRecord.update({
      where: { id: existing.id },
      data: { title: "Grocery Budget Config", payload },
    })
  } else {
    await prisma.innovationRecord.create({
      data: { userId, type: CUSTOMER_META_TYPES.BUDGET, title: "Grocery Budget Config", payload },
    })
  }
  return config
}

export async function getRecentlyViewedProductIds(userId: number): Promise<number[]> {
  const record = await prisma.innovationRecord.findFirst({
    where: { userId, type: CUSTOMER_META_TYPES.RECENTLY_VIEWED },
    orderBy: { updatedAt: "desc" },
  })
  if (!record || !record.payload || typeof record.payload !== "object" || Array.isArray(record.payload)) {
    return []
  }
  const rawIds = (record.payload as Record<string, unknown>).productIds
  if (!Array.isArray(rawIds)) return []
  return rawIds.map((v) => Number(v)).filter((n) => Number.isInteger(n) && n > 0).slice(0, 12)
}

export async function recordRecentlyViewedProduct(userId: number, productId: number): Promise<number[]> {
  const current = await getRecentlyViewedProductIds(userId)
  const next = [productId, ...current.filter((id) => id !== productId)].slice(0, 12)
  const existing = await prisma.innovationRecord.findFirst({
    where: { userId, type: CUSTOMER_META_TYPES.RECENTLY_VIEWED },
    orderBy: { id: "asc" },
  })
  const payload = { productIds: next } as unknown as Prisma.InputJsonValue
  if (existing) {
    await prisma.innovationRecord.update({
      where: { id: existing.id },
      data: { title: "Recently Viewed Products", payload },
    })
  } else {
    await prisma.innovationRecord.create({
      data: { userId, type: CUSTOMER_META_TYPES.RECENTLY_VIEWED, title: "Recently Viewed Products", payload },
    })
  }
  return next
}

export type PublicProductFarmer = {
  id: number
  name: string
  farmName: string | null
  bio: string | null
  profileImage: string | null
  emailVerified: Date | null
  address: string | null
  lat: number | null
  lng: number | null
}

export function serializeCustomerProduct(
  product: {
    id: number
    farmerId: number
    name: string
    description: string | null
    price: number
    stock: number
    imageUrl: string | null
    category: string
    unit: string
    harvestDate: Date | null
    isOrganic: boolean
    isHandmade: boolean
    craftType: string | null
    createdAt: Date
    updatedAt: Date
    farmer: PublicProductFarmer
  },
  customerCoords: { lat: number; lng: number } | null,
  rating = 0,
  reviewCount = 0
) {
  let distanceKm: number | null = null
  if (
    customerCoords &&
    product.farmer.lat !== null &&
    product.farmer.lng !== null &&
    hasConfirmedLocation({ lat: product.farmer.lat, lng: product.farmer.lng })
  ) {
    distanceKm = calculateDistanceKm(customerCoords.lat, customerCoords.lng, product.farmer.lat, product.farmer.lng)
  }

  return {
    id: product.id,
    farmerId: product.farmerId,
    name: product.name,
    description: product.description,
    price: product.price,
    stock: product.stock,
    imageUrl: product.imageUrl,
    category: product.category,
    unit: product.unit,
    harvestDate: product.harvestDate,
    isOrganic: product.isOrganic,
    isHandmade: product.isHandmade,
    craftType: product.craftType,
    createdAt: product.createdAt,
    updatedAt: product.updatedAt,
    distanceKm,
    withinDeliveryRadius: distanceKm === null ? true : distanceKm <= MAX_HYPERLOCAL_RADIUS_KM,
    rating: Math.round(rating * 10) / 10,
    reviewCount,
    farmer: {
      id: product.farmer.id,
      name: product.farmer.farmName || product.farmer.name,
      farmName: product.farmer.farmName,
      bio: product.farmer.bio,
      profileImage: product.farmer.profileImage,
      verifiedSeller: product.farmer.emailVerified !== null,
      location: getPublicAnonymizedLocation(product.farmer.address),
    },
  }
}

export function normalizeComparisonUnit(unitRaw: string, price: number): {
  unitGroup: "weight" | "volume" | "count"
  baseUnitLabel: string
  normalizedPrice: number
  convertible: boolean
} {
  const unit = unitRaw.trim().toLowerCase()

  // Extract optional leading multiplier like "500 g", "250ml", "5 kg"
  const qtyMatch = unit.match(/^(\d+(?:\.\d+)?)\s*([a-z]+)$/)
  const qty = qtyMatch ? Number.parseFloat(qtyMatch[1]) : 1
  const suffix = qtyMatch ? qtyMatch[2] : unit

  if (qty <= 0 || !Number.isFinite(qty)) {
    return { unitGroup: "count", baseUnitLabel: unitRaw, normalizedPrice: price, convertible: false }
  }

  if (["kg", "kgs", "kilogram", "kilograms", "kilo"].includes(suffix)) {
    return {
      unitGroup: "weight",
      baseUnitLabel: "kg",
      normalizedPrice: Math.round((price / qty) * 100) / 100,
      convertible: true,
    }
  }
  if (["g", "gm", "gms", "gram", "grams"].includes(suffix)) {
    const kgEquivalent = qty === 1 && unit === suffix ? 1 : qty / 1000
    // If bare "gram" / "g" without quantity prefix, treat carefully as non-pack or per 1000g
    if (qty === 1 && !qtyMatch) {
      return {
        unitGroup: "weight",
        baseUnitLabel: "kg",
        normalizedPrice: Math.round(price * 1000 * 100) / 100,
        convertible: true,
      }
    }
    return {
      unitGroup: "weight",
      baseUnitLabel: "kg",
      normalizedPrice: Math.round((price / kgEquivalent) * 100) / 100,
      convertible: true,
    }
  }
  if (["quintal", "qtl"].includes(suffix)) {
    return {
      unitGroup: "weight",
      baseUnitLabel: "kg",
      normalizedPrice: Math.round((price / (qty * 100)) * 100) / 100,
      convertible: true,
    }
  }

  if (["l", "lt", "ltr", "litre", "liter", "litres", "liters"].includes(suffix)) {
    return {
      unitGroup: "volume",
      baseUnitLabel: "litre",
      normalizedPrice: Math.round((price / qty) * 100) / 100,
      convertible: true,
    }
  }
  if (["ml", "millilitre", "milliliter"].includes(suffix)) {
    const litreEquiv = qty === 1 && !qtyMatch ? 0.001 : qty / 1000
    return {
      unitGroup: "volume",
      baseUnitLabel: "litre",
      normalizedPrice: Math.round((price / litreEquiv) * 100) / 100,
      convertible: true,
    }
  }

  return {
    unitGroup: "count",
    baseUnitLabel: unitRaw,
    normalizedPrice: Math.round(price * 100) / 100,
    convertible: false,
  }
}

export async function getProductRatingMap(productIds: number[]): Promise<Map<number, { avg: number; count: number }>> {
  const map = new Map<number, { avg: number; count: number }>()
  if (productIds.length === 0) return map

  const rows = await prisma.productReview.groupBy({
    by: ["productId"],
    where: { productId: { in: productIds }, isArchived: false },
    _avg: { rating: true },
    _count: { _all: true },
  })
  for (const row of rows) {
    map.set(row.productId, {
      avg: row._avg?.rating ? Number(row._avg.rating) : 0,
      count: row._count?._all ?? 0,
    })
  }
  return map
}
