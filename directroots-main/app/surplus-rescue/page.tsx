"use client"
import { useEffect, useState } from "react"
import Link from "next/link"
import { Recycle, Leaf, ArrowLeft, ShoppingBasket, Clock3 } from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"

interface SurplusOfferPayload {
  product?: string
  offerPrice?: number | string
  normalPrice?: number | string
  unit?: string
  quantity?: number | string
  expires?: string
}

interface SurplusOfferItem {
  id: number | string
  producer?: string
  reservationEnabled?: boolean
  payload?: SurplusOfferPayload
}

export default function SurplusRescuePage() {
  const { t } = useLanguage()
  const [listings, setListings] = useState<SurplusOfferItem[]>([])
  const [loading, setLoading] = useState(true)
  const [notice, setNotice] = useState("")
  const reserve = async (listingId: number) => {
    const raw = window.prompt("How many units would you like to reserve?", "1")
    if (raw === null) return
    const quantity = Number(raw)
    if (!Number.isFinite(quantity) || quantity <= 0) { setNotice("Enter a valid quantity."); return }
    const response = await fetch("/api/innovation/surplus/reserve", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ listingId, quantity }) })
    const data = await response.json()
    setNotice(data.message || data.error || "Reservation request completed.")
    if (response.ok) { const refreshed = await fetch("/api/innovation/surplus").then(r => r.json()); setListings(refreshed.listings || []) }
  }
  useEffect(() => { fetch("/api/innovation/surplus").then(r => r.ok ? r.json() : { listings: [] }).then(d => setListings(d.listings || [])).catch(() => setListings([])).finally(() => setLoading(false)) }, [])
  return <main className="min-h-[75vh] bg-[#f5f7f1] px-5 py-12 text-[#183729]"><div className="mx-auto max-w-6xl"><Link href="/innovation" className="inline-flex items-center gap-2 text-sm font-semibold text-[#1e6a4b]"><ArrowLeft size={15}/> {t("Innovation Studio")}</Link><div className="mt-7 rounded-3xl bg-[#204632] p-8 text-white md:p-12"><div className="flex items-center gap-2 text-xs font-bold tracking-[.18em] text-[#c4dfbb]"><Recycle size={16}/> {t("SAVE THE HARVEST")}</div><h1 className="mt-4 text-4xl font-bold tracking-tight">{t("Good food deserves")}<br/>{t("a second chance.")}</h1><p className="mt-4 max-w-xl text-sm leading-7 text-[#d1e0d0]">{t("Discover surplus farm produce offered by local producers at reduced prices. Every offer is subject to availability and seller confirmation.")}</p><Link href="/innovation" className="mt-6 inline-flex items-center gap-2 rounded-xl bg-[#d8e8ce] px-4 py-3 text-sm font-bold text-[#204632]">{t("Create a producer offer")} <ArrowLeft className="rotate-180" size={15}/></Link></div><div className="mt-9 flex items-end justify-between"><div><p className="text-xs font-bold tracking-[.16em] text-[#849286]">{t("COMMUNITY MARKETPLACE")}</p><h2 className="mt-2 text-2xl font-bold">{t("Available surplus offers")}</h2></div><span className="text-xs text-[#829084]">{listings.length} {t("offers")}</span></div>{notice && <p className="mt-4 rounded-xl bg-[#eaf3e9] p-3 text-sm text-[#245b3c]">{notice}</p>}{loading ? <p className="py-12 text-center text-sm text-[#849286]">{t("Loading offers…")}</p> : listings.length ? <div className="mt-5 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{listings.map(item => { const p = item.payload || {}; return <article key={item.id} className="rounded-2xl border border-[#e0e9dd] bg-white p-5"><div className="flex items-center justify-between"><span className="rounded-full bg-[#edf6eb] px-3 py-1 text-[10px] font-bold text-[#28734d]">{t("SURPLUS RESCUE")}</span><Leaf className="text-[#6b9a70]" size={18}/></div><h3 className="mt-4 text-xl font-bold">{p.product}</h3><p className="mt-1 text-xs text-[#849286]">{t("From")} {item.producer || "Local producer"}</p><div className="mt-4 flex items-end gap-3"><strong className="text-2xl text-[#1e6a4b]">₹{p.offerPrice}<small className="text-xs"> / {p.unit}</small></strong><del className="pb-1 text-xs text-[#9aa69a]">₹{p.normalPrice}</del></div><p className="mt-3 text-xs text-[#68796d]">{p.quantity} {p.unit}  {t("available")}</p>{p.expires && <p className="mt-2 flex items-center gap-1 text-xs text-[#829084]"><Clock3 size={13}/>  {t("Offer ends")} {p.expires}</p>}<div className="mt-4 rounded-lg bg-[#f5f8f3] p-3 text-[10px] leading-5 text-[#7c8a7e]">{t("Reservation reduces available quantity. Producer confirmation and payment/collection are handled separately.")}</div>{item.reservationEnabled && <button onClick={() => reserve(Number(item.id))} className="mt-4 w-full rounded-xl bg-[#204632] px-4 py-3 text-sm font-bold text-white">{t("Reserve quantity")}</button>}</article> })}</div> : <div className="mt-6 rounded-2xl border border-dashed border-[#cddacb] bg-white p-12 text-center"><ShoppingBasket className="mx-auto text-[#8ca18d]" size={32}/><h3 className="mt-4 text-lg font-bold">{t("No surplus offers yet")}</h3><p className="mt-2 text-sm text-[#829084]">{t("When producers publish surplus listings, they will appear here.")}</p></div>}</div></main>
}
