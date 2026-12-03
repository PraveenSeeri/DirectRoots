"use client"

import Link from "next/link"
import { Leaf, MapPin, Package, CalendarDays, ArrowLeft, ShieldCheck } from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"

export interface TraceEventDetails {
  location?: string
  note?: string
}

export interface TraceEventProducer {
  name?: string
  farmName?: string
}

export interface TraceEvent {
  id: number | string
  eventType: string
  occurredAt: string | Date
  producer?: TraceEventProducer
  details?: TraceEventDetails
}

export interface TraceBatch {
  product: string
  batchCode: string
  harvestDate?: string | null
  quantity: number | string
  location?: string | null
  recordedAt: string | Date
  events?: TraceEvent[]
}

export function TraceBatchView({ batch, batchCode }: { batch: TraceBatch | null; batchCode: string }) {
  const { t, locale } = useLanguage()

  const summaryCards = batch
    ? [
        { label: t("Harvest date"), value: batch.harvestDate || t("Not recorded"), icon: CalendarDays },
        { label: t("Recorded quantity"), value: `${batch.quantity} ${t("kg")}`, icon: Package },
        { label: t("Farm area"), value: batch.location || t("Not provided"), icon: MapPin },
        { label: t("Record created"), value: new Date(batch.recordedAt).toLocaleDateString(locale), icon: ShieldCheck },
      ]
    : []

  return (
    <main className="min-h-[75vh] bg-[#f5f7f1] px-5 py-14 text-[#183729]">
      <div className="mx-auto max-w-2xl">
        <Link href="/innovation" className="mb-8 inline-flex items-center gap-2 text-sm font-semibold text-[#1e6a4b]">
          <ArrowLeft size={16} /> {t("DirectRoots Innovation Studio")}
        </Link>
        <div className="rounded-3xl border border-[#e0e9dd] bg-white p-8 shadow-sm">
          <div className="mb-6 flex h-12 w-12 items-center justify-center rounded-2xl bg-[#eaf3e9] text-[#1e6a4b]">
            <Leaf size={25} />
          </div>
          <p className="text-xs font-bold tracking-[.18em] text-[#819084]">{t("FARM-TO-HOME TRACEABILITY")}</p>
          {batch ? (
            <>
              <h1 className="mt-2 text-3xl font-bold">{batch.product}</h1>
              <p className="mt-2 text-sm text-[#718074]">{t("Batch ID:")} {batch.batchCode}</p>
              <div className="mt-8 grid gap-4 sm:grid-cols-2">
                {summaryCards.map((item) => (
                  <div key={item.label} className="rounded-xl bg-[#f5f8f3] p-4">
                    <div className="flex items-center gap-2 text-xs text-[#829084]">
                      <item.icon size={15} />
                      {item.label}
                    </div>
                    <strong className="mt-2 block text-sm">{item.value}</strong>
                  </div>
                ))}
              </div>
              {batch.events && batch.events.length > 0 && (
                <section className="mt-7">
                  <h2 className="text-lg font-bold">{t("Recorded batch journey")}</h2>
                  <ol className="mt-4 space-y-3">
                    {batch.events.map((event) => (
                      <li key={event.id} className="rounded-xl border border-[#e0e9dd] bg-[#fbfcfa] p-4">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <strong className="text-sm">{t(String(event.eventType).replaceAll("_", " "))}</strong>
                          <time className="text-xs text-[#819084]">{new Date(event.occurredAt).toLocaleString(locale)}</time>
                        </div>
                        <p className="mt-1 text-xs text-[#718074]">
                          {t("Recorded by")} {event.producer?.farmName || event.producer?.name || t("Producer")}
                        </p>
                        {event.details?.location && (
                          <p className="mt-1 text-sm">{t("Location:")} {event.details.location}</p>
                        )}
                        {event.details?.note && <p className="mt-1 text-sm">{event.details.note}</p>}
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              <div className="mt-7 rounded-xl bg-[#f3f7f0] p-4 text-xs leading-6 text-[#708072]">
                {t("This page displays information recorded by the producer. It is not an independent certification of farming practices, product quality or food safety.")}
              </div>
            </>
          ) : (
            <>
              <h1 className="mt-2 text-3xl font-bold">{t("Batch not found")}</h1>
              <p className="mt-3 text-sm leading-6 text-[#718074]">
                {t("We could not find a published traceability record for")} <strong>{batchCode}</strong>.{" "}
                {t("Check the QR code or ask the producer to publish the batch.")}
              </p>
            </>
          )}
        </div>
      </div>
    </main>
  )
}
