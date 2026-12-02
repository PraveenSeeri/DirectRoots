import { NextResponse } from "next/server"
import { checkRateLimit } from "@/lib/rate-limit"
import { prisma } from "@/lib/prisma"

export async function POST(req: Request) {
  const limit = checkRateLimit(req, "innovation-ai", 20, 60)
  if (!limit.allowed) return NextResponse.json({ error: "Please wait before trying again." }, { status: 429 })
  try {
    const body = await req.json()
    const task = String(body.task || "").slice(0, 40)
    const input = String(body.input || "").trim().slice(0, 1800)
    if (!input || !["shopping", "recipe", "voice", "harvest", "price"].includes(task)) return NextResponse.json({ error: "Invalid request." }, { status: 400 })
    const key = process.env.GEMINI_API_KEY || process.env.gemini_api_key
    if (!key) return NextResponse.json({ configured: false, message: "AI key is not configured. Use the guided demo suggestions below, or add GEMINI_API_KEY to .env to enable Gemini." })
    const availableProducts = task === "shopping" || task === "recipe" ? await prisma.product.findMany({ where: { stock: { gt: 0 } }, select: { id: true, name: true, category: true, price: true, unit: true, stock: true }, orderBy: { updatedAt: "desc" }, take: 80 }) : []
    const inventoryContext = availableProducts.length
      ? `Current live catalogue snapshot (price INR per unit, stock units; may change before checkout): ${JSON.stringify(availableProducts)}`
      : "No live catalogue items were returned. Do not invent products, stock or prices."
    const prompt = task === "harvest"
      ? `You are a cautious agricultural planning assistant for DirectRoots. Use the farmer-entered crop, sowing date, expected harvest date, land area and expected quantity. If sevenDayWeather is provided, use it only for short-term planning cautions (rain/heat/wind), not yield prediction. Do not claim to predict yield, diagnose disease or certify readiness. Return JSON with keys summary, preHarvestChecklist (array of short actions), questionsToConfirm (array), caution. If crop variety or region-specific details are missing, say so and recommend local agricultural extension guidance. Farmer data: ${input}`
      : task === "price"
      ? `You are DirectRoots' transparent farm pricing explainer. Explain the supplied deterministic cost-plus calculation in simple language. Do not change the calculated numbers, invent live mandi prices, or tell the farmer what price they must charge. Return JSON with keys explanation, pricingConsiderations (array), caution. Calculation data: ${input}`
      : task === "recipe"
      ? `You are DirectRoots Recipe-to-Cart assistant. Convert this dish request into a concise ingredient list with sensible quantities for the stated servings. Match each ingredient to the closest item in the supplied live catalogue where possible; return matchedProductId, matchedProductName and listedPrice only when the exact catalogue item supports it. Never invent prices or claim stock is guaranteed. Return JSON with keys dish, servings, ingredients (array of {name, quantity, unit, matchedProductId, matchedProductName, listedPrice}), tips. User request: ${input}. ${inventoryContext}`
      : task === "shopping"
      ? `You are DirectRoots local farm shopping assistant. Recommend a practical basket based on budget, family size and preferences. Select only from supplied live catalogue; include productId, exact productName, quantity, unit, listedPrice and reason. Never invent products or prices; if no suitable catalogue product exists, say so. Return JSON with keys summary, suggestions (array of {productId, productName, quantity, unit, listedPrice, reason}), note. User request: ${input}. ${inventoryContext}`
      : `You are DirectRoots farmer voice assistant. Convert the spoken farmer request into a safe structured draft. Do not execute actions. Return JSON with keys intent, product, quantity, unit, price, response. If unclear, ask a question. Spoken request: ${input}`
    let response: Response | undefined
    let fetchError: unknown

    for (let attempt = 0; attempt < 3; attempt++) {
      response = undefined

      try {
        response = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent?key=${key}`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            contents: [{ parts: [{ text: prompt }] }],
            generationConfig: { responseMimeType: "application/json" }
          }),
          signal: AbortSignal.timeout(30000),
        })

        if (response.ok || ![429, 500, 502, 503, 504].includes(response.status)) break
      } catch (error) {
        fetchError = error
        console.error(`Gemini network/timeout error (attempt ${attempt + 1}):`, error)
      }

      if (attempt < 2) {
        await new Promise(resolve => setTimeout(resolve, 1500 * (attempt + 1)))
      }
    }

    if (!response) {
      console.error("Gemini request failed after retries:", fetchError)
      return NextResponse.json(
        { error: "AI service timed out or could not be reached. Please try again." },
        { status: 502 }
      )
    }
    if (!response.ok) { const errorBody = await response.text(); console.error("Gemini API error:", response.status, errorBody); return NextResponse.json({ error: "AI service is temporarily unavailable. Please try again." }, { status: 502 }); }
    const data = await response.json()
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text || "{}"
    try { return NextResponse.json({ configured: true, result: JSON.parse(text) }) }
    catch { return NextResponse.json({ configured: true, result: { response: text } }) }
  } catch {
    return NextResponse.json({ error: "Unable to process this request right now." }, { status: 500 })
  }
}
