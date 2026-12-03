"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { ArrowLeft, Users, Package, Clock3, Plus } from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"
type CommunityProduct = {
  id: number
  name: string
  price: number
  unit: string
  stock: number
}

type CommunityGroup = {
  id: number
  title: string
  creatorId: number
  deliveryArea: string
  targetQty: number
  committedQuantity: number
  members: number
  cutoffAt: string
  product: CommunityProduct
}
export default function CommunityOrdersPage() {
  const { t, locale } = useLanguage()
  const { data: session } = useSession()
  const [groups, setGroups] = useState<CommunityGroup[]>([])
  const [products, setProducts] = useState<CommunityProduct[]>([])
  const [notice, setNotice] = useState(""), [busy, setBusy] = useState(false)
  const [form, setForm] = useState({ productId: "", targetQty: "10", minQty: "5", initialQuantity: "1", deliveryArea: "", cutoffAt: "", title: "" })
  const refresh = async () => { const [g, p] = await Promise.all([fetch("/api/group-orders").then(r => r.json()), fetch("/api/products?limit=48&sort=newest").then(r => r.json())]); setGroups(g.groups || []); setProducts(Array.isArray(p) ? p : Array.isArray(p?.products) ? p.products : []) }
  useEffect(() => {
    let cancelled = false

    Promise.all([
      fetch("/api/group-orders").then(r => r.json()),
      fetch("/api/products?limit=48&sort=newest").then(r => r.json())
    ])
      .then(([g, p]) => {
        if (cancelled) return
        setGroups(g.groups || [])
        setProducts(Array.isArray(p) ? p : Array.isArray(p?.products) ? p.products : [])
      })
      .catch(() => {
        if (!cancelled) setNotice("Unable to load community orders.")
      })

    return () => {
      cancelled = true
    }
  }, [])
  const create = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); setNotice(""); try { const r = await fetch("/api/group-orders", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ ...form, productId: Number(form.productId), targetQty: Number(form.targetQty), minQty: Number(form.minQty), initialQuantity: Number(form.initialQuantity), cutoffAt: new Date(form.cutoffAt).toISOString() }) }); const d = await r.json(); if (!r.ok) throw new Error(d.error); setNotice("Community order created. Share it with neighbours so they can join."); await refresh() } catch (e) { setNotice(e instanceof Error ? e.message : "Unable to create group order.") } finally { setBusy(false) } }
  const join = async (id: number) => { const raw = window.prompt("Quantity to join with", "1"); if (raw === null) return; const r = await fetch("/api/group-orders/join", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ groupOrderId: id, quantity: Number(raw) }) }); const d = await r.json(); setNotice(d.error || "You joined the community order."); if (r.ok) await refresh() }
  const close = async (id: number) => { if (!window.confirm("Close this group and create individual customer orders? This will reserve product stock.")) return; const r = await fetch("/api/group-orders/close", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ groupOrderId: id }) }); const d = await r.json(); setNotice(d.error || `Created ${d.orders?.length || 0} customer orders.`); if (r.ok) await refresh() }
  return <main className="min-h-screen bg-[#f5f7f1] px-5 py-10 text-[#183729]"><div className="mx-auto max-w-6xl"><Link href="/innovation" className="inline-flex items-center gap-2 text-sm font-semibold text-[#1e6a4b]"><ArrowLeft size={16}/> {t("Innovation Studio")}</Link><div className="mt-6 rounded-3xl bg-[#204632] p-8 text-white"><div className="flex items-center gap-2 text-xs font-bold tracking-[.18em] text-[#c4dfbb]"><Users size={16}/> {t("COMMUNITY BUYING")}</div><h1 className="mt-3 text-3xl font-bold">{t("Community Group Orders")}</h1><p className="mt-2 max-w-2xl text-sm leading-6 text-[#d1e0d0]">{t("Create a shared product order, invite neighbours to commit quantities, then close the group to create individual customer orders with stock checks.")}</p></div>{notice && <p className="mt-5 rounded-xl bg-[#eaf3e9] p-4 text-sm text-[#245b3c]">{notice}</p>}<div className="mt-7 grid gap-6 lg:grid-cols-[.9fr_1.1fr]"><form onSubmit={create} className="rounded-2xl border border-[#e0e9dd] bg-white p-6"><h2 className="text-xl font-bold">{t("Create a group")}</h2><label className="mt-4 block text-sm font-semibold">{t("Available product")}<select required value={form.productId} onChange={e => setForm({ ...form, productId: e.target.value })} className="mt-2 w-full rounded-xl border p-3"> <option value="">{t("Select a product")}</option>{products.map(p => <option key={p.id} value={p.id}>{p.name} · ₹{p.price}/{p.unit} · {t("stock")} {p.stock}</option>)}</select></label>{([['Title','title','text'],['Target quantity','targetQty','number'],['Minimum quantity','minQty','number'],['Your initial quantity','initialQuantity','number'],['Delivery area','deliveryArea','text'],['Join deadline','cutoffAt','datetime-local']] as const).map(([label,key,type]) => <label key={key} className="mt-4 block text-sm font-semibold">{t(label)}<input required type={type} min={type === 'number' ? 1 : undefined} value={form[key]} onChange={e => setForm({ ...form, [key]: e.target.value })} className="mt-2 w-full rounded-xl border p-3" /></label>)}<button disabled={busy} className="mt-5 flex w-full items-center justify-center gap-2 rounded-xl bg-[#204632] px-4 py-3 font-bold text-white disabled:opacity-50"><Plus size={17}/>{busy ? t("Creating…") : t("Create group order")}</button><p className="mt-3 text-xs leading-5 text-[#829084]">{t("Only products already listed by producers can be selected. Group close creates separate pending orders; payment and delivery are handled through the normal order workflow.")}</p></form><section><div className="flex items-center justify-between"><h2 className="text-xl font-bold">{t("Open community orders")}</h2><span className="text-xs text-[#829084]">{groups.length} {t("open")}</span></div><div className="mt-4 space-y-4">{groups.map(g => <article key={g.id} className="rounded-2xl border border-[#e0e9dd] bg-white p-5"><div className="flex flex-wrap items-start justify-between gap-3"><div><h3 className="text-lg font-bold">{g.title}</h3><p className="mt-1 text-xs text-[#829084]">{g.product.name} · {g.deliveryArea}</p></div><span className="rounded-full bg-[#edf6eb] px-3 py-1 text-xs font-bold text-[#28734d]">{t("OPEN")}</span></div><div className="mt-4 grid grid-cols-3 gap-2 text-center"><div className="rounded-xl bg-[#f5f8f3] p-3"><strong>{g.committedQuantity}/{g.targetQty}</strong><p className="text-[10px] text-[#829084]">{t("Committed")}</p></div><div className="rounded-xl bg-[#f5f8f3] p-3"><strong>{g.members}</strong><p className="text-[10px] text-[#829084]">{t("Members")}</p></div><div className="rounded-xl bg-[#f5f8f3] p-3"><strong>₹{g.product.price}</strong><p className="text-[10px] text-[#829084]">{t("Per")} {g.product.unit}</p></div></div><p className="mt-3 flex items-center gap-2 text-xs text-[#829084]"><Clock3 size={14}/> {t("Closes")} {new Date(g.cutoffAt).toLocaleString(locale)}</p><div className="mt-4 flex flex-wrap gap-2"><button onClick={() => join(g.id)} className="rounded-xl bg-[#204632] px-4 py-2 text-sm font-semibold text-white">{t("Join group")}</button>{Number(session?.user?.id) === g.creatorId && <button onClick={() => close(g.id)} className="rounded-xl border border-[#cbd8ca] px-4 py-2 text-sm font-semibold">{t("Close & create orders")}</button>}</div></article>)}{!groups.length && <div className="rounded-2xl border border-dashed border-[#cddacb] bg-white p-10 text-center"><Package className="mx-auto text-[#8ca18d]"/><p className="mt-3 text-sm text-[#829084]">{t("No open group orders yet.")}</p></div>}</div></section></div></div></main>
}


