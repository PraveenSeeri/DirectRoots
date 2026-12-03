"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  QrCode,
  Plus,
  Copy,
  ExternalLink,
  CheckCircle2,
  Loader2,
  MapPin,
  CalendarDays,
} from "lucide-react"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

type InnovationRecordRow = {
  id: number
  type: string
  title: string
  createdAt: string
  payload: {
    product?: string
    batchCode?: string
    harvestDate?: string
    quantity?: string | number
    location?: string
  } | null
}

type FarmerProductOpt = {
  id: number
  name: string
  category: string
  unit: string
}

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Request failed")
    return res.json()
  })

export default function FarmerTraceabilityPage() {
  const { t } = useLanguage()
  const { data: products } = useSWR<FarmerProductOpt[]>(
    "/api/farmer/products?includeInactive=true",
    fetcher
  )
  const { data: recordsResp, isLoading, mutate } = useSWR<{ records?: InnovationRecordRow[] }>(
    "/api/innovation/records?type=traceability",
    fetcher
  )

  const [selectedProductId, setSelectedProductId] = useState("")
  const [productName, setProductName] = useState("Organic Tomatoes")
  const [batchCode, setBatchCode] = useState(() => `DR-${Math.floor(1000 + Math.random() * 9000)}`)
  const [harvestDate, setHarvestDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [quantity, setQuantity] = useState("50")
  const [locationArea, setLocationArea] = useState("")
  const [savingBatch, setSavingBatch] = useState(false)

  const [eventBatchCode, setEventBatchCode] = useState("")
  const [eventType, setEventType] = useState("HARVESTED")
  const [eventLocation, setEventLocation] = useState("")
  const [eventNote, setEventNote] = useState("")
  const [savingEvent, setSavingEvent] = useState(false)

  const productNameCounts = useMemo(() => {
    const counts = new Map<string, number>()
    for (const p of Array.isArray(products) ? products : []) {
      const k = (p.name || "").trim().toLowerCase()
      counts.set(k, (counts.get(k) || 0) + 1)
    }
    return counts
  }, [products])

  const batches = useMemo(() => {
    const list = recordsResp?.records || []
    return list.filter((r) => r.type === "traceability" && r.payload?.batchCode)
  }, [recordsResp])

  const activeBatchCode = useMemo(() => {
    return (eventBatchCode || batches[0]?.payload?.batchCode || batchCode).trim().toUpperCase()
  }, [eventBatchCode, batches, batchCode])

  const handlePublishBatch = async (e: React.FormEvent) => {
    e.preventDefault()
    const cleanCode = batchCode.trim().toUpperCase()
    if (!cleanCode || Number(quantity) <= 0) {
      toast.error(t("Provide a valid batch code and positive harvest quantity."))
      return
    }
    setSavingBatch(true)
    try {
      const res = await fetch("/api/innovation/records", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          type: "traceability",
          title: `${productName} • ${cleanCode}`,
          payload: {
            product: productName,
            batchCode: cleanCode,
            harvestDate,
            quantity,
            location: locationArea.trim() || "Karnataka Farm Area",
          },
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || "Could not publish batch record")
        return
      }
      toast.success(`Batch ${cleanCode} published for QR traceability!`)
      setEventBatchCode(cleanCode)
      setBatchCode(`DR-${Math.floor(1000 + Math.random() * 9000)}`)
      mutate()
    } catch {
      toast.error(t("Failed to create batch record"))
    } finally {
      setSavingBatch(false)
    }
  }

  const handleAddEvent = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!activeBatchCode) {
      toast.error(t("Select or publish a batch code first."))
      return
    }
    setSavingEvent(true)
    try {
      const res = await fetch("/api/traceability/events", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          batchCode: activeBatchCode,
          eventType,
          location: eventLocation.trim() || locationArea.trim() || "Farm Packing Area",
          note: eventNote.trim() || `${eventType.replaceAll("_", " ")} verified by producer`,
        }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || "Could not add batch event")
        return
      }
      toast.success(`Event recorded on public passport ${activeBatchCode}`)
      setEventNote("")
    } catch {
      toast.error(t("Failed to record traceability event"))
    } finally {
      setSavingEvent(false)
    }
  }

  const copyTraceLink = (code: string) => {
    if (typeof window === "undefined") return
    const url = `${window.location.origin}/trace/${encodeURIComponent(code)}`
    navigator.clipboard?.writeText(url)
    toast.success(`Copied ${url}`)
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#354024] dark:text-foreground flex items-center gap-2">
          <QrCode className="h-6 w-6 text-[#6B8E23]" />
          {t("QR Farm-to-Home Traceability")} </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t("Publish harvest batch passports, print scannable QR codes linking to `/trace/[batchCode]`, and log verified handling milestones.")} </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Publish Batch Form */}
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#354024]">{t("Publish New Harvest Batch")}</CardTitle>
            <CardDescription className="text-xs">
              {t("Note: Enter general area (village/taluk) only so private farm address remains protected.")} </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handlePublishBatch} className="space-y-4">
              {Array.isArray(products) && products.length > 0 && (
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">{t("Pick From Your Catalog")}</Label>
                  <Select
                    value={selectedProductId}
                    onValueChange={(idVal) => {
                      setSelectedProductId(idVal)
                      const picked = products.find((p) => String(p.id) === idVal)
                      if (picked) setProductName(picked.name)
                    }}
                  >
                    <SelectTrigger className="text-xs">
                      <SelectValue placeholder={t("Optional: select an active product")} />
                    </SelectTrigger>
                    <SelectContent>
                      {products.map((p) => {
                        const isDup = (productNameCounts.get(p.name.trim().toLowerCase()) || 0) > 1
                        return (
                          <SelectItem key={p.id} value={String(p.id)}>
                            {isDup ? `${p.name} (${p.category} • #${p.id})` : `${p.name} (${p.category})`}
                          </SelectItem>
                        )
                      })}
                    </SelectContent>
                  </Select>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="tb-prod" className="text-xs font-semibold">{t("Product Name")}</Label>
                  <Input
                    id="tb-prod"
                    value={productName}
                    onChange={(e) => setProductName(e.target.value)}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tb-code" className="text-xs font-semibold">{t("Batch Code")}</Label>
                  <Input
                    id="tb-code"
                    value={batchCode}
                    onChange={(e) => setBatchCode(e.target.value.toUpperCase())}
                    required
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="tb-date" className="text-xs font-semibold">{t("Harvest Date")}</Label>
                  <Input
                    id="tb-date"
                    type="date"
                    value={harvestDate}
                    onChange={(e) => setHarvestDate(e.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="tb-qty" className="text-xs font-semibold">{t("Batch Quantity (kg/units)")}</Label>
                  <Input
                    id="tb-qty"
                    type="number"
                    min={1}
                    value={quantity}
                    onChange={(e) => setQuantity(e.target.value)}
                    required
                  />
                </div>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="tb-loc" className="text-xs font-semibold">{t("Origin Area (Village / Taluk)")}</Label>
                <Input
                  id="tb-loc"
                  placeholder={t("e.g., Aurad Taluk, Bidar District")}
                  value={locationArea}
                  onChange={(e) => setLocationArea(e.target.value)}
                />
              </div>

              <Button
                type="submit"
                disabled={savingBatch}
                className="w-full bg-[#6B8E23] hover:bg-[#58761c] text-white gap-2"
              >
                <Plus className="h-4 w-4" />
                {savingBatch ? t("Publishing Batch...") : t("Publish Batch & Generate QR")}
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Log Batch Event + Live Preview */}
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#354024]">{t("Add Batch Journey Event")}</CardTitle>
            <CardDescription className="text-xs">
              {t("Append dated handling steps displayed on the public customer QR scan page.")} </CardDescription>
          </CardHeader>
          <CardContent className="space-y-5">
            <form onSubmit={handleAddEvent} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">{t("Target Batch Code")}</Label>
                  <Input
                    value={eventBatchCode || activeBatchCode}
                    onChange={(e) => setEventBatchCode(e.target.value.toUpperCase())}
                    placeholder="DR-1001"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label className="text-xs font-semibold">{t("Event Stage")}</Label>
                  <Select value={eventType} onValueChange={setEventType}>
                    <SelectTrigger className="text-xs">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="HARVESTED">{t("HARVESTED")}</SelectItem>
                      <SelectItem value="QUALITY_CHECK">{t("QUALITY CHECK")}</SelectItem>
                      <SelectItem value="PACKED">{t("PACKED")}</SelectItem>
                      <SelectItem value="DISPATCHED">{t("DISPATCHED")}</SelectItem>
                      <SelectItem value="RECEIVED">{t("RECEIVED AT HUB")}</SelectItem>
                    </SelectContent>
                  </Select>
                </div>
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">{t("Handling Location")}</Label>
                <Input
                  value={eventLocation}
                  onChange={(e) => setEventLocation(e.target.value)}
                  placeholder={t("e.g., Farm Grading Shed, Bidar")}
                />
              </div>

              <div className="space-y-1.5">
                <Label className="text-xs font-semibold">{t("Producer Note")}</Label>
                <Input
                  value={eventNote}
                  onChange={(e) => setEventNote(e.target.value)}
                  placeholder={t("e.g., Hand-sorted, cooled, packed in ventilated crates")}
                />
              </div>

              <Button
                type="submit"
                disabled={savingEvent}
                variant="outline"
                className="w-full border-[#6B8E23] text-[#354024] hover:bg-[#6B8E23]/10 gap-2"
              >
                <CheckCircle2 className="h-4 w-4 text-[#6B8E23]" />
                {savingEvent ? t("Recording Event...") : t("Record Journey Event")}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>

      {/* Published Batches Directory */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-bold text-[#354024]">
            {t("Published Batch Passports (")}{batches.length})
          </CardTitle>
        </CardHeader>
        <CardContent>
          {isLoading ? (
            <div className="flex py-8 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#6B8E23]" />
            </div>
          ) : batches.length === 0 ? (
            <div className="py-10 text-center text-xs text-muted-foreground">
              {t("No traceability batches recorded yet. Publish your first harvest batch above.")} </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {batches.map((b) => {
                const code = String(b.payload?.batchCode || "")
                const qrUrl =
                  typeof window !== "undefined"
                    ? `${window.location.origin}/trace/${encodeURIComponent(code)}`
                    : `/trace/${encodeURIComponent(code)}`
                return (
                  <div
                    key={b.id}
                    className="rounded-xl border border-[#E5D7C4] bg-white p-4 flex flex-col justify-between gap-3"
                  >
                    <div className="flex items-start gap-3">
                      {/* eslint-disable-next-line @next/next/no-img-element */}
                      <img
                        src={`https://api.qrserver.com/v1/create-qr-code/?size=110x110&data=${encodeURIComponent(qrUrl)}`}
                        alt={`QR for ${code}`}
                        width={76}
                        height={76}
                        className="rounded-lg border border-[#E5D7C4] shrink-0"
                      />
                      <div className="min-w-0 text-xs space-y-1">
                        <span className="inline-block rounded bg-[#354024] px-2 py-0.5 text-[10px] font-bold text-white">
                          {code}
                        </span>
                        <p className="font-bold text-sm text-[#354024] truncate">
                          {b.payload?.product || b.title}
                        </p>
                        <p className="text-muted-foreground flex items-center gap-1">
                          <CalendarDays className="h-3 w-3" /> {b.payload?.harvestDate || "Recorded"} • {b.payload?.quantity || "-"} kg
                        </p>
                        <p className="text-muted-foreground flex items-center gap-1 truncate">
                          <MapPin className="h-3 w-3 shrink-0" /> {b.payload?.location || "Farm Area"}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t border-border pt-2.5">
                      <Button
                        type="button"
                        variant="ghost"
                        size="sm"
                        onClick={() => copyTraceLink(code)}
                        className="h-7 text-xs gap-1 text-[#354024]"
                      >
                        <Copy className="h-3 w-3" />  {t("Copy Link")} </Button>
                      <Link href={`/trace/${encodeURIComponent(code)}`} target="_blank">
                        <Button
                          size="sm"
                          variant="outline"
                          className="h-7 text-xs gap-1 border-[#6B8E23] text-[#354024]"
                        >
                           {t("Open Passport")} <ExternalLink className="h-3 w-3" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                )
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
