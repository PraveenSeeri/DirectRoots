import { NextResponse } from "next/server"
import { v2 as cloudinary } from "cloudinary"
import { prisma } from "@/lib/prisma"
import { checkRateLimit } from "@/lib/rate-limit"
import { requireCustomerSession } from "@/lib/customer-data"

cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET,
})

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "image/webp"])
const MAX_AVATAR_BYTES = 2 * 1024 * 1024

function isValidImageBuffer(buffer: Buffer, mimeType: string): boolean {
  if (buffer.length < 12) return false
  if (mimeType === "image/jpeg") return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff
  if (mimeType === "image/png") return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47
  if (mimeType === "image/webp") {
    return (
      buffer[0] === 0x52 &&
      buffer[1] === 0x49 &&
      buffer[2] === 0x46 &&
      buffer[3] === 0x46 &&
      buffer[8] === 0x57 &&
      buffer[9] === 0x45 &&
      buffer[10] === 0x42 &&
      buffer[11] === 0x50
    )
  }
  return false
}

export async function POST(req: Request) {
  const auth = await requireCustomerSession()
  if (auth.errorResponse) return auth.errorResponse

  const rateLimit = checkRateLimit(req, `customer-avatar:${auth.userId}`, 10, 5 * 60)
  if (!rateLimit.allowed) {
    return NextResponse.json(
      { error: `Too many avatar upload attempts. Wait ${rateLimit.retryAfter} seconds.` },
      { status: 429 }
    )
  }

  const cloudName = process.env.CLOUDINARY_CLOUD_NAME?.trim()
  if (!cloudName || cloudName === "your-cloud-name" || !process.env.CLOUDINARY_API_KEY || !process.env.CLOUDINARY_API_SECRET) {
    return NextResponse.json(
      { error: "Direct image upload storage is not configured in this environment. You can paste a valid HTTPS image URL instead." },
      { status: 503 }
    )
  }

  try {
    const formData = await req.formData()
    const file = formData.get("file") as File | null
    if (!file) {
      return NextResponse.json({ error: "No image file provided." }, { status: 400 })
    }

    const mimeType = file.type.toLowerCase().trim()
    if (!ALLOWED_MIME_TYPES.has(mimeType)) {
      return NextResponse.json({ error: "Only JPEG, PNG, and WebP images are permitted." }, { status: 400 })
    }

    if (file.size > MAX_AVATAR_BYTES) {
      return NextResponse.json({ error: "Profile image must be under 2 MB." }, { status: 400 })
    }

    const buffer = Buffer.from(await file.arrayBuffer())
    if (!isValidImageBuffer(buffer, mimeType)) {
      return NextResponse.json({ error: "File signature does not match an allowed image format." }, { status: 400 })
    }

    const base64 = `data:${mimeType};base64,${buffer.toString("base64")}`
    const result = await cloudinary.uploader.upload(base64, {
      folder: "directroots/avatars",
      resource_type: "image",
      allowed_formats: ["jpg", "jpeg", "png", "webp"],
      transformation: [{ width: 400, height: 400, crop: "fill", gravity: "face" }, { quality: "auto" }],
    })

    await prisma.user.update({
      where: { id: auth.userId },
      data: { profileImage: result.secure_url },
    })

    return NextResponse.json({ url: result.secure_url }, { status: 201 })
  } catch (error) {
    console.error("[POST /api/customer/avatar]", error)
    return NextResponse.json({ error: "Failed to upload avatar image." }, { status: 500 })
  }
}
