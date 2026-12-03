"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import { User, Camera, Loader2, Save, MapPin, ShieldCheck, SlidersHorizontal } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useLanguage } from "@/lib/LanguageContext"
import { toast } from "sonner"

interface ProfileResponse {
  profile: {
    id: number
    name: string
    email: string
    role: string
    profileImage: string | null
    address: string | null
    phone: string
    preferredLanguage: "en" | "kn"
  }
  avatarUploadConfigured: boolean
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to load profile")
    return r.json()
  })

export default function CustomerProfilePage() {
  const { t } = useLanguage()
  const { update: updateSession } = useSession()
  const { setLanguage } = useLanguage()
  const { data, isLoading, mutate } = useSWR<ProfileResponse>("/api/customer/profile", fetcher)

  const [draft, setDraft] = useState<{
    name?: string
    email?: string
    phone?: string
    profileImage?: string
    preferredLanguage?: "en" | "kn"
  }>({})
  const [saving, setSaving] = useState(false)
  const [uploadingAvatar, setUploadingAvatar] = useState(false)

  const name = draft.name ?? data?.profile?.name ?? ""
  const email = draft.email ?? data?.profile?.email ?? ""
  const phone = draft.phone ?? data?.profile?.phone ?? ""
  const profileImage = draft.profileImage ?? data?.profile?.profileImage ?? ""
  const preferredLanguage = draft.preferredLanguage ?? data?.profile?.preferredLanguage ?? "en"

  const setName = (val: string) => setDraft((prev) => ({ ...prev, name: val }))
  const setEmail = (val: string) => setDraft((prev) => ({ ...prev, email: val }))
  const setPhone = (val: string) => setDraft((prev) => ({ ...prev, phone: val }))
  const setProfileImage = (val: string) => setDraft((prev) => ({ ...prev, profileImage: val }))
  const setPreferredLanguage = (val: "en" | "kn") =>
    setDraft((prev) => ({ ...prev, preferredLanguage: val }))

  const handleAvatarUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return
    setUploadingAvatar(true)
    try {
      const fd = new FormData()
      fd.append("file", file)
      const res = await fetch("/api/customer/avatar", { method: "POST", body: fd })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Upload failed")
      setProfileImage(payload.url)
      toast.success(t("Profile picture uploaded."))
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not upload image.")
    } finally {
      setUploadingAvatar(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/customer/profile", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name, email, phone, profileImage, preferredLanguage }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not update profile.")
      setLanguage(preferredLanguage)
      setDraft({})
      await updateSession({ name: payload.profile.name, email: payload.profile.email })
      await mutate()
      toast.success(t("Profile updated successfully."))
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Update failed.")
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading profile...")} </div>
    )
  }

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816]">{t("My Profile")}</h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Manage your personal identity, contact number, avatar, and default language.")} </p>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <Card className="border-[#E5D7C4] bg-white lg:col-span-2">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <User className="h-4 w-4 text-[#6B8E23]" /> {t("Personal Information")} </CardTitle>
            <CardDescription>{t("Updated details apply across orders, notifications, and checkout.")}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Avatar Row */}
              <div className="flex flex-wrap items-center gap-4 pb-2 border-b border-[#F0EAE0]">
                {profileImage ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={profileImage}
                    alt={name || "Profile"}
                    className="h-16 w-16 rounded-full object-cover border border-[#E5D7C4]"
                  />
                ) : (
                  <div className="flex h-16 w-16 items-center justify-center rounded-full bg-[#354024] text-lg font-bold text-[#E5D7C4]">
                    {(name || "C").slice(0, 2).toUpperCase()}
                  </div>
                )}
                <div className="space-y-1.5 flex-1 min-w-[200px]">
                  <Label htmlFor="profile-image-url" className="text-xs font-semibold">
                    {t("Profile Picture URL (HTTPS)")} </Label>
                  <div className="flex gap-2">
                    <Input
                      id="profile-image-url"
                      name="profileImage"
                      type="url"
                      value={profileImage}
                      onChange={(e) => setProfileImage(e.target.value)}
                      placeholder="https://example.com/avatar.jpg"
                      className="text-sm border-[#E5D7C4]"
                    />
                    {data?.avatarUploadConfigured && (
                      <label className="inline-flex cursor-pointer items-center gap-1.5 rounded-md border border-[#E5D7C4] bg-[#F8F5F0] px-3 text-xs font-semibold text-[#354024] hover:bg-[#eaf3e9]">
                        {uploadingAvatar ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Camera className="h-3.5 w-3.5" />}
                        {t("Upload")} <input
                          type="file"
                          accept="image/jpeg,image/png,image/webp"
                          onChange={handleAvatarUpload}
                          className="sr-only"
                        />
                      </label>
                    )}
                  </div>
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-name">{t("Full Name")}</Label>
                  <Input
                    id="cust-name"
                    name="name"
                    required
                    autoComplete="name"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    className="border-[#E5D7C4]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cust-email">{t("Email Address")}</Label>
                  <Input
                    id="cust-email"
                    name="email"
                    type="email"
                    required
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    className="border-[#E5D7C4]"
                  />
                </div>
              </div>

              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="cust-phone">{t("Mobile Number (10 digits)")}</Label>
                  <Input
                    id="cust-phone"
                    name="phone"
                    type="tel"
                    inputMode="numeric"
                    autoComplete="tel-national"
                    maxLength={10}
                    value={phone}
                    onChange={(e) => setPhone(e.target.value.replace(/\D/g, ""))}
                    placeholder="9876543210"
                    className="border-[#E5D7C4]"
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="cust-lang">{t("Preferred Language")}</Label>
                  <select
                    id="cust-lang"
                    name="preferredLanguage"
                    value={preferredLanguage}
                    onChange={(e) => setPreferredLanguage(e.target.value === "kn" ? "kn" : "en")}
                    className="flex h-9 w-full rounded-md border border-[#E5D7C4] bg-white px-3 py-1 text-sm"
                  >
                    <option value="en">{t("English (EN)")}</option>
                    <option value="kn">{t("ಕನ್ನಡ (Kannada)")}</option>
                  </select>
                </div>
              </div>

              <div className="pt-2">
                <Button
                  type="submit"
                  disabled={saving}
                  className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white"
                >
                  {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                  {t("Save Profile")} </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Related Account Links */}
        <div className="space-y-4">
          <Card className="border-[#E5D7C4] bg-white">
            <CardContent className="p-4 space-y-3 text-sm">
              <p className="font-bold text-[#354024]">{t("Account Shortcuts")}</p>
              <Link href="/customer/addresses" className="flex items-center gap-2 text-[#5e6b54] hover:text-[#6B8E23]">
                <MapPin className="h-4 w-4 text-[#6B8E23]" /> {t("Saved Delivery Addresses")} </Link>
              <Link href="/customer/security" className="flex items-center gap-2 text-[#5e6b54] hover:text-[#6B8E23]">
                <ShieldCheck className="h-4 w-4 text-[#6B8E23]" /> {t("Password & Security")} </Link>
              <Link href="/customer/preferences" className="flex items-center gap-2 text-[#5e6b54] hover:text-[#6B8E23]">
                <SlidersHorizontal className="h-4 w-4 text-[#6B8E23]" /> {t("Shopping & Alert Preferences")} </Link>
            </CardContent>
          </Card>

          <Card className="border-[#E5D7C4] bg-[#FDFBF7]">
            <CardContent className="p-4 space-y-1 text-xs text-[#5e6b54]">
              <p className="font-semibold text-[#354024]">{t("Active Location Summary")}</p>
              <p>{data?.profile.address || "No default delivery address configured yet."}</p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  )
}
