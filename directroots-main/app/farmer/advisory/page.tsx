"use client"

import { useState } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  CloudSun,
  Sprout,
  Mic,
  RefreshCw,
  Thermometer,
  Droplets,
  MapPin,
  Sparkles,
  Loader2,
  ArrowRight,
  Info,
} from "lucide-react"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

type WeatherPayload = {
  location: { lat: number; lng: number }
  current: {
    temperature_2m?: number
    relative_humidity_2m?: number
    precipitation?: number
    wind_speed_10m?: number
  }
  daily: {
    time?: string[]
    temperature_2m_max?: number[]
    temperature_2m_min?: number[]
    precipitation_probability_max?: number[]
  }
  provider: string
}

type HarvestAdviceResponse = {
  mode: string
  provider: string
  result: {
    readinessWindow?: string
    bestHarvestHours?: string
    storageSteps?: string[]
    weatherAdvice?: string
  }
}

type VoiceDraftResponse = {
  mode: string
  provider: string
  result: {
    name?: string
    category?: string
    quantity?: number
    unit?: string
    suggestedPrice?: number
    description?: string
  }
}

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Request failed")
    return res.json()
  })

export default function FarmerAdvisoryPage() {
  const { t, locale } = useLanguage()
  const router = useRouter()

  const { data: profile } = useSWR<{
    lat?: number | null
    lng?: number | null
    address?: string | null
    farmName?: string | null
  }>("/api/profile", fetcher)

  const lat = typeof profile?.lat === "number" ? profile.lat : 17.91331
  const lng = typeof profile?.lng === "number" ? profile.lng : 77.53011
  const isDefaultCoords = typeof profile?.lat !== "number" || typeof profile?.lng !== "number"

  const {
    data: weather,
    error: weatherError,
    isLoading: weatherLoading,
    mutate: refetchWeather,
  } = useSWR<WeatherPayload>(`/api/weather?lat=${lat}&lng=${lng}`, fetcher)

  const [crop, setCrop] = useState("Organic Tomatoes")
  const [daysUntilHarvest, setDaysUntilHarvest] = useState("2")
  const [customLocation, setCustomLocation] = useState<string | null>(null)
  const locationLabel = customLocation ?? profile?.address ?? ""
  const [harvestAdvice, setHarvestAdvice] = useState<HarvestAdviceResponse | null>(null)
  const [loadingAdvice, setLoadingAdvice] = useState(false)

  const [voiceInput, setVoiceInput] = useState("")
  const [voiceBusy, setVoiceBusy] = useState(false)
  const [voiceResult, setVoiceResult] = useState<string | null>(null)
  const [draftProduct, setDraftProduct] = useState<VoiceDraftResponse | null>(null)

  const handleGenerateHarvestAdvice = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!crop.trim()) return
    setLoadingAdvice(true)
    try {
      const res = await fetch("/api/innovation/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "harvest",
          payload: {
            crop: crop.trim(),
            days: Number(daysUntilHarvest) || 2,
            location: locationLabel || "Bidar, Karnataka",
            rainChance: weather?.daily?.precipitation_probability_max?.[0] ?? 15,
            maxTemp: weather?.daily?.temperature_2m_max?.[0] ?? 32,
          },
        }),
      })
      const data = await res.json()
      if (!res.ok) {
        toast.error(data.error || "Could not generate crop advisory")
        return
      }
      setHarvestAdvice(data)
    } catch {
      toast.error(t("Failed to run crop advisory request"))
    } finally {
      setLoadingAdvice(false)
    }
  }

  const handleRunVoiceCommand = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!voiceInput.trim()) return
    setVoiceBusy(true)
    setVoiceResult(null)
    setDraftProduct(null)
    try {
      const intentRes = await fetch("/api/voice-intent", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ transcript: voiceInput.trim(), language: "en-IN" }),
      })
      const intentData = await intentRes.json().catch(() => ({}))

      const routeMap: Record<string, string> = {
        farmer_dashboard: "/farmer",
        add_product: "/farmer/products/new",
        orders: "/farmer/orders",
        delivery_map: "/farmer/delivery-map",
        profile: "/profile",
        marketplace: "/marketplace",
      }

      if (intentData?.intent && routeMap[intentData.intent] && !voiceInput.toLowerCase().includes("draft")) {
        setVoiceResult(`Recognized intent "${intentData.intent}" (${intentData.source}). Opening ${routeMap[intentData.intent]}...`)
        router.push(routeMap[intentData.intent])
        return
      }

      const aiRes = await fetch("/api/innovation/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "voice",
          payload: { transcript: voiceInput.trim(), language: "en-IN" },
        }),
      })
      const aiData = await aiRes.json()
      if (aiRes.ok) {
        setDraftProduct(aiData)
        setVoiceResult(`Parsed listing draft via ${aiData.provider || aiData.mode}`)
      }
    } catch {
      toast.error(t("Voice command processing failed"))
    } finally {
      setVoiceBusy(false)
    }
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#354024] dark:text-foreground flex items-center gap-2">
            <CloudSun className="h-6 w-6 text-[#6B8E23]" />
            {t("Weather & Crop Advisory")} </h1>
          <p className="text-sm text-muted-foreground">
            {t("Live Open-Meteo farm forecast, harvest readiness guidance, and voice-to-listing assistant.")} </p>
        </div>
        <Link href="/farmer/crop-calendar">
          <Button variant="outline" size="sm" className="border-[#6B8E23] text-[#354024] gap-1.5">
            {t("Open Crop Calendar")} <ArrowRight className="h-3.5 w-3.5" />
          </Button>
        </Link>
      </div>

      {/* Live Weather Panel */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader className="flex flex-row items-center justify-between gap-4">
          <div>
            <CardTitle className="text-base font-bold text-[#354024] flex items-center gap-2">
              {t("Local Farm Weather Forecast")} <span className="rounded-full bg-[#6B8E23]/15 px-2.5 py-0.5 text-[10px] font-semibold text-[#354024]">
                {t("Open-Meteo Live Feed")} </span>
            </CardTitle>
            <CardDescription className="text-xs flex items-center gap-1 mt-1">
              <MapPin className="h-3.5 w-3.5 text-[#6B8E23]" />
              {t("Coordinates:")} {lat.toFixed(4)}, {lng.toFixed(4)}
              {isDefaultCoords && " (Using Bidar Regional Hub — confirm farm GPS in Profile for exact plot weather)"}
            </CardDescription>
          </div>
          <Button variant="outline" size="sm" onClick={() => refetchWeather()} className="gap-1.5 text-xs">
            <RefreshCw className="h-3.5 w-3.5" />
            {t("Refresh")} </Button>
        </CardHeader>
        <CardContent>
          {weatherLoading ? (
            <div className="flex py-8 items-center justify-center">
              <Loader2 className="h-6 w-6 animate-spin text-[#6B8E23]" />
            </div>
          ) : weatherError || !weather ? (
            <div className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-xs text-amber-800 flex items-center gap-2">
              <Info className="h-4 w-4 shrink-0" />
              {t("Live weather feed is temporarily unreachable from this environment. Check connectivity and click Refresh.")} </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-xl bg-[#FDFBF7] border border-[#E5D7C4] p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1">
                    <Thermometer className="h-3.5 w-3.5 text-[#6B8E23]" /> {t("Current Temp")} </p>
                  <p className="mt-1 text-2xl font-bold text-[#354024]">
                    {weather.current?.temperature_2m ?? "N/A"}°C
                  </p>
                </div>
                <div className="rounded-xl bg-[#FDFBF7] border border-[#E5D7C4] p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground flex items-center gap-1">
                    <Droplets className="h-3.5 w-3.5 text-sky-600" /> {t("Humidity")} </p>
                  <p className="mt-1 text-2xl font-bold text-[#354024]">
                    {weather.current?.relative_humidity_2m ?? "N/A"}%
                  </p>
                </div>
                <div className="rounded-xl bg-[#FDFBF7] border border-[#E5D7C4] p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t("Precipitation Now")}</p>
                  <p className="mt-1 text-2xl font-bold text-[#354024]">
                    {weather.current?.precipitation ?? 0} {t("mm")} </p>
                </div>
                <div className="rounded-xl bg-[#FDFBF7] border border-[#E5D7C4] p-3.5">
                  <p className="text-[11px] font-semibold uppercase text-muted-foreground">{t("Wind Speed")}</p>
                  <p className="mt-1 text-2xl font-bold text-[#354024]">
                    {weather.current?.wind_speed_10m ?? "N/A"} {t("km/h")} </p>
                </div>
              </div>

              {weather.daily?.time && weather.daily.time.length > 0 && (
                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-2.5">
                  {weather.daily.time.map((dateStr, idx) => (
                    <div
                      key={dateStr}
                      className="rounded-lg border border-[#E5D7C4]/80 bg-white p-2.5 text-center text-xs"
                    >
                      <p className="font-semibold text-[#354024]">
                        {new Date(dateStr).toLocaleDateString(locale, { weekday: "short", day: "numeric" })}
                      </p>
                      <p className="mt-1 font-bold text-foreground">
                        {weather.daily.temperature_2m_max?.[idx]}° / {weather.daily.temperature_2m_min?.[idx]}°
                      </p>
                      <p className="mt-0.5 text-[11px] text-sky-700">
                         {t("Rain:")} {weather.daily.precipitation_probability_max?.[idx] ?? 0}%
                      </p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </CardContent>
      </Card>

      {/* Bottom Split: Harvest Advisory & Voice Assistant */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#354024] flex items-center gap-2">
              <Sprout className="h-5 w-5 text-[#6B8E23]" />
              {t("Harvest Window & Crop Issue Planner")} </CardTitle>
            <CardDescription className="text-xs">
              {t("Uses Gemini AI when configured, or deterministic agronomic guidance fallback when offline.")} </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleGenerateHarvestAdvice} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="adv-crop" className="text-xs font-semibold">{t("Crop / Produce")}</Label>
                  <Input
                    id="adv-crop"
                    value={crop}
                    onChange={(e) => setCrop(e.target.value)}
                    placeholder={t("e.g., Red Onion, Ragi, Papaya")}
                    required
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="adv-days" className="text-xs font-semibold">{t("Days Until Planned Harvest")}</Label>
                  <Input
                    id="adv-days"
                    type="number"
                    min={0}
                    max={60}
                    value={daysUntilHarvest}
                    onChange={(e) => setDaysUntilHarvest(e.target.value)}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="adv-loc" className="text-xs font-semibold">{t("Farm Area (Taluk / District)")}</Label>
                <Input
                  id="adv-loc"
                  value={locationLabel}
                  onChange={(e) => setCustomLocation(e.target.value)}
                  placeholder={t("e.g., Basavakalyan, Bidar")}
                />
              </div>
              <Button
                type="submit"
                disabled={loadingAdvice}
                className="w-full bg-[#6B8E23] hover:bg-[#58761c] text-white gap-2"
              >
                <Sparkles className="h-4 w-4" />
                {loadingAdvice ? t("Generating Advisory...") : t("Generate Harvest & Weather Plan")}
              </Button>
            </form>

            {harvestAdvice && (
              <div className="rounded-xl border border-[#6B8E23]/40 bg-[#FDFBF7] p-4 text-xs space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-[#354024]">{t("Advisory Output")}</span>
                  <span className="rounded bg-[#E5D7C4]/70 px-2 py-0.5 text-[10px] font-semibold text-[#354024]">
                    {harvestAdvice.provider} ({harvestAdvice.mode})
                  </span>
                </div>
                {harvestAdvice.result?.readinessWindow && (
                  <p>
                    <strong>{t("Readiness Window:")}</strong> {harvestAdvice.result.readinessWindow}
                  </p>
                )}
                {harvestAdvice.result?.bestHarvestHours && (
                  <p>
                    <strong>{t("Best Harvest Hours:")}</strong> {harvestAdvice.result.bestHarvestHours}
                  </p>
                )}
                {harvestAdvice.result?.weatherAdvice && (
                  <p>
                    <strong>{t("Weather Note:")}</strong> {harvestAdvice.result.weatherAdvice}
                  </p>
                )}
                {Array.isArray(harvestAdvice.result?.storageSteps) &&
                  harvestAdvice.result.storageSteps.length > 0 && (
                    <div>
                      <strong>{t("Post-Harvest Care:")}</strong>
                      <ul className="mt-1 list-disc pl-4 space-y-0.5 text-muted-foreground">
                        {harvestAdvice.result.storageSteps.map((step, idx) => (
                          <li key={idx}>{step}</li>
                        ))}
                      </ul>
                    </div>
                  )}
              </div>
            )}
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs">
          <CardHeader>
            <CardTitle className="text-base font-bold text-[#354024] flex items-center gap-2">
              <Mic className="h-5 w-5 text-[#6B8E23]" />
              {t("Voice Command & Product Draft Console")} </CardTitle>
            <CardDescription className="text-xs">
              {t("Type a command in English or Kannada (or use the floating mic button anytime) to navigate or draft a product.")} </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <form onSubmit={handleRunVoiceCommand} className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="voice-cmd" className="text-xs font-semibold">{t("Voice / Text Transcript")}</Label>
                <Textarea
                  id="voice-cmd"
                  rows={3}
                  value={voiceInput}
                  onChange={(e) => setVoiceInput(e.target.value)}
                  placeholder={t("Try \"open my orders\", \"go to delivery map\", or \"draft 40 kg Organic Tomatoes at ₹30 per kg\"")}
                />
              </div>
              <Button
                type="submit"
                disabled={voiceBusy || !voiceInput.trim()}
                variant="outline"
                className="w-full border-[#6B8E23] text-[#354024] hover:bg-[#6B8E23]/10 gap-2"
              >
                <Mic className="h-4 w-4 text-[#6B8E23]" />
                {voiceBusy ? t("Processing...") : t("Run Voice Command")}
              </Button>
            </form>

            {voiceResult && (
              <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-xs text-emerald-900">
                {voiceResult}
              </div>
            )}

            {draftProduct?.result && (
              <div className="rounded-xl border border-[#E5D7C4] bg-[#FDFBF7] p-4 text-xs space-y-2">
                <p className="font-bold text-[#354024]">{t("Parsed Product Draft")}</p>
                <p>
                  <strong>{t("Name:")}</strong> {draftProduct.result.name || "Untitled"} ({draftProduct.result.category || "Vegetables"})
                </p>
                <p>
                  <strong>{t("Quantity & Rate:")}</strong> {draftProduct.result.quantity ?? 10} {draftProduct.result.unit || "kg"} @ ₹{draftProduct.result.suggestedPrice ?? 30}
                </p>
                <Link href="/farmer/products/new" className="inline-flex items-center gap-1 font-semibold text-[#6B8E23] hover:underline">
                  {t("Create Listing in Product Form")} <ArrowRight className="h-3.5 w-3.5" />
                </Link>
              </div>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
