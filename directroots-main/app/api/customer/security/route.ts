import { NextResponse } from "next/server"
import bcrypt from "bcryptjs"
import { z } from "zod"
import { prisma } from "@/lib/prisma"
import { checkRateLimit } from "@/lib/rate-limit"
import { requireCustomerSession } from "@/lib/customer-data"

export const dynamic = "force-dynamic"

const passwordChangeSchema = z.object({
  currentPassword: z.string().optional().default(""),
  newPassword: z
    .string()
    .min(8, "New password must be at least 8 characters")
    .max(128, "Password must not exceed 128 characters")
    .refine((pw) => /[A-Z]/.test(pw), "Include at least one uppercase letter")
    .refine((pw) => /[a-z]/.test(pw), "Include at least one lowercase letter")
    .refine((pw) => /[0-9]/.test(pw), "Include at least one number")
    .refine((pw) => /[^A-Za-z0-9]/.test(pw), "Include at least one special character"),
})

export async function GET() {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  try {
    const user = await prisma.user.findUnique({
      where: { id: auth.userId },
      select: {
        id: true,
        email: true,
        password: true,
        role: true,
        emailVerified: true,
        createdAt: true,
      },
    })

    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 })
    }

    return NextResponse.json({
      security: {
        email: user.email,
        role: user.role,
        hasPassword: Boolean(user.password && user.password.length > 0),
        emailVerified: Boolean(user.emailVerified),
        memberSince: user.createdAt,
        lastAccountUpdate: user.createdAt,
      },
    })
  } catch (error) {
    console.error("[GET /api/customer/security]", error)
    return NextResponse.json({ error: "Failed to load security status." }, { status: 500 })
  }
}

export async function POST(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  const rateLimit = checkRateLimit(req, `customer-password:${auth.userId}`, 5, 15 * 60)
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: `Too many password update attempts. Try again in ${rateLimit.retryAfter} seconds.` },
      { status: 429 }
    )
  }

  try {
    const body = await req.json()
    const parsed = passwordChangeSchema.safeParse(body)
    if (!parsed.success) {
      return NextResponse.json(
        { error: parsed.error.issues[0]?.message || "Password does not meet security requirements." },
        { status: 400 }
      )
    }

    const { currentPassword, newPassword } = parsed.data
    const user = await prisma.user.findUnique({
      where: { id: auth.userId },
      select: { id: true, password: true },
    })

    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 })
    }

    const hasExistingPassword = Boolean(user.password && user.password.length > 0)
    if (hasExistingPassword) {
      if (!currentPassword) {
        return NextResponse.json({ error: "Enter your current password to continue." }, { status: 400 })
      }
      const matches = await bcrypt.compare(currentPassword, user.password)
      if (!matches) {
        return NextResponse.json({ error: "Current password is incorrect." }, { status: 403 })
      }
      const sameAsOld = await bcrypt.compare(newPassword, user.password)
      if (sameAsOld) {
        return NextResponse.json(
          { error: "Choose a new password that differs from your current password." },
          { status: 400 }
        )
      }
    }

    const hashedPassword = await bcrypt.hash(newPassword, 12)
    await prisma.$transaction([
      prisma.user.update({
        where: { id: auth.userId },
        data: { password: hashedPassword },
      }),
      prisma.inAppNotification.create({
        data: {
          userId: auth.userId,
          title: "Security Alert: Password Updated",
          message: "Your DirectRoots account password was updated. If this wasn't you, reset your password immediately.",
          type: "ORDER_UPDATE",
          link: "/customer/security",
        },
      }),
    ])

    return NextResponse.json({
      success: true,
      message: hasExistingPassword
        ? "Password updated successfully."
        : "Account password has been set for email/password sign-in.",
    })
  } catch (error) {
    console.error("[POST /api/customer/security]", error)
    return NextResponse.json({ error: "Failed to update password." }, { status: 500 })
  }
}
