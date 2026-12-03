"use client"

import Link from "next/link"
import { ArrowRight, BadgeIndianRupee, Leaf, MapPin, Mic, QrCode, Recycle, Sprout, Truck, Users, WandSparkles, ShieldCheck } from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"
import { HomePublicMarketplace } from "@/components/home-public-marketplace"

const highlights = [
  { icon: Sprout, title: "Harvest intelligence", text: "Plan upcoming crops, record expected availability and prepare for local demand." },
  { icon: BadgeIndianRupee, title: "Fair price guidance", text: "Understand production costs, break-even price and your chosen margin." },
  { icon: QrCode, title: "Farm-to-home traceability", text: "Give each produce batch a clear identity and a record of its journey." },
  { icon: Recycle, title: "Surplus rescue", text: "Help extra produce find nearby buyers before it goes unsold." },
  { icon: Mic, title: "Voice-first farming", text: "Prepare product listings with spoken requests in supported local languages." },
  { icon: Users, title: "Community delivery", text: "Coordinate nearby orders and explore more efficient shared routes." },
]

export default function HomePage() {
  const { t } = useLanguage()

  return (
    <div className="bg-[#f5f7f1] text-[#183729]">
      <section className="relative overflow-hidden bg-[#193f2f] text-white">
        <div className="pointer-events-none absolute -right-24 -top-32 h-[520px] w-[520px] rounded-full border border-white/10" />
        <div className="pointer-events-none absolute -right-8 -top-16 h-[390px] w-[390px] rounded-full border border-white/10" />
        <div className="relative mx-auto grid max-w-7xl items-center gap-12 px-5 py-16 md:grid-cols-[1.1fr_.9fr] md:px-8 md:py-24">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full border border-[#739477] bg-[#315b43] px-4 py-2 text-[10px] font-bold tracking-[.17em] text-[#d5e8ce]">
              <Leaf size={14} /> {t("AI-POWERED HYPERLOCAL AGRICULTURE")}
            </span>
            <h1 className="mt-7 max-w-3xl text-5xl font-bold leading-[1.08] tracking-[-.04em] md:text-6xl">
              {t("A smarter way to grow")} <span className="text-[#b8d7a7]">{t("together.")}</span>
            </h1>
            <p className="mt-6 max-w-xl text-base leading-8 text-[#d1dfd0]">
              {t("DirectRoots connects farmers, artisans and customers through intelligent harvest planning, transparent pricing, local discovery and sustainable delivery.")}
            </p>
            <div className="mt-9 flex flex-wrap gap-3">
              <Link
                href="/marketplace"
                className="inline-flex items-center gap-2 rounded-xl bg-[#d8e8ce] px-6 py-3.5 text-sm font-bold text-[#193f2f] transition hover:bg-white"
              >
                {t("Explore marketplace")} <ArrowRight size={17} />
              </Link>
              <Link
                href="/innovation"
                className="inline-flex items-center gap-2 rounded-xl border border-white/30 px-6 py-3.5 text-sm font-bold text-white transition hover:bg-white/10"
              >
                {t("Explore Innovation Studio")} <WandSparkles size={16} />
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-6 text-xs text-[#c3d6c1]">
              <span className="flex items-center gap-2"><MapPin size={15} /> {t("Hyperlocal discovery")}</span>
              <span className="flex items-center gap-2"><ShieldCheck size={15} /> {t("Producer-first trade")}</span>
              <span className="flex items-center gap-2"><Truck size={15} /> {t("Smarter delivery")}</span>
            </div>
          </div>

          <div className="relative mx-auto w-full max-w-md">
            <div className="rounded-[28px] border border-white/15 bg-white/5 p-4 shadow-2xl backdrop-blur">
              <div className="rounded-[20px] bg-[#f4f7ef] p-5 text-[#183729]">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-[9px] font-extrabold tracking-[.17em] text-[#829084]">{t("DIRECTROOTS FARM INTELLIGENCE")}</p>
                    <h2 className="mt-2 text-xl font-bold">{t("Good morning, grower.")}</h2>
                  </div>
                  <div className="grid h-10 w-10 place-items-center rounded-xl bg-[#e2efdf] text-[#26724a]">
                    <Sprout />
                  </div>
                </div>
                <div className="mt-5 grid grid-cols-2 gap-3">
                  <div className="rounded-xl bg-white p-4">
                    <p className="text-[9px] font-bold tracking-wider text-[#8a978b]">{t("UPCOMING HARVEST")}</p>
                    <strong className="mt-2 block text-2xl">12 <small className="text-xs font-semibold">{t("days")}</small></strong>
                    <span className="text-[10px] text-[#6f806f]">{t("Farmer-entered estimate")}</span>
                  </div>
                  <div className="rounded-xl bg-white p-4">
                    <p className="text-[9px] font-bold tracking-wider text-[#8a978b]">{t("PRICE GUIDANCE")}</p>
                    <strong className="mt-2 block text-2xl">₹24<small className="text-xs font-semibold">/{t("kg")}</small></strong>
                    <span className="text-[10px] text-[#6f806f]">{t("Illustrative calculation")}</span>
                  </div>
                </div>
                <div className="mt-3 rounded-xl bg-white p-4">
                  <div className="flex items-center justify-between">
                    <strong className="text-xs">{t("Farm activity")}</strong>
                    <span className="text-[9px] font-bold text-[#43845a]">{t("THIS WEEK")}</span>
                  </div>
                  <div className="mt-4 flex h-20 items-end gap-2">
                    {[36, 55, 42, 72, 58, 88, 67].map((v, i) => (
                      <div key={i} className="flex-1 rounded-t-md bg-[#83ae83]" style={{ height: `${v}%` }} />
                    ))}
                  </div>
                  <div className="mt-2 flex justify-between text-[8px] text-[#9aa59a]">
                    <span>{t("MON")}</span><span>{t("TUE")}</span><span>{t("WED")}</span><span>{t("THU")}</span><span>{t("FRI")}</span><span>{t("SAT")}</span><span>{t("SUN")}</span>
                  </div>
                </div>
                <div className="mt-3 flex items-center gap-3 rounded-xl bg-[#e7f0e4] p-3">
                  <div className="grid h-9 w-9 place-items-center rounded-lg bg-white text-[#28734d]">
                    <Recycle size={18} />
                  </div>
                  <div>
                    <strong className="block text-[11px]">{t("Save the Harvest")}</strong>
                    <span className="text-[9px] text-[#6d806f]">{t("Give surplus produce a second chance.")}</span>
                  </div>
                </div>
              </div>
            </div>
            <div className="absolute -bottom-5 -left-7 rounded-xl bg-[#d9e8d1] px-4 py-3 text-[#244c38] shadow-xl">
              <div className="flex items-center gap-2">
                <Leaf size={17} />
                <span className="text-[10px] font-extrabold">{t("GROW LOCAL. LIVE BETTER.")}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Public Live Marketplace Showcase right on Homepage */}
      <HomePublicMarketplace />

      <section id="features" className="mx-auto max-w-7xl px-5 py-14 md:px-8 md:py-16">
        <div className="max-w-2xl">
          <p className="text-[10px] font-extrabold tracking-[.18em] text-[#7f9581]">{t("ONE CONNECTED ECOSYSTEM")}</p>
          <h2 className="mt-3 text-3xl font-bold tracking-[-.04em] md:text-4xl">
            {t("More than a marketplace.")}<br />
            <span className="text-[#43845a]">{t("A better local food system.")}</span>
          </h2>
          <p className="mt-4 text-sm leading-7 text-[#758477]">
            {t("Tools designed around the real needs of producers and communities — from planning what to grow to helping customers discover where their food comes from.")}
          </p>
        </div>
        <div className="mt-10 grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {highlights.map((item) => (
            <article key={item.title} className="rounded-2xl border border-[#e2e9df] bg-white p-6 transition hover:-translate-y-1 hover:shadow-lg">
              <div className="grid h-11 w-11 place-items-center rounded-xl bg-[#edf5eb] text-[#28734d]">
                <item.icon size={21} />
              </div>
              <h3 className="mt-5 text-base font-bold">{t(item.title)}</h3>
              <p className="mt-2 text-xs leading-6 text-[#7a897d]">{t(item.text)}</p>
            </article>
          ))}
        </div>
        <div className="mt-8 rounded-2xl bg-[#eaf2e7] p-6 md:flex md:items-center md:justify-between md:p-8">
          <div>
            <p className="text-[9px] font-extrabold tracking-[.16em] text-[#6f8a71]">{t("THE DIRECTROOTS 2.0 EXPERIENCE")}</p>
            <h3 className="mt-2 text-xl font-bold">{t("Explore all eight innovation tools")}</h3>
            <p className="mt-1 text-xs text-[#748575]">
              {t("Harvest, pricing, QR traceability, surplus, voice, group delivery, smart shopping and recipe-to-cart.")}
            </p>
          </div>
          <Link href="/innovation" className="mt-5 inline-flex items-center gap-2 rounded-xl bg-[#1e6a4b] px-5 py-3 text-xs font-bold text-white md:mt-0">
            {t("Open Innovation Studio")} <ArrowRight size={15} />
          </Link>
        </div>
      </section>

      <section id="about" className="bg-[#204632] px-5 py-14 text-white md:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-start justify-between gap-6 md:flex-row md:items-center">
          <div>
            <p className="text-[10px] font-bold tracking-[.18em] text-[#b8d7a7]">{t("ROOTED IN COMMUNITY")}</p>
            <h2 className="mt-3 text-3xl font-bold tracking-tight">
              {t("Better connections.")}<br />{t("Stronger local roots.")}
            </h2>
            <p className="mt-3 max-w-lg text-xs leading-6 text-[#c6d8c6]">
              {t("Discover nearby produce, support local producers and make more informed choices with DirectRoots.")}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/marketplace" className="rounded-xl bg-[#d8e8ce] px-5 py-3 text-xs font-bold text-[#204632]">
              {t("Shop local")}
            </Link>
            <Link href="/register" className="rounded-xl border border-white/30 px-5 py-3 text-xs font-bold text-white">
              {t("Join DirectRoots")}
            </Link>
          </div>
        </div>
      </section>
    </div>
  )
}
