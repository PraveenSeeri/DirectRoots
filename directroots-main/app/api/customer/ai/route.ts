import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { checkRateLimit } from "@/lib/rate-limit"
import { hasConfirmedLocation } from "@/lib/location"
import {
  MAX_HYPERLOCAL_RADIUS_KM,
  getCustomerAddresses,
  getProductRatingMap,
  requireCustomerSession,
  serializeCustomerProduct,
} from "@/lib/customer-data"

const aiRequestSchema = z.object({
  mode: z.enum(["assistant", "recipe", "voice"]),
  prompt: z.string().trim().min(1, "Enter a prompt or dish name.").max(1000),
  budget: z.number().positive().max(100000).optional(),
  servings: z.number().int().min(1).max(50).optional(),
  organicOnly: z.boolean().optional(),
  nearbyOnly: z.boolean().optional(),
  language: z.enum(["en", "kn"]).optional().default("en"),
  dietaryNotes: z.string().trim().max(300).optional().default(""),
})

const KANNADA_FOOD_MAP: Array<[RegExp, string[]]> = [
  [/ಟೊಮೇಟೊ|ಟೊಮೆಟೊ|tomato/i, ["tomato", "tomatoes"]],
  [/ಈರುಳ್ಳಿ|onion/i, ["onion", "onions"]],
  [/ಆಲೂಗಡ್ಡೆ|potato/i, ["potato", "potatoes"]],
  [/ತರಕಾರಿ|vegetable/i, ["Vegetables"]],
  [/ಹಣ್ಣು|fruit/i, ["Fruits"]],
  [/ಸೊಪ್ಪು|leafy|spinach|coriander|palak/i, ["spinach", "palak", "coriander", "methi", "greens"]],
  [/ಬೇಳೆ|dal|pulses|lentil/i, ["dal", "lentil", "gram", "Grains & Pulses"]],
  [/ಅಕ್ಕಿ|rice|pulao|biryani/i, ["rice", "sona masoori", "basmati", "Grains & Pulses"]],
  [/ಹಾಲು|ಮೊಸರು|ತುಪ್ಪ|ಪನೀರ್|dairy|milk|ghee|paneer|curd/i, ["milk", "curd", "ghee", "paneer", "butter", "Dairy"]],
  [/ಜೇನು|honey/i, ["honey"]],
  [/ಎಣ್ಣೆ|oil/i, ["oil"]],
  [/ಮಸಾಲೆ|ಮೆಣಸು|ಅರಿಶಿನ|spice|chili|turmeric|ginger|garlic/i, ["turmeric", "chilli", "ginger", "garlic", "pepper", "Spices & Herbs"]],
  [/ಬಾಳೆ|banana/i, ["banana"]],
  [/ಮಾವು|mango/i, ["mango"]],
]

const RECIPE_INGREDIENTS_FALLBACK: Array<{ match: RegExp; ingredients: Array<{ name: string; quantity: number; unit: string }> }> = [
  {
    match: /pulao|biryani/i,
    ingredients: [
      { name: "Rice", quantity: 1, unit: "kg" },
      { name: "Onion", quantity: 1, unit: "kg" },
      { name: "Tomato", quantity: 1, unit: "kg" },
      { name: "Carrot", quantity: 1, unit: "kg" },
      { name: "Beans", quantity: 1, unit: "kg" },
      { name: "Ginger", quantity: 1, unit: "pack" },
      { name: "Coriander", quantity: 1, unit: "bunch" },
    ],
  },
  {
    match: /paneer/i,
    ingredients: [
      { name: "Paneer", quantity: 1, unit: "pack" },
      { name: "Tomato", quantity: 1, unit: "kg" },
      { name: "Onion", quantity: 1, unit: "kg" },
      { name: "Ginger", quantity: 1, unit: "pack" },
      { name: "Turmeric", quantity: 1, unit: "pack" },
      { name: "Ghee", quantity: 1, unit: "litre" },
    ],
  },
  {
    match: /sambar/i,
    ingredients: [
      { name: "Toor Dal", quantity: 1, unit: "kg" },
      { name: "Tomato", quantity: 1, unit: "kg" },
      { name: "Onion", quantity: 1, unit: "kg" },
      { name: "Drumstick", quantity: 1, unit: "bunch" },
      { name: "Brinjal", quantity: 1, unit: "kg" },
      { name: "Coriander", quantity: 1, unit: "bunch" },
    ],
  },
  {
    match: /curry|sabzi|mixed vegetable/i,
    ingredients: [
      { name: "Potato", quantity: 1, unit: "kg" },
      { name: "Tomato", quantity: 1, unit: "kg" },
      { name: "Onion", quantity: 1, unit: "kg" },
      { name: "Carrot", quantity: 1, unit: "kg" },
      { name: "Cauliflower", quantity: 1, unit: "piece" },
      { name: "Turmeric", quantity: 1, unit: "pack" },
    ],
  },
  {
    match: /aloo paratha|paratha/i,
    ingredients: [
      { name: "Potato", quantity: 1, unit: "kg" },
      { name: "Wheat", quantity: 1, unit: "kg" },
      { name: "Onion", quantity: 1, unit: "kg" },
      { name: "Coriander", quantity: 1, unit: "bunch" },
      { name: "Ghee", quantity: 1, unit: "litre" },
      { name: "Curd", quantity: 1, unit: "litre" },
    ],
  },
  {
    match: /salad/i,
    ingredients: [
      { name: "Tomato", quantity: 1, unit: "kg" },
      { name: "Cucumber", quantity: 1, unit: "kg" },
      { name: "Carrot", quantity: 1, unit: "kg" },
      { name: "Onion", quantity: 1, unit: "kg" },
      { name: "Lemon", quantity: 1, unit: "dozen" },
    ],
  },
]

