"use client"

import { Suspense, useRef, useState } from "react"
import Link from "next/link"
import { useSearchParams } from "next/navigation"
import { QrCode, Search, Camera, CheckCircle2, AlertCircle, MapPin, Sprout, Calendar, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

interface TraceabilityPayload {
  batchCode: string
  product?: {
    id: number
    name: string
    category: string
    unit: string
    isOrganic: boolean
    harvestDate: string | null
  } | null
  farmer?: {
    name: string
    farmName: string | null
    location: string
  } | null
  events: Array<{
    id: number
    stage: string
    notes: string | null
    location: string | null
    recordedAt: string
  }>
}

function TraceabilityContent() {
  const { t, locale } = useLanguage()
  const searchParams = useSearchParams()
  const [batchInput, setBatchInput] = useState(searchParams.get("batch") || "")
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [traceData, setTraceData] = useState<TraceabilityPayload | null>(null)
  const [scanning, setScanning] = useState(false)
  const videoRef = useRef<HTMLVideoElement | null>(null)

  const lookupBatch = async (codeRaw?: string) => {
    const clean = (codeRaw ?? batchInput).trim()
    if (!clean) {
      toast.error(t("Enter a batch code or scan a QR code."))
      return
    }

    // Extract batch code cleanly if a full trace URL was scanned
    const urlMatch = clean.match(/\/trace\/([A-Za-z0-9_-]+)/i)
    const code = urlMatch ? urlMatch[1] : clean

    setBatchInput(code)
    setLoading(true)
    setErrorMsg(null)
    setTraceData(null)
    try {
      const res = await fetch(`/api/innovation/trace/${encodeURIComponent(code)}`)
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Batch code not recognized on DirectRoots.")
      setTraceData(payload)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Could not verify batch code.")
    } finally {
      setLoading(false)
    }
  }

  const startQrScan = async () => {
    if (scanning) {
      setScanning(false)
      const stream = videoRef.current?.srcObject as MediaStream | null
      stream?.getTracks().forEach((t) => t.stop())
      return
    }

    const BarcodeDetectorCtor = (
      window as unknown as {
        BarcodeDetector?: new (opts: { formats: string[] }) => {
          detect: (src: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>>
        }
      }
    ).BarcodeDetector

    if (!BarcodeDetectorCtor || !navigator.mediaDevices?.getUserMedia) {
      toast.info(t("Browser QR camera scanner is unavailable here. Enter the batch code manually below."))
      return
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } })
      setScanning(true)
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      const detector = new BarcodeDetectorCtor({ formats: ["qr_code"] })
      const timer = window.setInterval(async () => {
        if (!videoRef.current) return
        try {
          const detected = await detector.detect(videoRef.current)
          const raw = detected?.[0]?.rawValue
          if (raw) {
            window.clearInterval(timer)
            stream.getTracks().forEach((t) => t.stop())
            setScanning(false)
            lookupBatch(raw)
          }
        } catch {
          // continue scanning
        }
      }, 600)
    } catch {
      setScanning(false)
      toast.error(t("Camera access denied or unavailable. Enter the batch code manually."))
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816] flex items-center gap-2">
          <QrCode className="h-6 w-6 text-[#6B8E23]" /> {t("QR Product Traceability")} </h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Verify producer-recorded harvest and farm origin batches using a QR code or batch identifier.")} </p>
      </div>

      <Card className="border-[#E5D7C4] bg-white">
        <CardContent className="p-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              lookupBatch()
            }}
            className="flex flex-col gap-2 sm:flex-row"
          >
            <label htmlFor="trace-batch-code" className="sr-only">
              {t("Batch code or QR URL")} </label>
            <Input
              id="trace-batch-code"
              value={batchInput}
              onChange={(e) => setBatchInput(e.target.value)}
              placeholder={t("Enter batch code (e.g. DR-BIDAR-001)")}
              className="flex-1 border-[#E5D7C4]"
            />
            <Button type="button" variant="outline" onClick={startQrScan} className="gap-1.5 border-[#E5D7C4]">
              <Camera className="h-4 w-4 text-[#6B8E23]" /> {scanning ? t("Stop Camera") : t("Scan QR")}
            </Button>
            <Button type="submit" disabled={loading} className="gap-1.5 bg-[#6B8E23] hover:bg-[#57751c] text-white">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
              {t("Verify Batch")} </Button>
          </form>

          {scanning && (
            <div className="overflow-hidden rounded-xl border border-[#6B8E23] bg-black">
              <video ref={videoRef} className="max-h-64 w-full object-cover" muted playsInline />
            </div>
          )}
        </CardContent>
      </Card>

      {errorMsg && (
        <Card className="border-rose-200 bg-rose-50/70">
          <CardContent className="p-5 flex items-start gap-3 text-sm text-rose-800">
            <AlertCircle className="h-5 w-5 shrink-0 text-rose-600 mt-0.5" />
            <div>
              <p className="font-bold">{t("QR / Batch Code Not Recognized")}</p>
              <p className="text-xs mt-0.5">{errorMsg}</p>
            </div>
          </CardContent>
        </Card>
      )}

      {traceData && (
        <Card className="border-[#6B8E23]/40 bg-white">
          <CardHeader className="border-b border-[#F0EAE0]">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CardTitle className="text-base flex items-center gap-2 text-[#1D2816]">
                <CheckCircle2 className="h-5 w-5 text-[#6B8E23]" />
                {t("Batch Recognized:")} {traceData.batchCode}
              </CardTitle>
              <Link href={`/trace/${encodeURIComponent(traceData.batchCode)}`} className="text-xs font-semibold text-[#6B8E23] hover:underline">
                {t("Open Public Batch Certificate")} </Link>
            </div>
          </CardHeader>
          <CardContent className="p-5 space-y-4">
            {traceData.product && (
              <div className="rounded-xl bg-[#F8F5F0] p-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <Link href={`/marketplace/${traceData.product.id}`} className="font-bold text-base text-[#1D2816] hover:text-[#6B8E23]">
                    {traceData.product.name}
                  </Link>
                  <p className="text-xs text-[#5e6b54]">
                    {traceData.product.category}
                    {traceData.product.isOrganic ? t("· Organic Produce") : ""}
                  </p>
                </div>
                {traceData.farmer && (
                  <p className="text-xs text-[#354024] flex items-center gap-1.5">
                    <MapPin className="h-3.5 w-3.5 text-[#6B8E23]" />
                    {traceData.farmer.farmName || traceData.farmer.name} · {traceData.farmer.location}
                  </p>
                )}
              </div>
            )}

            <div className="space-y-3">
              <p className="text-xs font-bold uppercase text-[#5e6b54]">
                {t("Producer-Recorded Supply Chain Events (")}{traceData.events.length})
              </p>
              {traceData.events.length === 0 ? (
                <p className="text-sm text-[#5e6b54]">{t("No timeline events recorded for this batch.")}</p>
              ) : (
                traceData.events.map((ev) => (
                  <div key={ev.id} className="flex gap-3 rounded-xl border border-[#E5D7C4] p-3.5">
                    <Sprout className="h-4 w-4 shrink-0 text-[#6B8E23] mt-0.5" />
                    <div className="space-y-0.5 text-xs">
                      <p className="font-bold text-[#1D2816] text-sm">{ev.stage}</p>
                      {ev.notes && <p className="text-[#5e6b54]">{ev.notes}</p>}
                      <p className="text-[11px] text-[#8a947d] flex items-center gap-2 pt-0.5">
                        <Calendar className="h-3 w-3" />
                        {new Date(ev.recordedAt).toLocaleString(locale)}
                        {ev.location ? ` · ${ev.location}` : ""}
                      </p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </CardContent>
        </Card>
      )}
    </div>
  )
}

export default function CustomerTraceabilityPage() {
  const { t } = useLanguage()
  return (
    <Suspense fallback={<div className="py-12 text-center text-sm text-[#5e6b54]">{t("Loading QR traceability...")}</div>}>
      <TraceabilityContent />
    </Suspense>
  )
}
