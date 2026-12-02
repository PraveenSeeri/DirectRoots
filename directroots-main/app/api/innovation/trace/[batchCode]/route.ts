import { NextResponse } from "next/server"
import { prisma } from "@/lib/prisma"

interface TraceRecordPayload {
  product?: string
  batchCode?: string
  harvestDate?: string
  quantity?: number | string
  location?: string
  [key: string]: unknown
}

export async function GET(_req: Request, context: { params: Promise<{ batchCode: string }> }) {
  const { batchCode } = await context.params
  const records = await prisma.innovationRecord.findMany({ where: { type: "traceability" }, orderBy: { createdAt: "desc" }, take: 300 })
  const match = records.find((record) => {
    const payload = record.payload as TraceRecordPayload | null
    return String(payload?.batchCode || "").toLowerCase() === decodeURIComponent(batchCode).toLowerCase()
  })
  if (!match) return NextResponse.json({ error: "Batch not found. The farmer may not have published this batch yet." }, { status: 404 })
  const p = (match.payload || {}) as TraceRecordPayload
  const events = await prisma.traceabilityEvent.findMany({ where: { batchCode: String(p.batchCode).toUpperCase() }, orderBy: { occurredAt: "asc" }, include: { producer: { select: { name: true, farmName: true } } } })
  return NextResponse.json({ batch: { product: p.product, batchCode: p.batchCode, harvestDate: p.harvestDate, quantity: p.quantity, location: p.location, recordedAt: match.createdAt, events, verification: "Producer-recorded information; not independent certification." } })
}

