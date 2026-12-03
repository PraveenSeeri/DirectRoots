"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { useSession } from "next-auth/react"
import { Users, Clock3, Package, Plus, Loader2, ArrowRight } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

interface CommunityGroup {
  id: number
  title: string
  creatorId: number
  deliveryArea: string
  targetQty: number
  minQty: number
  committedQuantity: number
  members: number
  cutoffAt: string
  product: {
    id: number
    name: string
    price: number
    unit: string
    stock: number
  }
}

interface ProductOption {
  id: number
  name: string
  price: number
  unit: string
  stock: number
}

const fetcher = (url: string) => fetch(url).then((r) => r.json())

export default function CustomerGroupOrdersPage() {
  const { t, locale } = useLanguage()
  const { data: session } = useSession()
  const { data: groupPayload, mutate } = useSWR<{ groups: CommunityGroup[] }>("/api/group-orders", fetcher)
  const { data: productPayload } = useSWR<{ products?: ProductOption[] } | ProductOption[]>(
    "/api/products?limit=48&sort=newest",
    fetcher
  )

  const groups = groupPayload?.groups || []
  const products: ProductOption[] = Array.isArray(productPayload)
    ? productPayload
    : Array.isArray(productPayload?.products)
    ? productPayload.products
    : []

  const [joinQty, setJoinQty] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [form, setForm] = useState({
    productId: "",
    title: "",
    deliveryArea: "",
    targetQty: "10",
    minQty: "5",
    initialQuantity: "1",
    cutoffAt: "",
  })

  const createGroup = async (e: React.FormEvent) => {
    e.preventDefault()
    setBusy(true)
    try {
      const res = await fetch("/api/group-orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          productId: Number(form.productId),
          targetQty: Number(form.targetQty),
          minQty: Number(form.minQty),
          initialQuantity: Number(form.initialQuantity),
          cutoffAt: new Date(form.cutoffAt).toISOString(),
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not create group order.")
      toast.success(t("Community group order created!"))
      setForm({ productId: "", title: "", deliveryArea: "", targetQty: "10", minQty: "5", initialQuantity: "1", cutoffAt: "" })
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Creation failed.")
    } finally {
      setBusy(false)
    }
  }

  const joinGroup = async (groupOrderId: number) => {
    const qty = Number(joinQty[groupOrderId] || "1")
    if (!Number.isInteger(qty) || qty < 1) {
      toast.error(t("Enter a valid positive quantity."))
      return
    }
    try {
      const res = await fetch("/api/group-orders/join", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupOrderId, quantity: qty }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not join group.")
      toast.success(t("Joined community group order!"))
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Join failed.")
    }
  }

  const closeGroup = async (groupOrderId: number) => {
    try {
      const res = await fetch("/api/group-orders/close", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ groupOrderId }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not close group.")
      toast.success(`Created ${payload.orders?.length || 0} individual order(s).`)
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Could not close group.")
    }
  }

  return (
    <div className="space-y-6 max-w-6xl">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-[#1D2816] flex items-center gap-2">
            <Users className="h-6 w-6 text-[#6B8E23]" /> {t("Community Group Ordering")} </h1>
          <p className="text-sm text-[#5e6b54]">
            {t("Pool neighbour demand for farm harvests before the deadline. Groups convert into individual pending orders once minimum commitments are met.")} </p>
        </div>
        <Link href="/community-orders" className="text-xs font-semibold text-[#6B8E23] hover:underline flex items-center gap-1">
          {t("Open standalone page")} <ArrowRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        {/* Create Form */}
        <Card className="border-[#E5D7C4] bg-white h-fit">
          <CardHeader>
            <CardTitle className="text-base">{t("Start a Neighbourhood Group")}</CardTitle>
            <CardDescription className="text-xs">
              {t("Products are priced at listed farm rates; no unverified discounts are claimed.")} </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={createGroup} className="space-y-3 text-sm">
              <div className="space-y-1">
                <Label htmlFor="go-product">{t("Marketplace Product")}</Label>
                <select
                  id="go-product"
                  required
                  value={form.productId}
                  onChange={(e) => setForm({ ...form, productId: e.target.value })}
                  className="flex h-9 w-full rounded-md border border-[#E5D7C4] bg-white px-2 text-sm"
                >
                  <option value="">{t("Select a product")}</option>
                  {products.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name} · ₹{p.price}/{p.unit}  {t("(stock")} {p.stock})
                    </option>
                  ))}
                </select>
              </div>
              <div className="space-y-1">
                <Label htmlFor="go-title">{t("Group Title")}</Label>
                <Input
                  id="go-title"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  placeholder={t("e.g., Sunday Farm Basket — Vidyanagar")}
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="go-area">{t("Delivery Area")}</Label>
                <Input
                  id="go-area"
                  required
                  value={form.deliveryArea}
                  onChange={(e) => setForm({ ...form, deliveryArea: e.target.value })}
                  placeholder={t("Neighbourhood / Ward")}
                />
              </div>
              <div className="grid grid-cols-3 gap-2">
                <div className="space-y-1">
                  <Label htmlFor="go-min">{t("Min Qty")}</Label>
                  <Input
                    id="go-min"
                    type="number"
                    min={1}
                    required
                    value={form.minQty}
                    onChange={(e) => setForm({ ...form, minQty: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="go-target">{t("Target")}</Label>
                  <Input
                    id="go-target"
                    type="number"
                    min={1}
                    required
                    value={form.targetQty}
                    onChange={(e) => setForm({ ...form, targetQty: e.target.value })}
                  />
                </div>
                <div className="space-y-1">
                  <Label htmlFor="go-init">{t("Your Qty")}</Label>
                  <Input
                    id="go-init"
                    type="number"
                    min={1}
                    required
                    value={form.initialQuantity}
                    onChange={(e) => setForm({ ...form, initialQuantity: e.target.value })}
                  />
                </div>
              </div>
              <div className="space-y-1">
                <Label htmlFor="go-cutoff">{t("Join Deadline")}</Label>
                <Input
                  id="go-cutoff"
                  type="datetime-local"
                  required
                  value={form.cutoffAt}
                  onChange={(e) => setForm({ ...form, cutoffAt: e.target.value })}
                />
              </div>
              <Button type="submit" disabled={busy} className="w-full gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
                {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
                {t("Create Group Order")} </Button>
            </form>
          </CardContent>
        </Card>

        {/* Open Groups List */}
        <div className="lg:col-span-2 space-y-4">
          {groups.length === 0 ? (
            <Card className="border-dashed border-[#d7c6b0] bg-white">
              <CardContent className="p-10 text-center space-y-2">
                <Package className="mx-auto h-10 w-10 text-[#6B8E23]" />
                <p className="font-bold text-[#1D2816]">{t("No open community group orders")}</p>
                <p className="text-xs text-[#5e6b54]">{t("Create the first neighbourhood pool on the left.")}</p>
              </CardContent>
            </Card>
          ) : (
            groups.map((g) => (
              <Card key={g.id} className="border-[#E5D7C4] bg-white">
                <CardContent className="p-5 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="font-bold text-base text-[#1D2816]">{g.title}</h2>
                      <p className="text-xs text-[#5e6b54]">
                        {g.product.name} · ₹{g.product.price}/{g.product.unit}  {t("· Area:")} {g.deliveryArea}
                      </p>
                    </div>
                    <span className="rounded-full bg-[#eaf3e9] px-2.5 py-0.5 text-xs font-bold text-[#354024]">
                       {t("OPEN")} </span>
                  </div>

                  <div className="grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-[#F8F5F0] p-2.5">
                      <p className="font-bold text-sm text-[#1D2816]">
                        {g.committedQuantity}/{g.targetQty}
                      </p>
                      <p className="text-[#5e6b54]">{t("Min")} {g.minQty} {g.product.unit}</p>
                    </div>
                    <div className="rounded-xl bg-[#F8F5F0] p-2.5">
                      <p className="font-bold text-sm text-[#1D2816]">{g.members}</p>
                      <p className="text-[#5e6b54]">{t("Participants")}</p>
                    </div>
                    <div className="rounded-xl bg-[#F8F5F0] p-2.5">
                      <p className="font-bold text-sm text-[#354024]">₹{g.product.price}</p>
                      <p className="text-[#5e6b54]">{t("per")} {g.product.unit}</p>
                    </div>
                  </div>

                  <p className="flex items-center gap-1.5 text-xs text-[#5e6b54]">
                    <Clock3 className="h-3.5 w-3.5 text-[#6B8E23]" />
                     {t("Closes")} {new Date(g.cutoffAt).toLocaleString(locale)}
                  </p>

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <Input
                      type="number"
                      min={1}
                      max={g.product.stock}
                      value={joinQty[g.id] || "1"}
                      onChange={(e) => setJoinQty((prev) => ({ ...prev, [g.id]: e.target.value }))}
                      aria-label={`Quantity to join ${g.title}`}
                      className="h-8 w-20 text-xs border-[#E5D7C4]"
                    />
                    <Button size="sm" onClick={() => joinGroup(g.id)} className="bg-[#354024] hover:bg-[#273019] text-white h-8 text-xs">
                       {t("Join Group")} </Button>
                    {Number(session?.user?.id) === g.creatorId && (
                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => closeGroup(g.id)}
                        className="h-8 text-xs border-[#6B8E23] text-[#354024]"
                      >
                         {t("Close & Create Orders")} </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            ))
          )}
        </div>
      </div>
    </div>
  )
}
