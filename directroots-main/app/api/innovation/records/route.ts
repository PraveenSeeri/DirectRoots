import { NextResponse } from "next/server"
import { getServerSession } from "next-auth/next"
import { authOptions } from "@/app/api/auth/[...nextauth]/route"
import { prisma } from "@/lib/prisma"

const allowedTypes = new Set(["harvest", "price", "traceability", "group-order", "recipe", "assistant", "voice"])

export async function GET() {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ records: [], persistence: "local-demo" })
  const records = await prisma.innovationRecord.findMany({
    where: {
      userId: Number(session.user.id),
      NOT: { type: { startsWith: "customer-" } },
    },
    orderBy: { updatedAt: "desc" },
    take: 100,
  })
  return NextResponse.json({ records, persistence: "database" })
}

export async function POST(req: Request) {
  const session = await getServerSession(authOptions)
  if (!session?.user?.id) return NextResponse.json({ error: "Sign in to save your records to your account. Demo mode remains available locally." }, { status: 401 })
  try {
    const body = await req.json()
    const type = String(body.type || "")
    const role = session.user.role || ""
    if (["harvest", "price", "traceability", "voice"].includes(type) && !["FARMER", "ARTISAN", "ADMIN"].includes(role)) {
      return NextResponse.json({ error: "This feature is available to producers." }, { status: 403 })
    }
    const title = String(body.title || "").trim().slice(0, 120)
    const payload = body.payload
    if (!allowedTypes.has(type) || !title || !payload || typeof payload !== "object" || JSON.stringify(payload).length > 12000) {
      return NextResponse.json({ error: "Invalid feature record." }, { status: 400 })
    }
    const record = await prisma.innovationRecord.create({
      data: { userId: Number(session.user.id), type, title, payload },
    })
    return NextResponse.json({ record }, { status: 201 })
  } catch {
    return NextResponse.json({ error: "Unable to save this record. Check your database connection and run the DirectRoots 2.0 migration." }, { status: 500 })
  }
}
