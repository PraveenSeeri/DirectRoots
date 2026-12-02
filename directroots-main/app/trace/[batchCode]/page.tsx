import Link from "next/link"
import { Leaf, MapPin, Package, CalendarDays, ArrowLeft, ShieldCheck } from "lucide-react"

interface TraceEventDetails {
  location?: string
  note?: string
}

interface TraceEventProducer {
  name?: string
  farmName?: string
}

interface TraceEvent {
  id: number | string
  eventType: string
  occurredAt: string | Date
  producer?: TraceEventProducer
  details?: TraceEventDetails
}

async function getBatch(code: string) {
  try {
    const base = process.env.NEXTAUTH_URL || "http://localhost:3000"
    const response = await fetch(`${base}/api/innovation/trace/${encodeURIComponent(code)}`, { cache: "no-store" })
    if (!response.ok) return null
    return (await response.json()).batch
  } catch { return null }
}

export default async function TracePage({ params }: { params: Promise<{ batchCode: string }> }) {
  const { batchCode } = await params
  const batch = await getBatch(batchCode)
  return <main className="min-h-[75vh] bg-[#f5f7f1] px-5 py-14 text-[#183729]"><div className="mx-auto max-w-2xl"><Link href="/innovation" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-[#1e6a4b]"><ArrowLeft size={16}/> DirectRoots Innovation Studio</Link><div className="rounded-3xl border border-[#e0e9dd] bg-white p-8 shadow-sm"><div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf3e9] text-[#1e6a4b]"><Leaf size={25}/></div><p className="text-xs font-bold tracking-[.18em] text-[#819084]">FARM-TO-HOME TRACEABILITY</p>{batch ? <><h1 className="mt-2 text-3xl font-bold">{batch.product}</h1><p className="mt-2 text-sm text-[#718074]">Batch ID: {batch.batchCode}</p><div className="mt-8 grid gap-4 sm:grid-cols-2">{[{ label:"Harvest date", value:batch.harvestDate || "Not recorded", icon:CalendarDays },{label:"Recorded quantity",value:`${batch.quantity} kg`,icon:Package},{label:"Farm area",value:batch.location || "Not provided",icon:MapPin},{label:"Record created",value:new Date(batch.recordedAt).toLocaleDateString("en-IN"),icon:ShieldCheck}].map(item=><div key={item.label} className="rounded-xl bg-[#f5f8f3] p-4"><div className="flex items-center gap-2 text-xs text-[#829084]"><item.icon size={15}/>{item.label}</div><strong className="mt-2 block text-sm">{item.value}</strong></div>)}</div>{batch.events?.length > 0 && <section className="mt-7"><h2 className="text-lg font-bold">Recorded batch journey</h2><ol className="mt-4 space-y-3">{batch.events.map((event: TraceEvent) => <li key={event.id} className="rounded-xl border border-[#e0e9dd] bg-[#fbfcfa] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><strong className="text-sm">{String(event.eventType).replaceAll("_", " ")}</strong><time className="text-xs text-[#819084]">{new Date(event.occurredAt).toLocaleString("en-IN")}</time></div><p className="mt-1 text-xs text-[#718074]">Recorded by {event.producer?.farmName || event.producer?.name || "Producer"}</p>{event.details?.location && <p className="mt-1 text-sm">Location: {event.details.location}</p>}{event.details?.note && <p className="mt-1 text-sm">{event.details.note}</p>}</li>)}</ol></section>}<div className="mt-7 rounded-xl bg-[#f3f7f0] p-4 text-xs leading-6 text-[#708072]">This page displays information recorded by the producer. It is not an independent certification of farming practices, product quality or food safety.</div></> : <><h1 className="mt-2 text-3xl font-bold">Batch not found</h1><p className="mt-3 text-sm leading-6 text-[#718074]">We could not find a published traceability record for <strong>{batchCode}</strong>. Check the QR code or ask the producer to publish the batch.</p></>}</div></div></main>
}
