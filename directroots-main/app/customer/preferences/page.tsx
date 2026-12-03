"use client"

import { useState } from "react"
import useSWR from "swr"
import { SlidersHorizontal, Save, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { useLanguage } from "@/lib/LanguageContext"
import { toast } from "sonner"
import type { CustomerPreferences } from "@/lib/customer-data"

const DEFAULT_PREFS: CustomerPreferences = {
  phone: "",
  preferredLanguage: "en",
  notifyOrderUpdates: true,
  notifyPriceDrops: true,
  notifyBackInStock: true,
  defaultDeliveryMode: "HOME_DELIVERY",
  dietaryPreference: "All Fresh Produce",
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to fetch preferences")
    return r.json()
  })

export default function CustomerPreferencesPage() {
  const { setLanguage, t } = useLanguage()
  const { data, isLoading, mutate } = useSWR<{ preferences: CustomerPreferences }>(
    "/api/customer/preferences",
    fetcher
  )

  const [draftPrefs, setDraftPrefs] = useState<Partial<CustomerPreferences>>({})
  const [saving, setSaving] = useState(false)

  const prefs: CustomerPreferences = {
    ...DEFAULT_PREFS,
    ...(data?.preferences ?? {}),
    ...draftPrefs,
  }
  const setPrefs = (next: CustomerPreferences) => setDraftPrefs(next)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/customer/preferences", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(prefs),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Save failed")
      setLanguage(prefs.preferredLanguage)
      setDraftPrefs({})
      await mutate()
      toast.success(t("Shopping & notification preferences saved."))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not save preferences.")
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading preferences...")} </div>
    )
  }

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816]">{t("Shopping & Notification Preferences")}</h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Customize your marketplace language, alert preferences, and delivery style.")} </p>
      </div>

      <Card className="border-[#E5D7C4] bg-white">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <SlidersHorizontal className="h-4 w-4 text-[#6B8E23]" /> {t("Personalization Controls")} </CardTitle>
          <CardDescription>{t("Saved directly to your customer profile settings.")}</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSave} className="space-y-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="pref-language">{t("Marketplace Language")}</Label>
                <select
                  id="pref-language"
                  value={prefs.preferredLanguage}
                  onChange={(e) =>
                    setPrefs({ ...prefs, preferredLanguage: e.target.value === "kn" ? "kn" : "en" })
                  }
                  className="flex h-9 w-full rounded-md border border-[#E5D7C4] bg-white px-3 text-sm"
                >
                  <option value="en">{t("English (EN)")}</option>
                  <option value="kn">{t("ಕನ್ನಡ (Kannada)")}</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="pref-delivery">{t("Preferred Checkout Mode")}</Label>
                <select
                  id="pref-delivery"
                  value={prefs.defaultDeliveryMode}
                  onChange={(e) =>
                    setPrefs({
                      ...prefs,
                      defaultDeliveryMode:
                        e.target.value === "PICKUP_POINT" ? "PICKUP_POINT" : "HOME_DELIVERY",
                    })
                  }
                  className="flex h-9 w-full rounded-md border border-[#E5D7C4] bg-white px-3 text-sm"
                >
                  <option value="HOME_DELIVERY">{t("Home Delivery")}</option>
                  <option value="PICKUP_POINT">{t("Community Pickup Point (Free)")}</option>
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="pref-diet">{t("Shopping Focus")}</Label>
              <select
                id="pref-diet"
                value={prefs.dietaryPreference}
                onChange={(e) => setPrefs({ ...prefs, dietaryPreference: e.target.value })}
                className="flex h-9 w-full rounded-md border border-[#E5D7C4] bg-white px-3 text-sm"
              >
                <option value="All Fresh Produce">{t("All Fresh Produce & Crafts")}</option>
                <option value="Organic Priority">{t("Organic Produce Priority")}</option>
                <option value="Budget Friendly Staples">{t("Budget-Friendly Family Staples")}</option>
                <option value="Artisan & Homemade">{t("Artisan & Homemade Crafts")}</option>
              </select>
            </div>

            <div className="space-y-2.5 border-t border-[#F0EAE0] pt-4">
              <p className="text-sm font-semibold text-[#1D2816]">{t("In-App Notification Toggles")}</p>
              {[
                { key: "notifyOrderUpdates" as const, label: "Order placement, dispatch & delivery updates" },
                { key: "notifyPriceDrops" as const, label: "Wishlist price drop & target price alerts" },
                { key: "notifyBackInStock" as const, label: "Out-of-stock wishlist item restock notifications" },
              ].map((item) => (
                <label key={item.key} className="flex items-center gap-2.5 text-sm text-[#354024]">
                  <input
                    type="checkbox"
                    checked={prefs[item.key]}
                    onChange={(e) => setPrefs({ ...prefs, [item.key]: e.target.checked })}
                  />
                  {item.label}
                </label>
              ))}
            </div>

            <Button type="submit" disabled={saving} className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
              {t("Save Preferences")} </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
