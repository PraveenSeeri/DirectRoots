"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Wallet, Save, Loader2, Info, ShoppingCart, AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

interface BudgetResponse {
  budget: {
    weeklyLimit: number
    monthlyLimit: number
    alertThresholdPct: number
  }
  methodology: string
  weekly: { limit: number; spent: number; remaining: number; percentUsed: number }
  monthly: { limit: number; spent: number; remaining: number; percentUsed: number }
  categoryBreakdown: Array<{ category: string; amount: number }>
  affordableSuggestions: Array<{
    id: number
    name: string
    category: string
    price: number
    unit: string
    stock: number
  }>
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to load budget")
    return r.json()
  })

function BudgetProgressCard({
  title,
  period,
}: {
  title: string
  period: { limit: number; spent: number; remaining: number; percentUsed: number }
}) {
  const { t, locale } = useLanguage()
  const over = period.remaining < 0
  return (
    <Card className="border-[#E5D7C4] bg-white">
      <CardHeader className="pb-2">
        <CardTitle className="text-base text-[#1D2816]">{title}</CardTitle>
        <CardDescription>
          {t("Target limit: ₹")}{period.limit.toLocaleString(locale)}
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <div className="flex items-end justify-between">
          <div>
            <p className="text-xs text-[#5e6b54]">{t("Actual Purchases")}</p>
            <p className="text-2xl font-bold text-[#354024]">₹{period.spent.toFixed(2)}</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-[#5e6b54]">{over ? t("Over Budget") : t("Remaining")}</p>
            <p className={`text-lg font-bold ${over ? "text-rose-600" : "text-[#6B8E23]"}`}>
              ₹{Math.abs(period.remaining).toFixed(2)}
            </p>
          </div>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#F0EAE0]">
          <div
            className={`h-full transition-all ${over ? "bg-rose-500" : "bg-[#6B8E23]"}`}
            style={{ width: `${Math.min(100, period.percentUsed)}%` }}
          />
        </div>
        <p className="text-xs text-[#5e6b54]">{period.percentUsed}{t("% of budget used")}</p>
        {over && (
          <p className="flex items-center gap-1.5 text-xs font-medium text-rose-700">
            <AlertTriangle className="h-3.5 w-3.5" /> {t("Exceeded target limit for this period.")} </p>
        )}
      </CardContent>
    </Card>
  )
}

export default function CustomerBudgetPage() {
  const { t } = useLanguage()
  const { data, isLoading, mutate } = useSWR<BudgetResponse>("/api/customer/budget", fetcher)
  const [draftLimits, setDraftLimits] = useState<{ weekly?: string; monthly?: string }>({})
  const [saving, setSaving] = useState(false)

  const weeklyLimit = draftLimits.weekly ?? String(data?.budget.weeklyLimit ?? 2000)
  const monthlyLimit = draftLimits.monthly ?? String(data?.budget.monthlyLimit ?? 8000)

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault()
    setSaving(true)
    try {
      const res = await fetch("/api/customer/budget", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          weeklyLimit: Number(weeklyLimit),
          monthlyLimit: Number(monthlyLimit),
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not update budget.")
      toast.success(t("Grocery budget limits saved."))
      setDraftLimits({})
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Save failed.")
    } finally {
      setSaving(false)
    }
  }

  if (isLoading || !data) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading grocery budget planner...")} </div>
    )
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816] flex items-center gap-2">
          <Wallet className="h-6 w-6 text-[#6B8E23]" /> {t("Grocery Budget Planner")} </h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Set realistic weekly and monthly farm grocery limits and monitor verified spending from your real orders.")} </p>
      </div>

      <div className="flex items-start gap-2 rounded-2xl border border-[#E5D7C4] bg-white p-4 text-xs text-[#5e6b54]">
        <Info className="h-4 w-4 shrink-0 text-[#6B8E23] mt-0.5" />
        <span>{data.methodology}</span>
      </div>

      <div className="grid gap-4 md:grid-cols-2">
        <BudgetProgressCard title={t("This Week's Grocery Spend")} period={data.weekly} />
        <BudgetProgressCard title={t("This Month's Grocery Spend")} period={data.monthly} />
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Configure Limits */}
        <Card className="border-[#E5D7C4] bg-white">
          <CardHeader>
            <CardTitle className="text-base">{t("Update Budget Targets")}</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSave} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="budget-weekly">{t("Weekly Budget (₹)")}</Label>
                <Input
                  id="budget-weekly"
                  type="number"
                  min={100}
                  max={250000}
                  value={weeklyLimit}
                  onChange={(e) => setDraftLimits((prev) => ({ ...prev, weekly: e.target.value }))}
                  className="border-[#E5D7C4]"
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="budget-monthly">{t("Monthly Budget (₹)")}</Label>
                <Input
                  id="budget-monthly"
                  type="number"
                  min={200}
                  max={1000000}
                  value={monthlyLimit}
                  onChange={(e) => setDraftLimits((prev) => ({ ...prev, monthly: e.target.value }))}
                  className="border-[#E5D7C4]"
                />
              </div>
              <Button type="submit" disabled={saving} className="w-full gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
                {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
                {t("Save Budget Goals")} </Button>
            </form>
          </CardContent>
        </Card>

        {/* Category Breakdown */}
        <Card className="border-[#E5D7C4] bg-white">
          <CardHeader>
            <CardTitle className="text-base">{t("Monthly Spend by Category")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5 text-sm">
            {data.categoryBreakdown.length === 0 ? (
              <p className="text-xs text-[#5e6b54]">{t("No active purchases recorded this month yet.")}</p>
            ) : (
              data.categoryBreakdown.map((c) => (
                <div key={c.category} className="flex justify-between rounded-lg bg-[#F8F5F0] px-3 py-2">
                  <span className="font-medium text-[#1D2816]">{c.category}</span>
                  <span className="font-bold text-[#354024]">₹{c.amount.toFixed(2)}</span>
                </div>
              ))
            )}
          </CardContent>
        </Card>

        {/* Budget-Friendly Live Suggestions */}
        <Card className="border-[#E5D7C4] bg-[#FDFBF7]">
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <ShoppingCart className="h-4 w-4 text-[#6B8E23]" /> {t("Budget-Friendly Picks")} </CardTitle>
            <CardDescription className="text-xs">{t("Live listings fitting within your remaining budget.")}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2 text-xs">
            {data.affordableSuggestions.slice(0, 6).map((p) => (
              <Link
                key={p.id}
                href={`/marketplace/${p.id}`}
                className="flex items-center justify-between rounded-lg border border-[#E5D7C4] bg-white px-3 py-2 hover:border-[#6B8E23]"
              >
                <span className="font-semibold text-[#1D2816] truncate">{p.name}</span>
                <span className="font-bold text-[#6B8E23] shrink-0 ml-2">
                  ₹{p.price}/{p.unit}
                </span>
              </Link>
            ))}
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
