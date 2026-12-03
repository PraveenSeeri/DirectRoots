"use client"

import { useState, useEffect } from "react"
import { signIn } from "next-auth/react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Eye, EyeOff, ShoppingBag } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import {
  Select, SelectContent, SelectItem, SelectTrigger, SelectValue,
} from "@/components/ui/select"
import { useLanguage } from "@/lib/LanguageContext"
import { sanitizeCallbackUrl } from "@/lib/auth-intent"

export default function RegisterPage() {
  const router = useRouter()
  const { t } = useLanguage()
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const [googleLoading, setGoogleLoading] = useState(false)
  const [role, setRole] = useState("CUSTOMER")
  const [showPassword, setShowPassword] = useState(false)
  const [callbackUrl, setCallbackUrl] = useState<string | null>(null)
  const [isShoppingPrompt, setIsShoppingPrompt] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => {
      const sp = new URLSearchParams(window.location.search)
      const cb = sp.get("callbackUrl")
      const reason = sp.get("reason")
      if (cb) setCallbackUrl(sanitizeCallbackUrl(cb, "/marketplace"))
      if (reason === "shopping" || cb) setIsShoppingPrompt(true)
    }, 0)
    return () => clearTimeout(timer)
  }, [])

  const loginHref = callbackUrl
    ? `/login?reason=shopping&callbackUrl=${encodeURIComponent(callbackUrl)}`
    : "/login"

  const handleSubmit = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setLoading(true)
    setError("")

    const formData = new FormData(e.currentTarget)

    const res = await fetch("/api/auth/register", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        name: formData.get("name"),
        email: formData.get("email"),
        password: formData.get("password"),
        address: formData.get("address"),
        role,
      }),
    })

    const data = await res.json()

    if (!res.ok) {
      setError(data.error || t("Registration failed"))
      setLoading(false)
      return
    }

    // Auto sign-in after registration
    const result = await signIn("credentials", {
      email: formData.get("email"),
      password: formData.get("password"),
      redirect: false,
    })

    if (result?.ok) {
      const target =
        role === "FARMER" || role === "ARTISAN"
          ? "/farmer"
          : callbackUrl || "/marketplace"
      window.location.assign(target)
    } else {
      router.push(loginHref)
    }
  }

  const handleGoogleSignIn = async () => {
    setGoogleLoading(true)
    await signIn("google", { callbackUrl: callbackUrl || "/marketplace" })
  }

  return (
    <div className="flex min-h-screen items-center justify-center px-4 py-8">
      <Card className="w-full max-w-md shadow-lg">
        <CardHeader>
          <CardTitle className="text-2xl text-center">{t("Create account")}</CardTitle>
        </CardHeader>
        <CardContent className="space-y-4">
          {isShoppingPrompt && (
            <div className="flex items-start gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-3 text-sm text-emerald-900">
              <ShoppingBag className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" />
              <span>{t("Please sign in or create an account to continue shopping.")}</span>
            </div>
          )}

          <Button
            type="button"
            variant="outline"
            className="w-full flex items-center justify-center gap-3 py-5 border-slate-300 hover:bg-slate-50 font-medium"
            onClick={handleGoogleSignIn}
            disabled={googleLoading}
          >
            <svg className="h-5 w-5" viewBox="0 0 24 24">
              <path
                fill="#4285F4"
                d="M22.56 12.25c0-.78-.07-1.53-.2-2.25H12v4.26h5.92c-.26 1.37-1.04 2.53-2.21 3.31v2.77h3.57c2.08-1.92 3.28-4.74 3.28-8.09z"
              />
              <path
                fill="#34A853"
                d="M12 23c2.97 0 5.46-.98 7.28-2.66l-3.57-2.77c-.98.66-2.23 1.06-3.71 1.06-2.86 0-5.29-1.93-6.16-4.53H2.18v2.84C3.99 20.53 7.7 23 12 23z"
              />
              <path
                fill="#FBBC05"
                d="M5.84 14.09c-.22-.66-.35-1.36-.35-2.09s.13-1.43.35-2.09V7.06H2.18C1.43 8.55 1 10.22 1 12s.43 3.45 1.18 4.94l2.85-2.22.81-.63z"
              />
              <path
                fill="#EA4335"
                d="M12 5.38c1.62 0 3.06.56 4.21 1.64l3.15-3.15C17.45 2.09 14.97 1 12 1 7.7 1 3.99 3.47 2.18 7.06l3.66 2.84c.87-2.6 3.3-4.52 6.16-4.52z"
              />
            </svg>
            {googleLoading ? t("Connecting to Google...") : t("Sign up with Google")}
          </Button>

          <div className="relative my-4">
            <div className="absolute inset-0 flex items-center">
              <span className="w-full border-t border-slate-200" />
            </div>
            <div className="relative flex justify-center text-xs uppercase">
              <span className="bg-white px-2 text-muted-foreground font-medium">{t("Or fill details manually")}</span>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="name">{t("Full Name")}</Label>
              <Input id="name" name="name" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="email">{t("Email")}</Label>
              <Input id="email" name="email" type="email" required />
            </div>
            <div className="space-y-2">
              <Label htmlFor="password">{t("Password")}</Label>
              <div className="relative">
                <Input
                  id="password"
                  name="password"
                  type={showPassword ? "text" : "password"}
                  className="pr-10"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-3 top-1/2 -translate-y-1/2 text-muted-foreground hover:text-foreground focus:outline-none"
                  aria-label={showPassword ? t("Hide password") : t("Show password")}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
              <p className="text-xs text-muted-foreground">
                {t("Must be at least 8 characters with 1 uppercase, 1 lowercase, 1 number & 1 symbol.")}
              </p>
            </div>
            <div className="space-y-2">
              <Label htmlFor="address">{t("Your Address")}</Label>
              <Input
                id="address"
                name="address"
                placeholder={t("e.g. 123 MG Road, Bengaluru")}
                required
              />
            </div>
            <div className="space-y-2">
              <Label>{t("I am a")}</Label>
              <Select value={role} onValueChange={setRole}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="CUSTOMER">{t("Customer — I want to buy produce")}</SelectItem>
                  <SelectItem value="FARMER">{t("Farmer — I want to sell produce")}</SelectItem>
                  <SelectItem value="ARTISAN">{t("Artisan — I want to sell handmade crafts")}</SelectItem>
                </SelectContent>
              </Select>
            </div>
            {error && <p className="text-sm text-destructive">{error}</p>}
            <Button type="submit" className="w-full" disabled={loading}>
              {loading ? t("Creating account...") : t("Create account")}
            </Button>
            <p className="text-center text-sm text-muted-foreground">
              {t("Already have an account?")}{" "}
              <Link href={loginHref} className="text-primary hover:underline font-medium">
                {t("Sign in")}
              </Link>
            </p>
          </form>
        </CardContent>
      </Card>
    </div>
  )
}