function extractBudgetFromText(prompt: string, explicitBudget?: number): number | undefined {
  if (explicitBudget && explicitBudget > 0) return explicitBudget
  const m = prompt.match(/(?:under|below|within|budget|have|rs\.?|inr|₹)\s*(\d{2,5})/i) || prompt.match(/(\d{2,5})\s*(?:rupees|rs|inr|₹)/i)
  if (!m) return undefined
  const num = Number.parseInt(m[1], 10)
  return Number.isFinite(num) && num >= 20 ? num : undefined
}

function extractSearchKeywords(prompt: string): { terms: string[]; categories: string[] } {
  const terms: string[] = []
  const categories: string[] = []
  for (const [regex, mapped] of KANNADA_FOOD_MAP) {
    if (regex.test(prompt)) {
      for (const item of mapped) {
        if (["Vegetables", "Fruits", "Dairy", "Grains & Pulses", "Spices & Herbs"].includes(item)) {
          categories.push(item)
        } else {
          terms.push(item)
        }
      }
    }
  }
  const cleanWords = prompt
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s]/gu, " ")
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !["show", "find", "give", "suggest", "need", "want", "with", "under", "near", "family", "four", "products", "fresh", "have", "rupees"].includes(w))
  for (const w of cleanWords) {
    if (!terms.includes(w)) terms.push(w)
  }
  return { terms, categories }
}

async function callGeminiJson(prompt: string): Promise<{ ok: boolean; data?: Record<string, unknown> }> {
  const key = (process.env.GEMINI_API_KEY || process.env.gemini_api_key || "").trim()
  if (!key) return { ok: false }

  const models = ["gemini-3.5-flash-lite", "gemini-2.5-flash"]
  for (const model of models) {
    try {
      const response = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${key}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" },
          }),
          signal: AbortSignal.timeout(15000),
        }
      )
      if (!response.ok) continue
      const payload = await response.json()
      const text = payload?.candidates?.[0]?.content?.parts?.[0]?.text
      if (!text || typeof text !== "string") continue
      const cleaned = text.replace(/^```json\s*/i, "").replace(/```$/i, "").trim()
      const parsed = JSON.parse(cleaned)
      if (parsed && typeof parsed === "object") {
        return { ok: true, data: parsed as Record<string, unknown> }
      }
    } catch {
      // Fall through cleanly to next model or deterministic fallback
    }
  }
  return { ok: false }
}

