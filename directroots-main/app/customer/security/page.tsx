"use client"

import { useState } from "react"
import useSWR from "swr"
import { ShieldCheck, KeyRound, CheckCircle2, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

interface SecurityPayload {
  security: {
    email: string
    role: string
    hasPassword: boolean
    emailVerified: boolean
    memberSince: string
    lastAccountUpdate: string
  }
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to fetch security status")
    return r.json()
  })

export default function CustomerSecurityPage() {
  const { t, locale } = useLanguage()
  const { data, isLoading, mutate } = useSWR<SecurityPayload>("/api/customer/security", fetcher)
  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [saving, setSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMsg(null)

    if (newPassword !== confirmPassword) {
      setErrorMsg("New password and confirmation do not match.")
      return
    }

    setSaving(true)
    try {
      const res = await fetch("/api/customer/security", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ currentPassword, newPassword }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Failed to update password.")
      toast.success(payload.message || "Password updated.")
      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      await mutate()
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Password update failed.")
    } finally {
      setSaving(false)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading security settings...")} </div>
    )
  }

  const sec = data?.security

  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816]">{t("Account Security")}</h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Manage your sign-in credentials, password strength, and account protection status.")} </p>
      </div>

      {/* Security Summary */}
      <Card className="border-[#E5D7C4] bg-white">
        <CardContent className="p-5 grid gap-4 sm:grid-cols-3 text-sm">
          <div>
            <p className="text-xs font-semibold uppercase text-[#5e6b54]">{t("Account Role")}</p>
            <p className="font-bold text-[#354024] mt-1">{sec?.role || "CUSTOMER"}</p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-[#5e6b54]">{t("Password Status")}</p>
            <p className="font-semibold text-[#1D2816] mt-1 flex items-center gap-1.5">
              <CheckCircle2 className="h-4 w-4 text-[#6B8E23]" />
              {sec?.hasPassword ? t("Password Protected") : t("Google OAuth Only")}
            </p>
          </div>
          <div>
            <p className="text-xs font-semibold uppercase text-[#5e6b54]">{t("Account Created")}</p>
            <p className="font-medium text-[#1D2816] mt-1">
              {sec?.memberSince ? new Date(sec.memberSince).toLocaleDateString(locale) : t("Active")}
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Change Password Card */}
      <Card className="border-[#E5D7C4] bg-white">
        <CardHeader>
          <CardTitle className="text-base flex items-center gap-2">
            <KeyRound className="h-4 w-4 text-[#6B8E23]" />
            {sec?.hasPassword ? t("Change Password") : t("Set Account Password")}
          </CardTitle>
          <CardDescription>
            {t("Minimum 8 characters with uppercase, lowercase, a number, and a special character.")} </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit} className="space-y-4">
            {errorMsg && (
              <div role="alert" className="rounded-xl bg-rose-50 border border-rose-200 p-3 text-xs font-medium text-rose-700">
                {errorMsg}
              </div>
            )}

            {sec?.hasPassword && (
              <div className="space-y-1.5">
                <Label htmlFor="sec-current-pw">{t("Current Password")}</Label>
                <Input
                  id="sec-current-pw"
                  type="password"
                  required
                  autoComplete="current-password"
                  value={currentPassword}
                  onChange={(e) => setCurrentPassword(e.target.value)}
                  className="border-[#E5D7C4]"
                />
              </div>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label htmlFor="sec-new-pw">{t("New Password")}</Label>
                <Input
                  id="sec-new-pw"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  className="border-[#E5D7C4]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="sec-confirm-pw">{t("Confirm New Password")}</Label>
                <Input
                  id="sec-confirm-pw"
                  type="password"
                  required
                  autoComplete="new-password"
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  className="border-[#E5D7C4]"
                />
              </div>
            </div>

            <Button type="submit" disabled={saving} className="gap-2 bg-[#354024] hover:bg-[#273019] text-white">
              {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShieldCheck className="h-4 w-4" />}
              {t("Update Password")} </Button>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
