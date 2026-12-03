"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { useSession } from "next-auth/react"
import { Sprout, Palette, CheckCircle2, Loader2, ArrowRight, ShieldAlert } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

export default function CustomerBecomeFarmerPage() {
  const { t } = useLanguage()
  const router = useRouter()
  const { update: updateSession } = useSession()

  const [sellerType, setSellerType] = useState<"FARMER" | "ARTISAN">("FARMER")
  const [farmName, setFarmName] = useState("")
  const [address, setAddress] = useState("")
  const [bio, setBio] = useState("")
  const [confirmedIntent, setConfirmedIntent] = useState(false)
  const [submitting, setSubmitting] = useState(false)

  const handleActivate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!confirmedIntent) {
      toast.error(t("Please confirm role conversion before proceeding."))
      return
    }
    setSubmitting(true)
    try {
      const res = await fetch("/api/farmer/become-seller", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ sellerType, farmName, address, bio }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not activate seller account.")
      await updateSession({ role: payload.role })
      toast.success(payload.message || "Seller workspace unlocked!")
      router.push("/farmer")
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Activation failed.")
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div className="rounded-3xl bg-[#354024] p-6 text-[#E5D7C4] lg:p-8">
        <div className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-[#9FD356]">
          <Sprout className="h-3.5 w-3.5" /> {t("Producer Onboarding")} </div>
        <h1 className="mt-3 text-2xl font-bold text-white sm:text-3xl">{t("Become a Farmer or Artisan on DirectRoots")}</h1>
        <p className="mt-2 text-sm text-[#E5D7C4]/85 max-w-2xl">
          {t("Sell your farm harvests or handmade village crafts directly to hyperlocal families using DirectRoots' transparent pricing and order management suite.")} </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="border-[#E5D7C4] bg-white lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base">{t("Activate Producer Account")}</CardTitle>
            <CardDescription>
              {t("Uses your existing account safely — no duplicate registration required and all historical orders stay intact.")} </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleActivate} className="space-y-4">
              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setSellerType("FARMER")}
                  className={`rounded-xl border p-4 text-left transition-all ${
                    sellerType === "FARMER"
                      ? "border-[#6B8E23] bg-[#eaf3e9]"
                      : "border-[#E5D7C4] hover:border-[#6B8E23]"
                  }`}
                >
                  <Sprout className="h-5 w-5 text-[#6B8E23]" />
                  <p className="mt-2 font-bold text-sm text-[#1D2816]">{t("Farmer / Grower")}</p>
                  <p className="text-xs text-[#5e6b54]">{t("Vegetables, fruits, grains, dairy & spices.")}</p>
                </button>
                <button
                  type="button"
                  onClick={() => setSellerType("ARTISAN")}
                  className={`rounded-xl border p-4 text-left transition-all ${
                    sellerType === "ARTISAN"
                      ? "border-[#6B8E23] bg-[#eaf3e9]"
                      : "border-[#E5D7C4] hover:border-[#6B8E23]"
                  }`}
                >
                  <Palette className="h-5 w-5 text-[#6B8E23]" />
                  <p className="mt-2 font-bold text-sm text-[#1D2816]">{t("Rural Artisan")}</p>
                  <p className="text-xs text-[#5e6b54]">{t("Handlooms, pottery, pickles & village crafts.")}</p>
                </button>
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="farm-name">{t("Farm / Store Name")}</Label>
                <Input
                  id="farm-name"
                  required
                  value={farmName}
                  onChange={(e) => setFarmName(e.target.value)}
                  placeholder={sellerType === "ARTISAN" ? t("e.g., Bidri Heritage Crafts") : t("e.g., Green Valley Natural Farm")}
                  className="border-[#E5D7C4]"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="farm-address">{t("Farm / Studio District & Address")}</Label>
                <Input
                  id="farm-address"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder={t("e.g., Bhalki Taluk, Bidar District, Karnataka")}
                  className="border-[#E5D7C4]"
                />
              </div>

              <div className="space-y-1.5">
                <Label htmlFor="farm-bio">{t("About Your Produce & Practices")}</Label>
                <Textarea
                  id="farm-bio"
                  rows={3}
                  value={bio}
                  onChange={(e) => setBio(e.target.value)}
                  placeholder={t("Share growing methods, harvest quality, or artisan heritage.")}
                />
              </div>

              <div className="rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900 flex items-start gap-2">
                <ShieldAlert className="h-4 w-4 shrink-0 mt-0.5 text-amber-700" />
                <span>
                  {t("Switching your role to")} {sellerType} {t("unlocks the Farmer Business Suite (`/farmer`) and exits the customer-only hub. Your existing order history stays safely preserved in the database.")} </span>
              </div>

              <label className="flex items-center gap-2 text-xs font-medium text-[#354024]">
                <input
                  type="checkbox"
                  checked={confirmedIntent}
                  onChange={(e) => setConfirmedIntent(e.target.checked)}
                />
                {t("I want to activate my account as a DirectRoots")} {sellerType.toLowerCase()} {t("producer.")} </label>

              <Button type="submit" disabled={submitting} className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
                {submitting ? <Loader2 className="h-4 w-4 animate-spin" /> : <ArrowRight className="h-4 w-4" />}
                {t("Activate")} {sellerType === "ARTISAN" ? t("Artisan") : t("Farmer")} {t("Dashboard")} </Button>
            </form>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] bg-[#FDFBF7] h-fit">
          <CardHeader>
            <CardTitle className="text-base">{t("Producer Benefits")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3 text-xs text-[#5e6b54]">
            {[
              "Full control over your final product selling prices",
              "Cost-plus transparency & harvest planning tools",
              "Incoming order fulfillment & payout tracking",
              "QR batch traceability & surplus rescue listings",
            ].map((b) => (
              <p key={b} className="flex items-start gap-2 text-[#1D2816]">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-[#6B8E23]" />
                <span>{b}</span>
              </p>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
