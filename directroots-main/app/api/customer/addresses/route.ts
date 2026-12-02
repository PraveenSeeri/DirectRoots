import { NextResponse } from "next/server"
import { Prisma } from "@prisma/client"
import { prisma } from "@/lib/prisma"
import { hasConfirmedLocation } from "@/lib/location"
import {
  CUSTOMER_META_TYPES,
  formatStructuredAddress,
  getCustomerAddresses,
  requireCustomerSession,
  savedAddressInputSchema,
} from "@/lib/customer-data"

export const dynamic = "force-dynamic"

async function syncUserDefaultLocation(
  userId: number,
  formattedAddress: string | null,
  lat: number | null | undefined,
  lng: number | null | undefined
) {
  const data: Record<string, unknown> = { address: formattedAddress }
  if (
    typeof lat === "number" &&
    typeof lng === "number" &&
    hasConfirmedLocation({ lat, lng })
  ) {
    data.lat = lat
    data.lng = lng
  }
  await prisma.user.update({ where: { id: userId }, data })
}

export async function GET() {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const [addresses, user] = await Promise.all([
      getCustomerAddresses(auth.userId),
      prisma.user.findUnique({
        where: { id: auth.userId },
        select: { address: true, lat: true, lng: true },
      }),
    ])

    return NextResponse.json({
      addresses,
      accountAddress: user?.address || null,
      hasConfirmedLocation: hasConfirmedLocation(user),
      coordinates:
        user && hasConfirmedLocation(user) && user.lat != null && user.lng != null
          ? { lat: user.lat, lng: user.lng }
          : null,
    })
  } catch (error) {
    console.error("[GET /api/customer/addresses]", error)
    return NextResponse.json({ error: "Failed to load saved addresses." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const body = await req.json()
    const parsed = savedAddressInputSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid address details." },
        { status: 400 }
      )
    }

    const existingAddresses = await getCustomerAddresses(auth.userId)
    if (existingAddresses.length >= 15) {
      return NextResponse.json(
        { error: "Maximum of 15 saved addresses reached. Delete an unused address first." },
        { status: 400 }
      )
    }

    const makeDefault = Boolean(parsed.data.isDefault) || existingAddresses.length === 0
    const payloadBase = {
      label: parsed.data.label,
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      houseBuilding: parsed.data.houseBuilding,
      street: parsed.data.street,
      area: parsed.data.area,
      city: parsed.data.city,
      taluk: parsed.data.taluk || "",
      district: parsed.data.district,
      state: parsed.data.state || "Karnataka",
      pinCode: parsed.data.pinCode,
      deliveryInstructions: parsed.data.deliveryInstructions || "",
      lat: parsed.data.lat ?? null,
      lng: parsed.data.lng ?? null,
      isDefault: makeDefault,
    }
    const formattedAddress = formatStructuredAddress(payloadBase)

    await prisma.$transaction(async (tx) => {
      if (makeDefault) {
        const siblings = await tx.innovationRecord.findMany({
          where: { userId: auth.userId, type: CUSTOMER_META_TYPES.ADDRESS },
        })
        for (const sib of siblings) {
          if (sib.payload && typeof sib.payload === "object" && !Array.isArray(sib.payload)) {
            const nextPayload = { ...(sib.payload as Record<string, unknown>), isDefault: false }
            await tx.innovationRecord.update({
              where: { id: sib.id },
              data: { payload: nextPayload as unknown as Prisma.InputJsonValue },
            })
          }
        }
      }

      await tx.innovationRecord.create({
        data: {
          userId: auth.userId,
          type: CUSTOMER_META_TYPES.ADDRESS,
          title: payloadBase.label,
          payload: { ...payloadBase, formattedAddress } as unknown as Prisma.InputJsonValue,
        },
      })
    })

    if (makeDefault) {
      await syncUserDefaultLocation(auth.userId, formattedAddress, payloadBase.lat, payloadBase.lng)
    }

    const addresses = await getCustomerAddresses(auth.userId)
    return NextResponse.json({ success: true, addresses }, { status: 201 })
  } catch (error) {
    console.error("[POST /api/customer/addresses]", error)
    return NextResponse.json({ error: "Failed to save address." }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const body = await req.json()
    const id = Number(body.id)
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Valid address ID is required." }, { status: 400 })
    }

    const existing = await prisma.innovationRecord.findFirst({
      where: { id, userId: auth.userId, type: CUSTOMER_META_TYPES.ADDRESS },
    })
    if (!existing) {
      return NextResponse.json({ error: "Saved address not found." }, { status: 404 })
    }

    const currentPayload =
      existing.payload && typeof existing.payload === "object" && !Array.isArray(existing.payload)
        ? (existing.payload as Record<string, unknown>)
        : {}

    // Support partial quick set-default action or full edit
    if (body.setDefaultOnly === true) {
      await prisma.$transaction(async (tx) => {
        const siblings = await tx.innovationRecord.findMany({
          where: { userId: auth.userId, type: CUSTOMER_META_TYPES.ADDRESS },
        })
        for (const sib of siblings) {
          if (sib.payload && typeof sib.payload === "object" && !Array.isArray(sib.payload)) {
            await tx.innovationRecord.update({
              where: { id: sib.id },
              data: {
                payload: {
                  ...(sib.payload as Record<string, unknown>),
                  isDefault: sib.id === id,
                } as unknown as Prisma.InputJsonValue,
              },
            })
          }
        }
      })

      const formatted = typeof currentPayload.formattedAddress === "string" ? currentPayload.formattedAddress : null
      await syncUserDefaultLocation(
        auth.userId,
        formatted,
        typeof currentPayload.lat === "number" ? currentPayload.lat : null,
        typeof currentPayload.lng === "number" ? currentPayload.lng : null
      )

      const addresses = await getCustomerAddresses(auth.userId)
      return NextResponse.json({ success: true, addresses })
    }

    const parsed = savedAddressInputSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid address details." },
        { status: 400 }
      )
    }

    const makeDefault = Boolean(parsed.data.isDefault)
    const payloadBase = {
      label: parsed.data.label,
      fullName: parsed.data.fullName,
      phone: parsed.data.phone,
      houseBuilding: parsed.data.houseBuilding,
      street: parsed.data.street,
      area: parsed.data.area,
      city: parsed.data.city,
      taluk: parsed.data.taluk || "",
      district: parsed.data.district,
      state: parsed.data.state || "Karnataka",
      pinCode: parsed.data.pinCode,
      deliveryInstructions: parsed.data.deliveryInstructions || "",
      lat: parsed.data.lat ?? null,
      lng: parsed.data.lng ?? null,
      isDefault: makeDefault || Boolean(currentPayload.isDefault),
    }
    const formattedAddress = formatStructuredAddress(payloadBase)

    await prisma.$transaction(async (tx) => {
      if (payloadBase.isDefault) {
        const siblings = await tx.innovationRecord.findMany({
          where: { userId: auth.userId, type: CUSTOMER_META_TYPES.ADDRESS },
        })
        for (const sib of siblings) {
          if (sib.id === id) continue
          if (sib.payload && typeof sib.payload === "object" && !Array.isArray(sib.payload)) {
            await tx.innovationRecord.update({
              where: { id: sib.id },
              data: {
                payload: {
                  ...(sib.payload as Record<string, unknown>),
                  isDefault: false,
                } as unknown as Prisma.InputJsonValue,
              },
            })
          }
        }
      }

      await tx.innovationRecord.update({
        where: { id },
        data: {
          title: payloadBase.label,
          payload: { ...payloadBase, formattedAddress } as unknown as Prisma.InputJsonValue,
        },
      })
    })

    if (payloadBase.isDefault) {
      await syncUserDefaultLocation(auth.userId, formattedAddress, payloadBase.lat, payloadBase.lng)
    }

    const addresses = await getCustomerAddresses(auth.userId)
    return NextResponse.json({ success: true, addresses })
  } catch (error) {
    console.error("[PUT /api/customer/addresses]", error)
    return NextResponse.json({ error: "Failed to update address." }, { status: 500 })
  }
}