export async function POST(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  const limit = checkRateLimit(req, `customer-ai:${auth.userId}`, 20, 5 * 60)
  if (!limit.allowed) {
    return NextResponse.json(
      { error: `AI rate limit reached. Try again in ${limit.retryAfter} seconds.` },
      { status: 429 }
    )
  }

  try {
    const rawBody = await req.json()
    const parsed = aiRequestSchema.safeParse(rawBody)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid AI request." },
        { status: 400 }
      )
    }

    const { mode, prompt, servings = 4, organicOnly, nearbyOnly, language, dietaryNotes } = parsed.data
    const targetBudget = extractBudgetFromText(prompt, parsed.data.budget)

    const [user, addresses, pastOrders, liveProducts] = await Promise.all([
      prisma.user.findUnique({ where: { id: auth.userId }, select: { lat: true, lng: true } }),
      getCustomerAddresses(auth.userId),
      prisma.order.findMany({
        where: { userId: auth.userId, status: { not: "CANCELLED" } },
        orderBy: { createdAt: "desc" },
        take: 10,
        include: { items: { include: { product: { select: { name: true, category: true } } } } },
      }),
      prisma.product.findMany({
        where: { stock: { gt: 0 } },
        include: {
          farmer: {
            select: {
              id: true,
              name: true,
              farmName: true,
              bio: true,
              profileImage: true,
              emailVerified: true,
              address: true,
              lat: true,
              lng: true,
            },
          },
        },
        orderBy: { createdAt: "desc" },
        take: 100,
      }),
    ])

    const defaultAddr = addresses.find((a) => a.isDefault) || addresses[0]
    const customerCoords =
      defaultAddr?.lat != null && defaultAddr?.lng != null && hasConfirmedLocation({ lat: defaultAddr.lat, lng: defaultAddr.lng })
        ? { lat: defaultAddr.lat, lng: defaultAddr.lng }
        : user && hasConfirmedLocation(user) && user.lat != null && user.lng != null
        ? { lat: user.lat, lng: user.lng }
        : null

    const ratingMap = await getProductRatingMap(liveProducts.map((p) => p.id))
    const serialized = liveProducts.map((p) => {
      const stats = ratingMap.get(p.id)
      return serializeCustomerProduct(p, customerCoords, stats?.avg ?? 0, stats?.count ?? 0)
    })

    // Filter location eligibility when coordinates are set; if nearbyOnly is false and 0 farms are inside 50km,
    // allow full active catalogue (e.g. Community Pickup Points) while preserving real distanceKm flags.
    const withinRadius = serialized.filter((p) =>
      customerCoords ? p.distanceKm === null || p.distanceKm <= MAX_HYPERLOCAL_RADIUS_KM : true
    )
    const eligibleProducts =
      withinRadius.length > 0 || nearbyOnly ? withinRadius : serialized

    const organicFiltered =
      organicOnly || /\borganic\b/i.test(prompt)
        ? eligibleProducts.filter((p) => p.isOrganic)
        : eligibleProducts

    const candidatePool = organicFiltered.length > 0 ? organicFiltered : eligibleProducts
    const fullProductById = new Map(eligibleProducts.map((p) => [p.id, p]))

    const pastCategories = Array.from(
      new Set(pastOrders.flatMap((o) => o.items.map((i) => i.product?.category).filter(Boolean)))
    )

    const compactSnapshot = candidatePool.slice(0, 60).map((p) => ({
      productId: p.id,
      name: p.name,
      category: p.category,
      price: p.price,
      unit: p.unit,
      stock: p.stock,
      isOrganic: p.isOrganic,
      distanceKm: p.distanceKm,
    }))

    // ─────────────────────────────────────────────────────────────────────────
    // MODE 1: PERSONALIZED SHOPPING ASSISTANT
    // ─────────────────────────────────────────────────────────────────────────
    if (mode === "assistant") {
      const aiPrompt = `You are DirectRoots' ethical farm-to-home AI shopping assistant for a verified customer.
Strict rules:
- Recommend ONLY products that exist in the supplied LIVE_CATALOGUE array by exact "productId".
- NEVER invent products, prices, discounts, stock numbers, or farmer details.
- Respect budget (INR ${targetBudget ?? "none"}) and location eligibility.
- Customer past categories: ${JSON.stringify(pastCategories)}.
- Respond in ${language === "kn" ? "simple Kannada mixed with clear English product names" : "concise English"}.
- Return ONLY JSON with keys: "summary" (string), "recommendations" (array of { "productId": number, "quantity": number, "reason": string }), "caution" (string).

Customer request: ${JSON.stringify(prompt)}
LIVE_CATALOGUE: ${JSON.stringify(compactSnapshot)}`

      const geminiResult = await callGeminiJson(aiPrompt)
      const recommendations: Array<{ product: (typeof candidatePool)[number]; quantity: number; reason: string }> = []
      let summary = ""
      let engine: "gemini" | "live-catalogue-fallback" = "live-catalogue-fallback"

      if (geminiResult.ok && geminiResult.data) {
        const rawRecs = Array.isArray(geminiResult.data.recommendations) ? geminiResult.data.recommendations : []
        let runningTotal = 0
        for (const r of rawRecs) {
          if (!r || typeof r !== "object") continue
          const rec = r as Record<string, unknown>
          const pid = Number(rec.productId ?? rec.id)
          const prod = fullProductById.get(pid)
          if (!prod || prod.stock <= 0) continue
          const qty = Math.max(1, Math.min(prod.stock, Math.min(10, Math.round(Number(rec.quantity) || 1))))
          if (targetBudget && runningTotal + prod.price * qty > targetBudget && recommendations.length > 0) {
            continue
          }
          runningTotal += prod.price * qty
          recommendations.push({
            product: prod,
            quantity: qty,
            reason: typeof rec.reason === "string" ? rec.reason.slice(0, 180) : `Available from ${prod.farmer.name}`,
          })
        }
        if (recommendations.length > 0) {
          summary = typeof geminiResult.data.summary === "string" ? geminiResult.data.summary.slice(0, 400) : ""
          engine = "gemini"
        }
      }

      // Deterministic live-catalogue fallback if Gemini unavailable or returned 0 valid catalogue matches
      if (recommendations.length === 0) {
        const { terms, categories } = extractSearchKeywords(prompt)
        const scored = candidatePool
          .map((p) => {
            let score = 0
            const lowerName = p.name.toLowerCase()
            if (terms.some((t) => lowerName.includes(t) || p.category.toLowerCase().includes(t))) score += 5
            if (categories.includes(p.category)) score += 4
            if (pastCategories.includes(p.category)) score += 2
            if (nearbyOnly && p.distanceKm !== null) score += Math.max(0, 3 - p.distanceKm / 20)
            if (targetBudget && p.price <= targetBudget) score += 2
            return { product: p, score }
          })
          .sort((a, b) => b.score - a.score || a.product.price - b.product.price)

        let runningTotal = 0
        for (const item of scored) {
          if (recommendations.length >= 6) break
          if (targetBudget && item.product.price > targetBudget) continue
          if (targetBudget && runningTotal + item.product.price > targetBudget) continue
          runningTotal += item.product.price
          recommendations.push({
            product: item.product,
            quantity: 1,
            reason: item.product.isOrganic
              ? `Certified organic · ₹${item.product.price}/${item.product.unit}`
              : `In stock (${item.product.stock} ${item.product.unit}) · ₹${item.product.price}/${item.product.unit}`,
          })
        }

        summary =
          recommendations.length > 0
            ? `Matched ${recommendations.length} live marketplace products${targetBudget ? ` within your ₹${targetBudget} budget` : ""}${organicOnly ? " (organic)" : ""}. Review prices and confirm before adding to cart.`
            : `No active marketplace listings matched all constraints${targetBudget ? ` under ₹${targetBudget}` : ""}. Try raising your budget or browsing all categories.`
      }

      const estimatedTotal =
        Math.round(recommendations.reduce((s, r) => s + r.product.price * r.quantity, 0) * 100) / 100

      return NextResponse.json({
        mode: "assistant",
        engine,
        disclaimer:
          "Suggestions only — prices, stock, and delivery radius are verified against live database records before checkout.",
        summary,
        estimatedTotal,
        locationAware: Boolean(customerCoords),
        recommendations: recommendations.map((r) => ({
          productId: r.product.id,
          name: r.product.name,
          category: r.product.category,
          price: r.product.price,
          unit: r.product.unit,
          stock: r.product.stock,
          imageUrl: r.product.imageUrl,
          isOrganic: r.product.isOrganic,
          distanceKm: r.product.distanceKm,
          farmerName: r.product.farmer.name,
          farmerLocation: r.product.farmer.location,
          suggestedQuantity: r.quantity,
          reason: r.reason,
        })),
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // MODE 2: RECIPE-TO-CART GENERATOR
    // ─────────────────────────────────────────────────────────────────────────
    if (mode === "recipe") {
      const aiPrompt = `You are DirectRoots' Recipe-to-Cart planner.
Given a dish, servings count, and dietary notes, produce a clean ingredient list and match ONLY against LIVE_CATALOGUE product IDs when an ingredient clearly matches a listed item.
Never invent productIds or prices. If an ingredient is NOT in LIVE_CATALOGUE, set "matchedProductId": null.
Return ONLY JSON: { "dish": string, "servings": number, "notes": string, "ingredients": [{ "ingredientName": string, "suggestedQty": number, "recipeNote": string, "matchedProductId": number | null }] }.
Dish: ${JSON.stringify(prompt)}, Servings: ${servings}, Dietary Notes: ${JSON.stringify(dietaryNotes)}.
LIVE_CATALOGUE: ${JSON.stringify(compactSnapshot)}`

      const geminiResult = await callGeminiJson(aiPrompt)
      const matchedIngredients: Array<{
        ingredientName: string
        suggestedQty: number
        recipeNote: string
        product: (typeof eligibleProducts)[number]
      }> = []
      const unavailableIngredients: Array<{ ingredientName: string; neededAmount: string; reason: string }> = []
      let engine: "gemini" | "live-catalogue-fallback" = "live-catalogue-fallback"
      let recipeNotes = dietaryNotes ? `Adapted for notes: ${dietaryNotes}.` : "Quantities can be adjusted before adding to your cart."

      if (geminiResult.ok && geminiResult.data && Array.isArray(geminiResult.data.ingredients)) {
        engine = "gemini"
        if (typeof geminiResult.data.notes === "string" && geminiResult.data.notes.trim()) {
          recipeNotes = geminiResult.data.notes.slice(0, 260)
        }
        const seenProdIds = new Set<number>()
        for (const rawIng of geminiResult.data.ingredients) {
          if (!rawIng || typeof rawIng !== "object") continue
          const ing = rawIng as Record<string, unknown>
          const ingName = typeof ing.ingredientName === "string" ? ing.ingredientName.trim().slice(0, 80) : ""
          if (!ingName) continue
          const pid = Number(ing.matchedProductId)
          const prod = Number.isInteger(pid) ? fullProductById.get(pid) : undefined

          // Double-check semantic match or accept valid live catalog product
          if (prod && prod.stock > 0 && !seenProdIds.has(prod.id)) {
            seenProdIds.add(prod.id)
            const qty = Math.max(1, Math.min(prod.stock, Math.min(20, Math.round(Number(ing.suggestedQty) || 1))))
            matchedIngredients.push({
              ingredientName: ingName,
              suggestedQty: qty,
              recipeNote: typeof ing.recipeNote === "string" ? ing.recipeNote.slice(0, 120) : `Matched to ${prod.name}`,
              product: prod,
            })
          } else if (!prod) {
            // Try deterministic match by ingredient name
            const fallbackProd = eligibleProducts.find(
              (p) =>
                p.stock > 0 &&
                !seenProdIds.has(p.id) &&
                (p.name.toLowerCase().includes(ingName.toLowerCase()) ||
                  ingName.toLowerCase().includes(p.name.toLowerCase().split(" ")[0]))
            )
            if (fallbackProd) {
              seenProdIds.add(fallbackProd.id)
              matchedIngredients.push({
                ingredientName: ingName,
                suggestedQty: 1,
                recipeNote: `Matched to ${fallbackProd.name}`,
                product: fallbackProd,
              })
            } else {
              unavailableIngredients.push({
                ingredientName: ingName,
                neededAmount: `${Math.max(1, Math.round(Number(ing.suggestedQty) || 1))} unit`,
                reason: "Not currently available in active local farm inventory.",
              })
            }
          }
        }
      }

      if (matchedIngredients.length === 0 && unavailableIngredients.length === 0) {
        const matchedTemplate =
          RECIPE_INGREDIENTS_FALLBACK.find((t) => t.match.test(prompt))?.ingredients || [
            { name: "Tomato", quantity: 1, unit: "kg" },
            { name: "Onion", quantity: 1, unit: "kg" },
            { name: "Potato", quantity: 1, unit: "kg" },
            { name: "Coriander", quantity: 1, unit: "bunch" },
          ]

        const seenIds = new Set<number>()
        for (const item of matchedTemplate) {
          const lower = item.name.toLowerCase()
          const found = eligibleProducts.find(
            (p) =>
              p.stock > 0 &&
              !seenIds.has(p.id) &&
              (p.name.toLowerCase().includes(lower) || lower.includes(p.name.toLowerCase()))
          )
          const qtyScale = servings >= 6 ? 2 : 1
          if (found) {
            seenIds.add(found.id)
            matchedIngredients.push({
              ingredientName: item.name,
              suggestedQty: Math.min(found.stock, item.quantity * qtyScale),
              recipeNote: `For ~${servings} servings`,
              product: found,
            })
          } else {
            unavailableIngredients.push({
              ingredientName: item.name,
              neededAmount: `${item.quantity * qtyScale} ${item.unit}`,
              reason: "No matching active listing in marketplace.",
            })
          }
        }
      }

      const estimatedTotal =
        Math.round(matchedIngredients.reduce((s, m) => s + m.product.price * m.suggestedQty, 0) * 100) / 100

      return NextResponse.json({
        mode: "recipe",
        engine,
        dish: prompt,
        servings,
        notes: recipeNotes,
        disclaimer: "Estimated prices are live database selling prices. Confirm quantities before adding to cart.",
        estimatedTotal,
        matchedIngredients: matchedIngredients.map((m) => ({
          ingredientName: m.ingredientName,
          suggestedQty: m.suggestedQty,
          recipeNote: m.recipeNote,
          productId: m.product.id,
          name: m.product.name,
          category: m.product.category,
          price: m.product.price,
          unit: m.product.unit,
          stock: m.product.stock,
          imageUrl: m.product.imageUrl,
          farmerName: m.product.farmer.name,
        })),
        unavailableIngredients,
      })
    }

    // ─────────────────────────────────────────────────────────────────────────
    // MODE 3: VOICE SHOPPING INTENT & SEARCH (EN / KANNADA)
    // ─────────────────────────────────────────────────────────────────────────
    const isKannadaText = /[\u0C80-\u0CFF]/.test(prompt) || language === "kn"
    const { terms, categories } = extractSearchKeywords(prompt)

    let intent: "search_products" | "recommend_basket" | "add_to_cart_candidate" | "view_orders" | "view_cart" =
      "search_products"
    if (/order|ಆರ್ಡರ್/i.test(prompt)) intent = "view_orders"
    else if (/cart|ಬುಟ್ಟಿ/i.test(prompt) && !/add|ಸೇರಿಸಿ/i.test(prompt)) intent = "view_cart"
    else if (/add|ಬುಟ್ಟಿಗೆ|ಸೇರಿಸಿ/i.test(prompt)) intent = "add_to_cart_candidate"
    else if (/suggest|recommend|budget|ರೂಪಾಯಿ|ಸಲಹೆ/i.test(prompt)) intent = "recommend_basket"

    const voiceMatches = eligibleProducts
      .map((p) => {
        let score = 0
        const nameLower = p.name.toLowerCase()
        const catLower = p.category.toLowerCase()
        if (terms.some((t) => nameLower.includes(t))) score += 6
        if (categories.some((c) => c.toLowerCase() === catLower)) score += 4
        if (targetBudget && p.price <= targetBudget) score += 2
        if (targetBudget && p.price > targetBudget) score -= 5
        return { product: p, score }
      })
      .filter((x) => (terms.length > 0 || categories.length > 0 ? x.score > 0 : true))
      .sort((a, b) => b.score - a.score || a.product.price - b.product.price)
      .slice(0, 6)
      .map((x) => x.product)

    const spokenReply = isKannadaText
      ? voiceMatches.length > 0
        ? `${voiceMatches.length} ತಾಜಾ ಉತ್ಪನ್ನಗಳು ಸಿಕ್ಕಿವೆ. ದಯವಿಟ್ಟು ಖರೀದಿಸುವ ಮೊದಲು ದೃಢೀಕರಿಸಿ.`
        : "ಕ್ಷಮಿಸಿ, ನಿಮ್ಮ ಹುಡುಕಾಟಕ್ಕೆ ಸರಿಹೊಂದುವ ಉತ್ಪನ್ನಗಳು ಸದ್ಯಕ್ಕೆ ಲಭ್ಯವಿಲ್ಲ."
      : voiceMatches.length > 0
      ? `Found ${voiceMatches.length} available product(s)${targetBudget ? ` under ₹${targetBudget}` : ""}. Please review and confirm before adding to your cart.`
      : "No matching in-stock products were found for that command. Try another product name or category."

    return NextResponse.json({
      mode: "voice",
      engine: "voice-intent-catalogue",
      intent,
      language: isKannadaText ? "kn" : "en",
      requiresConfirmation: true,
      spokenReply,
      matches: voiceMatches.map((p) => ({
        productId: p.id,
        name: p.name,
        category: p.category,
        price: p.price,
        unit: p.unit,
        stock: p.stock,
        imageUrl: p.imageUrl,
        farmerName: p.farmer.name,
        farmerLocation: p.farmer.location,
        distanceKm: p.distanceKm,
      })),
    })
  } catch (error) {
    console.error("[POST /api/customer/ai]", error)
    return NextResponse.json({ error: "Unable to process AI shopping request." }, { status: 500 })
  }
}
