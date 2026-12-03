import { TraceBatchView } from "@/components/trace-batch-view"

async function getBatch(code: string) {
  try {
    const base = process.env.NEXTAUTH_URL || "http://localhost:3000"
    const response = await fetch(`${base}/api/innovation/trace/${encodeURIComponent(code)}`, { cache: "no-store" })
    if (!response.ok) return null
    return (await response.json()).batch
  } catch {
    return null
  }
}

export default async function TracePage({ params }: { params: Promise<{ batchCode: string }> }) {
  const { batchCode } = await params
  const batch = await getBatch(batchCode)
  return <TraceBatchView batch={batch} batchCode={batchCode} />
}