export async function DELETE(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const { searchParams } = new URL(req.url)
    const id = Number(searchParams.get("id"))
    if (!Number.isInteger(id) || id <= 0) {
      return NextResponse.json({ error: "Valid address ID is required." }, { status: 400 })
    }

    const existing = await prisma.innovationRecord.findFirst({
      where: { id, userId: auth.userId, type: CUSTOMER_META_TYPES.ADDRESS },
    })
    if (!existing) {
      return NextResponse.json({ error: "Saved address not found." }, { status: 404 })
    }

    const wasDefault =
      existing.payload &&
      typeof existing.payload === "object" &&
      !Array.isArray(existing.payload) &&
      Boolean((existing.payload as Record<string, unknown>).isDefault)

    await prisma.innovationRecord.delete({ where: { id } })

    const remaining = await getCustomerAddresses(auth.userId)
    if (wasDefault && remaining.length > 0) {
      const nextDefault = remaining[0]
      await prisma.innovationRecord.update({
        where: { id: nextDefault.id },
        data: {
          payload: { ...nextDefault, isDefault: true } as unknown as Prisma.InputJsonValue,
        },
      })
      await syncUserDefaultLocation(auth.userId, nextDefault.formattedAddress, nextDefault.lat, nextDefault.lng)
    } else if (remaining.length === 0) {
      await prisma.user.update({ where: { id: auth.userId }, data: { address: null } })
    }

    const addresses = await getCustomerAddresses(auth.userId)
    return NextResponse.json({ success: true, addresses })
  } catch (error) {
    console.error("[DELETE /api/customer/addresses]", error)
    return NextResponse.json({ error: "Failed to delete address." }, { status: 500 })
  }
}
