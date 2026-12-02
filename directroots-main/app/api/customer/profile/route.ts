import { NextResponse } from "next/server"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import {
  getCustomerPreferences,
  requireCustomerSession,
  saveCustomerPreferences,
} from "@/lib/customer-data"

export const dynamic = "force-dynamic"

const profileUpdateSchema = z.object({
  name: z.string().trim().min(2, "Full name must be at least 2 characters").max(80),
  email: z.string().trim().email("Enter a valid email address").max(120),
  phone: z
    .string()
    .trim()
    .refine((v) => v === "" || /^[6-9]\d{9}$/.test(v), "Enter a valid 10-digit Indian mobile number")
    .default(""),
  profileImage: z
    .string()
    .trim()
    .max(500)
    .refine(
      (v) => v === "" || v.startsWith("https://") || v.startsWith("/images/") || v.startsWith("/uploads/"),
      "Profile image must be a valid HTTPS URL or platform image path"
    )
    .optional()
    .default(""),
  preferredLanguage: z.enum(["en", "kn"]).optional(),
})

export async function GET() {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const [user, preferences] = await Promise.all([
      prisma.user.findUnique({
        where: { id: auth.userId },
        select: {
          id: true,
          name: true,
          email: true,
          role: true,
          profileImage: true,
          address: true,
          lat: true,
          lng: true,
          createdAt: true,
        },
      }),
      getCustomerPreferences(auth.userId),
    ])

    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 })
    }

    const cloudinaryConfigured = Boolean(
      process.env.CLOUDINARY_CLOUD_NAME?.trim() &&
        process.env.CLOUDINARY_CLOUD_NAME.trim() !== "your-cloud-name" &&
        process.env.CLOUDINARY_API_KEY?.trim() &&
        process.env.CLOUDINARY_API_SECRET?.trim()
    )

    return NextResponse.json({
      profile: {
        ...user,
        phone: preferences.phone,
        preferredLanguage: preferences.preferredLanguage,
      },
      avatarUploadConfigured: cloudinaryConfigured,
    })
  } catch (error) {
    console.error("[GET /api/customer/profile]", error)
    return NextResponse.json({ error: "Failed to load profile." }, { status: 500 })
  }
}

export async function PUT(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const body = await req.json()
    const parsed = profileUpdateSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Invalid profile details." },
        { status: 400 }
      )
    }

    const { name, email, phone, profileImage, preferredLanguage } = parsed.data
    const normalizedEmail = email.toLowerCase()

    const existingWithEmail = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: { id: true },
    })

    if (existingWithEmail && existingWithEmail.id !== auth.userId) {
      return NextResponse.json(
        { error: "Another account is already registered with this email address." },
        { status: 409 }
      )
    }

    const updatedUser = await prisma.user.update({
      where: { id: auth.userId },
      data: {
        name,
        email: normalizedEmail,
        profileImage: profileImage || null,
      },
      select: {
        id: true,
        name: true,
        email: true,
        role: true,
        profileImage: true,
        address: true,
        lat: true,
        lng: true,
      },
    })

    const currentPrefs = await getCustomerPreferences(auth.userId)
    const nextPrefs = await saveCustomerPreferences(auth.userId, {
      ...currentPrefs,
      phone,
      ...(preferredLanguage ? { preferredLanguage } : {}),
    })

    return NextResponse.json({
      success: true,
      profile: {
        ...updatedUser,
        phone: nextPrefs.phone,
        preferredLanguage: nextPrefs.preferredLanguage,
      },
    })
  } catch (error) {
    console.error("[PUT /api/customer/profile]", error)
    return NextResponse.json({ error: "Failed to update profile." }, { status: 500 })
  }
}
