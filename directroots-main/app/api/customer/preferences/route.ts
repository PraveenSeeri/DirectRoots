import { NextResponse } from "next/server"
import {
  customerPreferencesSchema,
  getCustomerPreferences,
  requireCustomerSession,
  saveCustomerPreferences,
} from "@/lib/customer-data"

export const dynamic = "force-dynamic"

export async function GET() {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const preferences = await getCustomerPreferences(auth.userId)
    return NextResponse.json({ preferences })
  } catch (error) {
    console.error("[GET /api/customer/preferences]", error)
    return NextResponse.json({ error: "Failed to load preferences." }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const body = await req.json()
    const current = await getCustomerPreferences(auth.userId)
    const parsed = customerPreferencesSchema.safeParse({ ...current, ...body })
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid preference settings." },
        { status: 400 }
      )
    }

    const updated = await saveCustomerPreferences(auth.userId, parsed.data)
    return NextResponse.json({ success: true, preferences: updated })
  } catch (error) {
    console.error("[PUT /api/customer/preferences]", error)
    return NextResponse.json({ error: "Failed to save preferences." }, { status: 500 })
  }
}
