"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Boxes,
  AlertTriangle,
  CheckCircle2,
  PowerOff,
  Save,
  Loader2,
  Recycle,
  Plus,
  Search,
} from "lucide-react"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

type InventoryProduct = {
  id: number
  name: string
  category: string
  stock: number
  unit: string
  price: number
  unitsSold: number
}

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to load inventory")
    return res.json()
  })

export default function FarmerInventoryPage() {
  const { t } = useLanguage()
  const { data: products, isLoading, mutate } = useSWR<InventoryProduct[]>(
    "/api/farmer/products?includeInactive=true",
    fetcher
  )

  const [filter, setFilter] = useState<"ALL" | "LOW" | "HEALTHY" | "OUT">("ALL")
  const [search, setSearch] = useState("")
  const [draftStock, setDraftStock] = useState<Record<number, string>>({})
  const [savingId, setSavingId] = useState<number | null>(null)

  const list = useMemo(() => (Array.isArray(products) ? products : []), [products])

  const counts = useMemo(() => {
    const low = list.filter((p) => p.stock > 0 && p.stock <= 5).length
    const healthy = list.filter((p) => p.stock > 5).length
    const out = list.filter((p) => p.stock === 0).length
    return { all: list.length, low, healthy, out }
  }, [list])

  const filteredList = useMemo(() => {
    const q = search.trim().toLowerCase()
    return list.filter((p) => {
      if (filter === "LOW" && !(p.stock > 0 && p.stock <= 5)) return false
      if (filter === "HEALTHY" && !(p.stock > 5)) return false
      if (filter === "OUT" && p.stock !== 0) return false
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) return false
      return true
    })
  }, [list, filter, search])

  const getCurrentDraft = (p: InventoryProduct) =>
    draftStock[p.id] !== undefined ? draftStock[p.id] : String(p.stock)

  const saveStock = async (product: InventoryProduct, nextValue: number) => {
    if (!Number.isInteger(nextValue) || nextValue < 0) {
      toast.error(t("Stock must be a non-negative integer."))
      return
    }
    setSavingId(product.id)
    try {
      const res = await fetch(`/api/products/${product.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stock: nextValue }),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) {
        toast.error(data.error || "Could not update stock")
        return
      }
      setDraftStock((prev) => {
        const copy = { ...prev }
        delete copy[product.id]
        return copy
      })
      toast.success(
        nextValue === 0
          ? `"${product.name}" marked out of stock (hidden from storefront).`
          : `"${product.name}" stock updated to ${nextValue} ${product.unit}.`
      )
      mutate()
    } catch {
      toast.error(t("Failed to update inventory"))
    } finally {
      setSavingId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#354024] dark:text-foreground flex items-center gap-2">
            <Boxes className="h-6 w-6 text-[#6B8E23]" />
            {t("Inventory & Stock Control")} </h1>
          <p className="text-sm text-muted-foreground">
            {t("Monitor low-stock warnings, restock fresh harvests immediately, or mark sold-out batches inactive.")} </p>
        </div>
        <div className="flex gap-2">
          <Link href="/farmer/surplus">
            <Button variant="outline" size="sm" className="border-[#6B8E23] text-[#354024] gap-1.5">
              <Recycle className="h-4 w-4 text-[#6B8E23]" />
              {t("Surplus Rescue")} </Button>
          </Link>
          <Link href="/farmer/products/new">
            <Button size="sm" className="bg-[#6B8E23] hover:bg-[#58761c] text-white gap-1.5">
              <Plus className="h-4 w-4" />
              {t("Add Product")} </Button>
          </Link>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-muted-foreground">{t("Total SKUs")}</p>
            <p className="mt-1 text-2xl font-bold text-[#354024]">{counts.all}</p>
          </CardContent>
        </Card>
        <Card className="border-emerald-200 bg-emerald-50/40 shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-emerald-800">{t("Healthy Stock (>5)")}</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{counts.healthy}</p>
          </CardContent>
        </Card>
        <Card className="border-amber-200 bg-amber-50/50 shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-amber-800">{t("Low Stock (1–5)")}</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">{counts.low}</p>
          </CardContent>
        </Card>
        <Card className="border-stone-200 bg-stone-50 shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-stone-600">{t("Deactivated / Out (0)")}</p>
            <p className="mt-1 text-2xl font-bold text-stone-700">{counts.out}</p>
          </CardContent>
        </Card>
      </div>

      {/* Inventory Table */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: `All (${counts.all})` },
                  { id: "LOW", label: `Low Stock (${counts.low})` },
                  { id: "HEALTHY", label: `Healthy (${counts.healthy})` },
                  { id: "OUT", label: `Out of Stock (${counts.out})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilter(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    filter === tab.id
                      ? "bg-[#354024] text-white"
                      : "bg-[#E5D7C4]/40 text-[#354024] hover:bg-[#E5D7C4]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="relative">
              <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
              <Input
                placeholder={t("Search inventory...")}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="pl-8 h-9 w-full sm:w-56 text-xs"
              />
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filteredList.length === 0 ? (
            <div className="py-12 text-center text-sm text-muted-foreground">
              {t("No inventory items match the selected filter.")} </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-[#E5D7C4]/30 text-[11px] uppercase text-[#354024]">
                  <tr>
                    <th className="py-3 px-3 font-semibold">{t("Product")}</th>
                    <th className="py-3 px-3 font-semibold">{t("Health Status")}</th>
                    <th className="py-3 px-3 font-semibold">{t("Sold So Far")}</th>
                    <th className="py-3 px-3 font-semibold">{t("Available Stock")}</th>
                    <th className="py-3 px-3 font-semibold text-right">{t("Quick Actions")}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredList.map((p) => {
                    const currentDraft = getCurrentDraft(p)
                    const draftInt = parseInt(currentDraft, 10)
                    const isDirty = !isNaN(draftInt) && draftInt !== p.stock
                    const isBusy = savingId === p.id

                    return (
                      <tr key={p.id} className="hover:bg-muted/30">
                        <td className="py-3 px-3">
                          <p className="font-semibold text-sm text-[#354024]">{p.name}</p>
                          <p className="text-[11px] text-muted-foreground">
                            {p.category} • ₹{p.price.toFixed(2)} / {p.unit}
                          </p>
                        </td>

                        <td className="py-3 px-3">
                          {p.stock === 0 ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                               {t("Out of Stock / Hidden")} </span>
                          ) : p.stock <= 5 ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              <AlertTriangle className="h-3 w-3" />  {t("Low Stock")} </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" />  {t("In Stock")} </span>
                          )}
                        </td>

                        <td className="py-3 px-3 font-medium text-muted-foreground">
                          {p.unitsSold} {p.unit}
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy || p.stock === 0}
                              onClick={() => saveStock(p, Math.max(0, p.stock - 1))}
                              className="h-7 w-7 p-0 text-xs"
                            >
                              -1
                            </Button>
                            <Input
                              type="number"
                              min={0}
                              step={1}
                              value={currentDraft}
                              onChange={(e) =>
                                setDraftStock((prev) => ({ ...prev, [p.id]: e.target.value }))
                              }
                              className="h-8 w-20 text-center text-xs font-bold"
                            />
                            <span className="text-muted-foreground">{p.unit}</span>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => saveStock(p, p.stock + 5)}
                              className="h-7 px-2 text-xs"
                            >
                              +5
                            </Button>
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              disabled={isBusy}
                              onClick={() => saveStock(p, p.stock + 10)}
                              className="h-7 px-2 text-xs"
                            >
                              +10
                            </Button>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex items-center justify-end gap-2">
                            {isDirty && (
                              <Button
                                type="button"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => saveStock(p, draftInt)}
                                className="h-8 bg-[#6B8E23] hover:bg-[#58761c] text-white gap-1 text-xs"
                              >
                                <Save className="h-3.5 w-3.5" />
                                 {t("Save")} </Button>
                            )}
                            {p.stock > 0 && (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={isBusy}
                                onClick={() => saveStock(p, 0)}
                                className="h-8 border-amber-300 text-amber-800 hover:bg-amber-50 gap-1 text-xs"
                              >
                                <PowerOff className="h-3.5 w-3.5" />
                                 {t("Mark 0")} </Button>
                            )}
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
