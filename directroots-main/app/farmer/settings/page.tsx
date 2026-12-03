"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  Settings,
  Languages,
  MapPin,
  Store,
  UserCog,
  ShieldCheck,
  CheckCircle2,
  AlertTriangle,
  ExternalLink,
  Loader2,
  Clock,
  Radio,
} from "lucide-react"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"
import { hasConfirmedLocation } from "@/lib/location"
import { FarmerAvailability, AVAILABILITY_LABELS } from "@/lib/farmer-availability"

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to load profile settings")
    return res.json()
  })

export default function FarmerSettingsPage() {
  const { t } = useLanguage()
  const { data: session } = useSession()
  const { language, setLanguage } = useLanguage()

  const { data: profile, isLoading } = useSWR<{
    id: number
    name: string
    email: string
    farmName: string | null
    bio: string | null
    address: string | null
    lat: number | null
    lng: number | null
    role: string
  }>("/api/profile", fetcher)

  const { data: availData, mutate: mutateAvail } = useSWR<{ availability: FarmerAvailability }>(
    "/api/farmer/availability",
    fetcher
  )
  const [isUpdatingAvail, setIsUpdatingAvail] = useState(false)

  const currentAvailability = availData?.availability || "AVAILABLE"

  const handleUpdateAvailability = async (newStatus: FarmerAvailability) => {
    if (newStatus === currentAvailability) return
    setIsUpdatingAvail(true)
    try {
      const res = await fetch("/api/farmer/availability", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ availability: newStatus }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to update availability")
      await mutateAvail()
      toast.success(data.message || `Storefront availability set to ${AVAILABILITY_LABELS[newStatus].label}`)
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "Error updating availability")
    } finally {
      setIsUpdatingAvail(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
      </div>
    )
  }

  const confirmedLocation = profile ? hasConfirmedLocation(profile) : false
  const storefrontUrl = session?.user?.id ? `/producers/${session.user.id}` : "/marketplace"

  return (
    <div className="mx-auto max-w-4xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#354024] dark:text-foreground flex items-center gap-2">
          <Settings className="h-6 w-6 text-[#6B8E23]" />
          {t("Farmer Dashboard Settings")} </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t("Configure language preferences, manage storefront availability, and verify your GPS discovery readiness.")} </p>
      </div>

      {/* Storefront Availability & Order Status */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader>
          <div className="flex items-center justify-between">
            <CardTitle className="text-base font-bold text-[#354024] flex items-center gap-2">
              <Radio className="h-5 w-5 text-[#6B8E23]" />
              {t("Storefront Availability & Order Status")} </CardTitle>
            <span
              className={`text-xs px-2.5 py-1 rounded-full border font-semibold ${
                AVAILABILITY_LABELS[currentAvailability].badgeClass
              }`}
            >
              {t(AVAILABILITY_LABELS[currentAvailability].label)}
            </span>
          </div>
          <CardDescription className="text-xs">
            {t("Control order acceptance and customer visibility without affecting your product inventory, stock levels, or active listings.")} </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3">
          <div className="grid gap-3 sm:grid-cols-3">
            {(
              [
                {
                  key: "AVAILABLE" as const,
                  title: "Available",
                  desc: "Accepting new orders normally.",
                  icon: CheckCircle2,
                  activeColor: "border-emerald-600 bg-emerald-50/70 text-emerald-950",
                },
                {
                  key: "TEMPORARILY_AWAY" as const,
                  title: "Temporarily Away",
                  desc: "Orders accepted; buyers are alerted about delivery delays.",
                  icon: Clock,
                  activeColor: "border-amber-600 bg-amber-50/70 text-amber-950",
                },
                {
                  key: "NOT_ACCEPTING_ORDERS" as const,
                  title: "Not Accepting Orders",
                  desc: "Catalog stays discoverable, but purchasing is disabled.",
                  icon: AlertTriangle,
                  activeColor: "border-rose-600 bg-rose-50/70 text-rose-950",
                },
              ] as const
            ).map((item) => {
              const Icon = item.icon
              const isSelected = currentAvailability === item.key
              return (
                <button
                  key={item.key}
                  type="button"
                  disabled={isUpdatingAvail}
                  onClick={() => handleUpdateAvailability(item.key)}
                  className={`flex flex-col text-left p-3.5 rounded-xl border transition-all cursor-pointer ${
                    isSelected
                      ? `${item.activeColor} ring-2 ring-offset-1 ring-current`
                      : "border-stone-200 bg-white hover:bg-stone-50 text-stone-700"
                  }`}
                >
                  <div className="flex items-center gap-2 mb-1.5">
                    <Icon className="h-4 w-4 shrink-0" />
                    <span className="font-bold text-xs">{t(item.title)}</span>
                  </div>
                  <p className="text-[11px] text-stone-500 leading-snug">{t(item.desc)}</p>
                </button>
              )
            })}
          </div>
          <p className="text-[11px] text-stone-500 italic pt-1">
            {t("Changing availability updates your public storefront status in real time. Your products and inventory counts are never modified or deleted.")} </p>
        </CardContent>
      </Card>

      {/* Language Preference */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-bold text-[#354024] flex items-center gap-2">
            <Languages className="h-5 w-5 text-[#6B8E23]" />
            {t("Interface & Voice Language")} </CardTitle>
          <CardDescription className="text-xs">
            {t("Choose between English and Kannada (ಕನ್ನಡ) across labels and farmer workflows.")} </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-wrap gap-3">
          <Button
            type="button"
            variant={language === "en" ? "default" : "outline"}
            onClick={() => setLanguage("en")}
            className={
              language === "en"
                ? "bg-[#6B8E23] hover:bg-[#58761c] text-white"
                : "border-[#E5D7C4] text-[#354024]"
            }
          >
            {t("English (EN)")} </Button>
          <Button
            type="button"
            variant={language === "kn" ? "default" : "outline"}
            onClick={() => setLanguage("kn")}
            className={
              language === "kn"
                ? "bg-[#6B8E23] hover:bg-[#58761c] text-white"
                : "border-[#E5D7C4] text-[#354024]"
            }
          >
            {t("ಕನ್ನಡ (Kannada)")} </Button>
        </CardContent>
      </Card>

      {/* Farm Location & Discovery Readiness */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-bold text-[#354024] flex items-center gap-2">
            <MapPin className="h-5 w-5 text-[#6B8E23]" />
            {t("Farm Discovery & Route Readiness")} </CardTitle>
          <CardDescription className="text-xs">
            {t("Your coordinates power 50 km hyperlocal marketplace discovery and road-network delivery optimization.")} </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-xs">
          <div
            className={`rounded-xl border p-4 flex items-start gap-3 ${
              confirmedLocation
                ? "border-emerald-200 bg-emerald-50/60 text-emerald-900"
                : "border-amber-200 bg-amber-50/70 text-amber-900"
            }`}
          >
            {confirmedLocation ? (
              <CheckCircle2 className="h-5 w-5 text-emerald-600 shrink-0 mt-0.5" />
            ) : (
              <AlertTriangle className="h-5 w-5 text-amber-600 shrink-0 mt-0.5" />
            )}
            <div className="space-y-1">
              <p className="font-bold text-sm">
                {confirmedLocation ? t("Farm GPS Coordinates Verified") : t("Farm Location Not Yet Confirmed")}
              </p>
              <p>
                {confirmedLocation
                  ? `${t("Saved coordinates:")} ${profile?.lat?.toFixed(5)}, ${profile?.lng?.toFixed(5)} • ${t("Customers only see anonymized general district/area")} (${profile?.address || t("Set in profile")}).`
                  : t("Please confirm your exact farm location on your profile map so customers can discover your produce within 50 km and delivery routing works accurately.")}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link href="/profile">
              <Button className="bg-[#6B8E23] hover:bg-[#58761c] text-white gap-2 text-xs">
                <UserCog className="h-4 w-4" />
                {t("Edit Farm Profile & Map Pin")} </Button>
            </Link>
            <Link href={storefrontUrl}>
              <Button variant="outline" className="border-[#6B8E23] text-[#354024] gap-2 text-xs">
                <Store className="h-4 w-4" />
                {t("View Public Storefront")} <ExternalLink className="h-3.5 w-3.5" />
              </Button>
            </Link>
          </div>
        </CardContent>
      </Card>

      {/* Account & Privacy Summary */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader>
          <CardTitle className="text-base font-bold text-[#354024] flex items-center gap-2">
            <ShieldCheck className="h-5 w-5 text-[#6B8E23]" />
            {t("Seller Account & Data Protection")} </CardTitle>
        </CardHeader>
        <CardContent className="space-y-2 text-xs text-muted-foreground">
          <p>
            <strong className="text-[#354024]">{t("Account Role:")}</strong> {t(profile?.role || session?.user?.role || "FARMER")}
          </p>
          <p>
            <strong className="text-[#354024]">{t("Registered Farm / Studio:")}</strong>{" "}
            {profile?.farmName || t("Not set — configure in Profile")}
          </p>
          <p>
            <strong className="text-[#354024]">{t("Privacy Guard:")}</strong> {t("Public buyers see only your anonymized regional area, final unit selling prices, and verified producer storefront details — exact coordinates and APMC pricing guidance never leave seller endpoints.")} </p>
        </CardContent>
      </Card>
    </div>
  )
}
