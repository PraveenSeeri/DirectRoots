"use client"

import { useEffect, useMemo, useRef, useState } from "react"
import type { LucideIcon } from "lucide-react"
import type { MarketPrice } from "@/lib/agmarknet"
import { useCart, type Product } from "@/lib/cart-context"
import { useSession } from "next-auth/react"
import Image from "next/image"
import Link from "next/link"
import {
  ArrowRight, BadgeIndianRupee, CalendarDays, CheckCircle2, ChevronRight, CircleHelp,
  ClipboardList, Copy, Leaf, MapPin, Mic, Package, QrCode, Recycle,
  Route, ShoppingBasket, Sparkles, Sprout, Truck, Users, WandSparkles,
} from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"

type FeatureKey = "overview" | "harvest" | "price" | "traceability" | "surplus" | "voice" | "groups" | "shopping" | "recipe"

type ShoppingSuggestion = {
  productId?: number | string
  productName?: string
}

type RecipeIngredient = {
  name?: string
}

type AIOutput = {
  [key: string]: unknown
  intent?: string
  response?: string
  error?: string
  note?: string
  suggestions?: ShoppingSuggestion[]
  ingredients?: RecipeIngredient[]
}

type ListingDraft = {
  name: string
  stock: string
  unit: string
  price: string
  category: string
  description: string
}

type WeatherForecast = {
  timezone?: string
  daily?: {
    time?: string[]
    temperature_2m_min?: number[]
    temperature_2m_max?: number[]
    precipitation_probability_max?: (number | null)[]
    precipitation_sum?: number[]
    wind_speed_10m_max?: number[]
  }
}

type SpeechRecognitionAlternativeLike = { transcript: string }
type SpeechRecognitionEventLike = {
  results: ArrayLike<ArrayLike<SpeechRecognitionAlternativeLike>>
}
type SpeechRecognitionLike = {
  lang: string
  interimResults: boolean
  maxAlternatives: number
  onstart: (() => void) | null
  onresult: ((event: SpeechRecognitionEventLike) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}
type SpeechRecognitionWindow = Window & {
  SpeechRecognition?: new () => SpeechRecognitionLike
  webkitSpeechRecognition?: new () => SpeechRecognitionLike
}
type FarmerProduct = {
  id: number
  name: string
  category: string
  price: number
  unit: string
  stock: number
}

type FarmerOrderItem = {
  status: string
  price: number
  quantity: number
  product?: { name?: string } | null
}

type FarmerOrder = {
  id: number
  createdAt: string
  status: string
  total: number
  items: FarmerOrderItem[]
}
type MarketplaceProduct = Omit<Product, "id"> & {
  id: number | string
}
type SavedRecord = { id: string; type: string; title: string; payload: Record<string, unknown>; createdAt: string }

const modules: { id: FeatureKey; title: string; subtitle: string; icon: LucideIcon; tag: string }[] = [
  { id: "harvest", title: "Harvest Intelligence", subtitle: "Plan harvests and open early interest", icon: Sprout, tag: "FARMER AI" },
  { id: "price", title: "Smart Price Advisor", subtitle: "Understand costs, break-even and margin", icon: BadgeIndianRupee, tag: "PRICE INTELLIGENCE" },
  { id: "traceability", title: "QR Farm Traceability", subtitle: "Create a transparent batch journey", icon: QrCode, tag: "TRUST" },
  { id: "surplus", title: "Surplus Rescue", subtitle: "Move extra produce before it goes unsold", icon: Recycle, tag: "FOOD WASTE" },
  { id: "voice", title: "Voice Farmer Assistant", subtitle: "Speak in English or Kannada to create a draft", icon: Mic, tag: "VOICE AI" },
  { id: "groups", title: "Community Group Ordering", subtitle: "Coordinate nearby orders and shared delivery", icon: Users, tag: "SMART LOGISTICS" },
  { id: "shopping", title: "Personal Shopping Assistant", subtitle: "Build a basket around your needs and budget", icon: ShoppingBasket, tag: "CUSTOMER AI" },
  { id: "recipe", title: "Recipe-to-Cart", subtitle: "Turn a dish into an ingredient checklist", icon: WandSparkles, tag: "MEAL PLANNING" },
]

const sampleProducts = ["Tomatoes", "Onions", "Potatoes", "Carrots", "Spinach", "Beans", "Brinjal", "Green chillies", "Coriander", "Cabbage"]
const money = (n: number) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 2 }).format(Number.isFinite(n) ? n : 0)

export default function InnovationPage() {
  const { t, locale } = useLanguage()
  const { addToCart } = useCart()
  const { data: session } = useSession()
  const [active, setActive] = useState<FeatureKey>("overview")
  const [records, setRecords] = useState<SavedRecord[]>([])
  const [notice, setNotice] = useState("")
  const [busy, setBusy] = useState(false)
  const [aiOutput, setAiOutput] = useState<AIOutput | null>(null)
  const [isAISpeaking, setIsAISpeaking] = useState(false)
  const [aiText, setAiText] = useState("")
  const [harvest, setHarvest] = useState({ crop: "Tomato", variety: "", sowing: "", harvestDate: "", land: "1", quantity: "100", unit: "kg" })
  const [weatherCoords, setWeatherCoords] = useState({ lat: "17.9104", lon: "77.5199" })
  const [weatherForecast, setWeatherForecast] = useState<WeatherForecast | null>(null)
  const [weatherNotice, setWeatherNotice] = useState("")
  const [weatherBusy, setWeatherBusy] = useState(false)
  const [price, setPrice] = useState({ product: "Tomatoes", production: "12", packaging: "3", transport: "2", margin: "25", quantity: "50" })
  const [marketState, setMarketState] = useState("Karnataka")
  const [marketDistrict, setMarketDistrict] = useState("")
  const [marketRows, setMarketRows] = useState<MarketPrice[]>([])
  const [marketSourceType, setMarketSourceType] = useState<"LIVE" | "CACHED" | "REGIONAL_BENCHMARK" | null>(null)
  const [marketNotice, setMarketNotice] = useState("")
  const [marketBusy, setMarketBusy] = useState(false)
  const [batch, setBatch] = useState({ product: "Tomatoes", batchCode: "DR-TOM-001", harvestDate: new Date().toISOString().slice(0, 10), quantity: "100", location: "" })
  const [traceEventType, setTraceEventType] = useState("HARVESTED")
  const [traceEventNote, setTraceEventNote] = useState("")
  const [surplus, setSurplus] = useState({ product: "Tomatoes", quantity: "20", unit: "kg", normalPrice: "25", offerPrice: "18", expires: "" })
  const [voiceText, setVoiceText] = useState("")
  const [voiceLanguage, setVoiceLanguage] = useState("en-IN")
  
  const [listingDraft, setListingDraft] = useState<ListingDraft | null>(null)
  const [publishBusy, setPublishBusy] = useState(false)
  const [listingPublished, setListingPublished] = useState(false)
  const publishLock = useRef(false)
const [isListening, setIsListening] = useState(false)
const recognitionRef = useRef<SpeechRecognitionLike | null>(null)
  const [group, setGroup] = useState({ customers: "5", orders: "5", separateKm: "3.5", groupedKm: "8", fee: "40" })
  const [shopping, setShopping] = useState({ budget: "300", people: "4", preference: "Everyday vegetables" })
  const [recipe, setRecipe] = useState({ dish: "Vegetable pulao", people: "4", notes: "" })

  useEffect(() => {
    try { const saved = JSON.parse(localStorage.getItem("directroots-innovation-records") || "[]"); if (Array.isArray(saved)) setRecords(saved) } catch {}
    fetch("/api/innovation/records").then(r => r.ok ? r.json() : null).then(data => {
      if (data?.records?.length) setRecords(prev => {
        const merged = [...data.records.map((r: Record<string, unknown>) => ({ ...r, id: String(r.id) })), ...prev]
        const unique = new Map(merged.map((r: SavedRecord) => [r.id, r])); return [...unique.values()]
      })
    }).catch(() => {})
  }, [])

  useEffect(() => { localStorage.setItem("directroots-innovation-records", JSON.stringify(records.slice(0, 80))) }, [records])

  const save = async (type: string, title: string, payload: Record<string, unknown>) => {
    const local: SavedRecord = { id: `local-${Date.now()}-${Math.random().toString(16).slice(2)}`, type, title, payload, createdAt: new Date().toISOString() }
    setRecords(prev => [local, ...prev].slice(0, 80)); setNotice("Saved in this browser. Sign in and configure the database to sync records to your account.")
    try {
      const endpoint = type === "surplus" ? "/api/innovation/surplus" : "/api/innovation/records"
      const response = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ type, title, payload }) })
      if (response.ok) { const data = await response.json(); const record = data.record || data.listing; setRecords(prev => [{ ...record, id: String(record.id) }, ...prev.filter(r => r.id !== local.id)]); setNotice(type === "surplus" ? "Surplus offer published to the community marketplace." : "Saved securely to your DirectRoots account.") }
      else if (type === "surplus") { const data = await response.json().catch(() => ({})); setNotice(data.error || "Surplus offer is saved locally. Sign in as a producer to publish it to the public marketplace.") }
    } catch {}
  }

  const speakAIOutput = () => {
    if (!aiOutput || typeof window === "undefined" || !("speechSynthesis" in window)) {
      setNotice("Speech is not supported by this browser.")
      return
    }

    window.speechSynthesis.cancel()

    const makeReadable = (value: unknown): string => {
      if (value === null || value === undefined) return ""
      if (Array.isArray(value)) return value.map((item, index) => `Item ${index + 1}. ${makeReadable(item)}`).join(". ")
      if (typeof value === "object") {
        return Object.entries(value).map(([key, item]) => `${key.replace(/([A-Z])/g, " $1")}. ${makeReadable(item)}`).join(". ")
      }
      return String(value)
    }

    const utterance = new SpeechSynthesisUtterance(makeReadable(aiOutput))
    utterance.lang = "en-IN"
    utterance.rate = 0.9
    utterance.onend = () => setIsAISpeaking(false)
    utterance.onerror = () => setIsAISpeaking(false)

    setIsAISpeaking(true)
    window.speechSynthesis.speak(utterance)
  }

  const stopAISpeech = () => {
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel()
    }
    setIsAISpeaking(false)
  }

  const runAI = async (task: "shopping" | "recipe" | "voice" | "harvest" | "price", input: string) => {
    setBusy(true)
    setAiOutput(null)
    setNotice("")

    try {
      if (task === "voice") {
        const command = input.toLocaleLowerCase("en-IN").trim()

        const wantsSales =
          /sales|sold|sell|selling|revenue|earnings|income|turnover/.test(command)

        const wantsProducts =
          /my products|show products|list products|my inventory|show inventory|available stock/.test(command)

        const wantsOrders =
          /my orders|show orders|list orders|orders for today|today's orders/.test(command)
        const dateKey = (value: string | Date) => {
          const date = new Date(value)
          return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`
        }

        if (wantsProducts) {
          const response = await fetch("/api/farmer/products")
          const data = await response.json()

          if (!response.ok) {
            throw new Error(data.error || "Could not load your products.")
          }

          const products: FarmerProduct[] = Array.isArray(data) ? data : []

          setAiOutput({
            intent: "show_products",
            count: products.length,
            products: products.map((product: FarmerProduct) => ({
              name: product.name,
              category: product.category,
              price: product.price,
              unit: product.unit,
              availableStock: product.stock
            })),
            response: products.length
              ? `You have ${products.length} available products in your inventory.`
              : "You do not currently have any products with available stock."
          })
          return
        }

        if (wantsSales || wantsOrders) {
          const response = await fetch("/api/farmer/orders")
          const data = await response.json()

          if (!response.ok) {
            throw new Error(data.error || "Could not load your orders.")
          }

          const orders: FarmerOrder[] = Array.isArray(data) ? data : []
          const today = dateKey(new Date())

          const weekStart = new Date()
          weekStart.setHours(0, 0, 0, 0)
          weekStart.setDate(weekStart.getDate() - ((weekStart.getDay() + 6) % 7))
          const weekStartKey = dateKey(weekStart)

          if (wantsSales) {
            const isToday = command.includes("today")

            const periodOrders = orders.filter((order: FarmerOrder) => {
              const orderDate = dateKey(order.createdAt)
              return isToday
                ? orderDate === today
                : orderDate >= weekStartKey && orderDate <= today
            })

            const deliveredItems = periodOrders.flatMap((order: FarmerOrder) =>
              (order.items || []).filter((item: FarmerOrderItem) => item.status === "DELIVERED")
            )

            const totalSales = deliveredItems.reduce(
              (sum: number, item: FarmerOrderItem) => sum + Number(item.price) * Number(item.quantity),
              0
            )

            setAiOutput({
              intent: isToday ? "today_sales" : "weekly_sales",
              period: isToday ? "Today" : "This week (Monday to today)",
              deliveredItemCount: deliveredItems.length,
              totalSales: Math.round(totalSales * 100) / 100,
              currency: "INR",
              response: `Your completed sales for ${isToday ? "today" : "this week"} are INR ${totalSales.toFixed(2)}. This includes delivered items only; pending and undelivered orders are excluded.`
            })
            return
          }

          const isToday = command.includes("today")
          const filteredOrders = isToday
            ? orders.filter((order: FarmerOrder) => dateKey(order.createdAt) === today)
            : orders

          setAiOutput({
            intent: "show_orders",
            count: filteredOrders.length,
            orders: filteredOrders.map((order: FarmerOrder) => ({
              orderId: order.id,
              date: order.createdAt,
              status: order.status,
              farmerOrderTotal: order.total,
              items: (order.items || []).map((item: FarmerOrderItem) => ({
                product: item.product?.name || "Product",
                quantity: item.quantity,
                price: item.price,
                status: item.status
              }))
            })),
            response: filteredOrders.length
              ? `Found ${filteredOrders.length} order(s) ${isToday ? "for today" : "in your order history"}.`
              : `No orders found ${isToday ? "for today" : "in your order history"}.`
          })
          return
        }
      }

      // Keep existing Gemini functionality for other requests.
      const res = await fetch("/api/innovation/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ task, input })
      })

      const data = await res.json()

      if (data.result) {
        setAiOutput(data.result)
        if (task === "voice" && data.result?.intent === "create_listing") {
          setListingDraft({
            name: String(data.result.product || ""),
            stock: String(data.result.quantity ?? ""),
            unit: String(data.result.unit || "kg"),
            price: String(data.result.price ?? ""),
            category: String(data.result.category || ""),
            description: String(data.result.description || "")
          })
          setListingPublished(false)
        } else if (task === "voice") {
          setListingDraft(null)
          setListingPublished(false)
        }
      }
      else if (data.configured === false) setAiOutput({ note: data.message })
      else setAiOutput({ error: data.error || "Could not generate a response." })

    } catch (error) {
      setAiOutput({
        error: error instanceof Error ? error.message : "Network error. Please try again."
      })
    } finally {
      setBusy(false)
    }
  }
  const priceMath = useMemo(() => {
    const cost = [price.production, price.packaging, price.transport].reduce((sum, v) => sum + Math.max(0, Number(v) || 0), 0)
    const margin = Math.min(300, Math.max(0, Number(price.margin) || 0))
    return { cost, suggested: cost * (1 + margin / 100), profit: cost * margin / 100, total: cost * (1 + margin / 100) * Math.max(0, Number(price.quantity) || 0) }
  }, [price])
  const groupedMath = useMemo(() => ({ separate: Math.max(0, Number(group.customers) || 0) * Math.max(0, Number(group.separateKm) || 0), grouped: Math.max(0, Number(group.groupedKm) || 0) }), [group])

  const addTraceEvent = async () => {
    const response = await fetch("/api/traceability/events", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ batchCode: batch.batchCode, eventType: traceEventType, note: traceEventNote, location: batch.location }) })
    const data = await response.json(); setNotice(data.error || "Batch journey event recorded and visible on the public QR page."); if (response.ok) setTraceEventNote("")
  }

  const loadWeather = async () => {
    setWeatherBusy(true); setWeatherNotice(""); setWeatherForecast(null)
    try { const q = new URLSearchParams(weatherCoords); const response = await fetch(`/api/weather?${q}`); const data = await response.json(); if (!response.ok) throw new Error(data.error || "Weather request failed."); setWeatherForecast(data); setWeatherNotice(`7-day forecast · ${data.timezone || "local timezone"} · Open-Meteo`) }
    catch (e) { setWeatherNotice(e instanceof Error ? e.message : "Weather forecast unavailable.") } finally { setWeatherBusy(false) }
  }

  const loadMarketPrices = async () => {
    setMarketBusy(true); setMarketNotice(""); setMarketRows([]); setMarketSourceType(null)
    try {
      const query = new URLSearchParams({ commodity: price.product.replace(/s$/i, ""), state: marketState, ...(marketDistrict.trim() ? { district: marketDistrict.trim() } : {}) })
      const response = await fetch(`/api/market-prices?${query}`); const data = await response.json()
      if (!response.ok) throw new Error(data.error || "Market data request failed.")
      const rows = Array.isArray(data.records) ? data.records : []
      const srcType: "LIVE" | "CACHED" | "REGIONAL_BENCHMARK" =
        data.sourceType === "LIVE" || data.sourceType === "CACHED" || data.sourceType === "REGIONAL_BENCHMARK"
          ? data.sourceType
          : "REGIONAL_BENCHMARK"
      setMarketRows(rows)
      setMarketSourceType(srcType)
      const count = rows.length
      if (!data.configured) {
        setMarketNotice(`[REGIONAL BENCHMARK] ${data.message || data.source}`)
      } else if (srcType === "LIVE") {
        setMarketNotice(`[LIVE] ${count} live AGMARKNET record(s) · ${data.source}`)
      } else if (srcType === "CACHED") {
        const cacheInfo = data.cachedFrom ? ` (cached at ${data.cachedFrom})` : ""
        setMarketNotice(`[CACHED] ${count} cached AGMARKNET record(s)${cacheInfo} · ${data.source}`)
      } else {
        setMarketNotice(`[REGIONAL BENCHMARK] ${data.source}`)
      }
    } catch (e) { setMarketNotice(e instanceof Error ? e.message : "Market data unavailable.") }
    finally { setMarketBusy(false) }
  }

  const startVoice = () => {
  const SpeechRecognition =
    (window as SpeechRecognitionWindow).SpeechRecognition ||
    (window as SpeechRecognitionWindow).webkitSpeechRecognition

  if (!SpeechRecognition) {
    setNotice("Speech recognition is not supported in this browser. Try Chrome or type your request.")
    return
  }

  if (recognitionRef.current) {
    recognitionRef.current.stop()
  }

  const recognition = new SpeechRecognition()
  recognitionRef.current = recognition

  recognition.lang = voiceLanguage
  recognition.interimResults = false
  recognition.maxAlternatives = 1

  recognition.onstart = () => setIsListening(true)

  recognition.onresult = (event: SpeechRecognitionEventLike) => {
    const text = event.results?.[0]?.[0]?.transcript || ""
    setVoiceText(text)
  }

  recognition.onerror = () => {
    setNotice("Microphone recognition failed. Check browser microphone permission or type your request.")
    setIsListening(false)
  }

  recognition.onend = () => {
    setIsListening(false)
    recognitionRef.current = null
  }

  recognition.start()
}

const stopVoice = () => {
  recognitionRef.current?.stop()
  setIsListening(false)
}

  const publishVoiceListing = async () => {
    if (publishLock.current || publishBusy || listingPublished) return
    if (!listingDraft) return

    const name = String(listingDraft.name || "").trim()
    const category = String(listingDraft.category || "").trim()
    const priceValue = Number(listingDraft.price)
    const stockValue = Number(listingDraft.stock)
    const rawUnit = String(listingDraft.unit || "kg").trim().toLowerCase()
    const unitAliases: Record<string, string> = {
      kg: "kg", kgs: "kg", kilogram: "kg", kilograms: "kg",
      piece: "piece", pieces: "piece", pcs: "piece",
      dozen: "dozen", bundle: "bundle", bundles: "bundle",
      litre: "litre", liter: "litre", litres: "litre", liters: "litre",
      gram: "gram", grams: "gram", g: "gram"
    }
    const unit = unitAliases[rawUnit] || rawUnit

    if (!name || !category || category === "All") {
      setNotice("Enter a product name and select a valid category.")
      return
    }

    if (!Number.isFinite(priceValue) || priceValue < 0) {
      setNotice("Enter a valid product price.")
      return
    }

    if (!Number.isInteger(stockValue) || stockValue <= 0) {
      setNotice("Enter a whole-number quantity greater than zero.")
      return
    }

    if (!["kg", "piece", "dozen", "bundle", "litre", "gram"].includes(unit)) {
      setNotice("Select a supported quantity unit.")
      return
    }

    publishLock.current = true
    setPublishBusy(true)
    setNotice("Publishing your product...")

    try {
      const response = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name,
          category,
          price: priceValue,
          stock: stockValue,
          unit,
          description: String(listingDraft.description || "").trim()
        })
      })

      const data = await response.json().catch(() => ({}))

      if (!response.ok) {
        setNotice(data.error || `Publishing failed (${response.status}). Please review your details.`)
        return
      }

      setListingPublished(true)
      setNotice(`${name} was successfully published to your marketplace.`)
      setAiOutput((previous: AIOutput | null) => ({
        ...previous,
        response: `${name} has been published successfully.`
      }))
    } catch {
      setNotice("Network error while publishing. Check your connection and try again.")
    } finally {
      publishLock.current = false
      setPublishBusy(false)
    }
  }

  const field = (label: string, value: string, onChange: (v: string) => void, type = "text", placeholder = "") => (
    <label className="dr-field"><span>{t(label)}</span><input type={type} value={value} placeholder={placeholder ? t(placeholder) : ""} onChange={e => onChange(e.target.value)} /></label>
  )
  const selectField = (label: string, value: string, onChange: (v: string) => void, options: string[]) => (
    <label className="dr-field"><span>{t(label)}</span><select value={value} onChange={e => onChange(e.target.value)}>{options.map(o => <option key={o} value={o}>{t(o)}</option>)}</select></label>
  )
  const button = (label: string, onClick: () => void, icon?: LucideIcon, secondary = false) => {
    const Icon = icon
    return <button className={secondary ? "dr-button secondary" : "dr-button"} onClick={onClick}>{Icon && <Icon size={16} />}{t(label)}</button>
  }
  const activeModule = modules.find(m => m.id === active)

  return (
    <div className="dr-shell">
      <div className="dr-topline"><span><Leaf size={14} /> {t("DIRECTROOTS 2.0")}</span><span>{t("LOCAL FOOD. SMARTER FUTURE.")}</span></div>
      <div className="dr-layout">
        <aside className="dr-sidebar">
          <Link href="/" className="dr-brand"><span className="dr-brand-icon"><Sprout size={22} /></span><span>{t("DirectRoots")}<small>{t("AGRI INTELLIGENCE")}</small></span></Link>
          <div className="dr-side-label">{t("WORKSPACE")}</div>
          <button className={`dr-nav ${active === "overview" ? "selected" : ""}`} onClick={() => setActive("overview")}><ClipboardList size={17} /> {t("Overview")}</button>
          <div className="dr-side-label">{t("INNOVATION STUDIO")}</div>
          {modules.map(m => <button key={m.id} className={`dr-nav ${active === m.id ? "selected" : ""}`} onClick={() => { setActive(m.id); setAiOutput(null); setNotice("") }}><m.icon size={17} />{t(m.title)}<ChevronRight size={14} className="nav-arrow" /></button>)}
          <div className="dr-sidebar-bottom"><div className="dr-help-icon"><CircleHelp size={17} /></div><strong>{t("Need a hand?")}</strong><p>{t("Explore one module at a time. Your demo records stay in this browser.")}</p><Link href="/surplus-rescue">{t("Browse surplus offers")} <ArrowRight size={13} /></Link></div>
        </aside>

        <main className="dr-main">
          <header className="dr-header"><div><div className="dr-eyebrow">{t("AGRICULTURAL COMMERCE PLATFORM /")} {active === "overview" ? t("OVERVIEW") : active.toUpperCase()}</div><h1>{activeModule ? t(activeModule.title) : t("The future of local agriculture")}</h1><p>{activeModule ? t(activeModule.subtitle) : t("One connected ecosystem for farmers, makers and conscious customers.")}</p></div><div className="dr-header-actions"><span className="dr-status"><i /> {t("SYSTEM READY")}</span><Link href="/marketplace" className="dr-market-link">{t("Marketplace")} <ArrowRight size={15} /></Link></div></header>
          {notice && <div className="dr-notice"><CheckCircle2 size={17} />{notice}<button onClick={() => setNotice("")}>×</button></div>}

          {active === "overview" && <>
            <section className="dr-hero"><div className="dr-hero-copy"><span className="dr-pill"><Sparkles size={13} /> {t("THE INTELLIGENCE LAYER")}</span><h2>{t("From farm insight")}<br />{t("to")} <em>{t("fresh delivery.")}</em></h2><p>{t("Eight connected tools that help producers plan smarter, customers shop better and communities waste less.")}</p><div className="dr-hero-actions">{button("Explore features", () => setActive("harvest"), ArrowRight)}<Link href="/farmer" className="dr-text-link">{t("Farmer dashboard")} <ArrowRight size={14} /></Link></div></div><div className="dr-hero-art"><div className="dr-orbit orbit-one"/><div className="dr-orbit orbit-two"/><div className="dr-orbit-center"><Sprout size={56} /></div><span className="orbit-label label-a">{t("GROW")}</span><span className="orbit-label label-b">{t("CONNECT")}</span><span className="orbit-label label-c">{t("DELIVER")}</span></div></section>
            <div className="dr-section-head"><div><span className="dr-eyebrow">{t("YOUR INNOVATION TOOLKIT")}</span><h2>{t("Eight ways to grow smarter")}</h2></div><span className="dr-count">{t("08 MODULES")}</span></div>
            <section className="dr-module-grid">{modules.map((m, i) => <button key={m.id} className="dr-module-card" onClick={() => { setActive(m.id); setAiOutput(null) }}><div className="dr-module-top"><span className="dr-module-icon"><m.icon size={20} /></span><span className="dr-module-number">0{i + 1}</span></div><span className="dr-module-tag">{t(m.tag)}</span><strong>{t(m.title)}</strong><p>{t(m.subtitle)}</p><span className="dr-card-open">{t("Open module")} <ArrowRight size={14} /></span></button>)}</section>
            <section className="dr-bottom-grid"><div className="dr-panel"><span className="dr-eyebrow">{t("YOUR WORKSPACE")}</span><h3>{t("Recent activity")}</h3>{records.length ? records.slice(0, 4).map(r => <div className="dr-activity" key={r.id}><span className="activity-dot"/><div><strong>{r.title}</strong><small>{new Date(r.createdAt).toLocaleString()}</small></div><span className="activity-type">{r.type}</span></div>) : <div className="dr-empty"><Package size={24} /><p>{t("No saved activity yet. Create a harvest plan, price estimate or batch record to get started.")}</p></div>}</div><div className="dr-panel dr-panel-dark"><span className="dr-eyebrow">{t("BUILT FOR REAL IMPACT")}</span><h3>{t("Better decisions.")}<br /><em>{t("Less waste.")}</em></h3><p>{t("DirectRoots brings agricultural planning, transparent trade and community logistics into one connected experience.")}</p><div className="dr-impact-line"><span><Sprout size={17} /> {t("Farmer-first")}</span><span><Recycle size={17} /> {t("Waste-aware")}</span><span><Route size={17} /> {t("Local routes")}</span></div></div></section>
          </>}

          {active === "harvest" && <div className="dr-feature-layout"><section className="dr-panel dr-form-panel"><div className="dr-panel-heading"><span className="dr-feature-icon"><Sprout /></span><div><span className="dr-eyebrow">{t("FARM PLANNING")}</span><h2>{t("Create a crop plan")}</h2><p>{t("Record the crop cycle and estimate when produce may become available.")}</p></div></div><div className="dr-form-grid">{selectField("Crop", harvest.crop, v => setHarvest({ ...harvest, crop: v }), ["Tomato", "Onion", "Potato", "Carrot", "Spinach", "Beans", "Brinjal", "Chilli", "Other"])}{field("Crop variety", harvest.variety, v => setHarvest({ ...harvest, variety: v }), "text", "e.g. local hybrid")}{field("Sowing date", harvest.sowing, v => setHarvest({ ...harvest, sowing: v }), "date")}{field("Expected harvest date", harvest.harvestDate, v => setHarvest({ ...harvest, harvestDate: v }), "date")}{field("Land area (acres)", harvest.land, v => setHarvest({ ...harvest, land: v }), "number")}{field("Expected quantity", harvest.quantity, v => setHarvest({ ...harvest, quantity: v }), "number")}{selectField("Unit", harvest.unit, v => setHarvest({ ...harvest, unit: v }), ["kg", "quintal", "tonne", "pieces", "bundles"])}</div><div className="dr-button-row">{button("Save crop plan", () => { if (!harvest.crop || !harvest.harvestDate || Number(harvest.quantity) <= 0) { setNotice("Enter a crop, expected harvest date and a positive quantity."); return } save("harvest", `${harvest.crop} harvest plan`, harvest) }, CalendarDays)}{button("AI readiness checklist", () => runAI("harvest", JSON.stringify({ ...harvest, sevenDayWeather: weatherForecast?.daily || null })), Sparkles, true)}</div>{aiOutput && <div className="dr-ai-output"><span className="dr-eyebrow">{t("HARVEST GUIDANCE")}</span><pre>{JSON.stringify(aiOutput, null, 2)}</pre><div className="dr-button-row mt-3"><button type="button" className="dr-button" onClick={speakAIOutput} disabled={isAISpeaking}>{t("Speak AI guidance")}</button><button type="button" className="dr-button secondary" onClick={stopAISpeech} disabled={!isAISpeaking}>{t("Stop speaking")}</button></div></div>}<div className="mt-7 border-t border-[#e6eee5] pt-6"><span className="dr-eyebrow">{t("LOCAL WEATHER CONTEXT")}</span><p className="mt-1 text-sm text-[#718074]">{t("Fetch a 7-day forecast for your farm coordinates. Weather context supports planning; it does not predict yield.")}</p><div className="dr-form-grid mt-4">{field("Farm latitude", weatherCoords.lat, v => setWeatherCoords({ ...weatherCoords, lat: v }), "number")}{field("Farm longitude", weatherCoords.lon, v => setWeatherCoords({ ...weatherCoords, lon: v }), "number")}</div><button className="dr-button mt-4" onClick={loadWeather} disabled={weatherBusy}>{weatherBusy ? t("Fetching forecast...") : t("Fetch 7-day farm forecast")}</button>{weatherNotice && <p className="mt-3 text-xs text-[#718074]">{weatherNotice}</p>}{weatherForecast?.daily?.time?.map((day: string, i: number) => <div key={day} className="mt-2 flex flex-wrap justify-between gap-2 rounded-lg bg-[#f5f8f3] p-3 text-xs"><strong>{new Date(`${day}T00:00:00`).toLocaleDateString(locale, { weekday: "short", day: "numeric", month: "short" })}</strong><span>{weatherForecast.daily?.temperature_2m_min?.[i]} - {weatherForecast.daily?.temperature_2m_max?.[i]} C</span><span>{t("Rain chance")} {weatherForecast.daily?.precipitation_probability_max?.[i] ?? "N/A"}%</span><span>{weatherForecast.daily?.precipitation_sum?.[i] ?? "ÃƒÂ¢Ã¢â€šÂ¬Ã¢â‚¬Â"} mm</span></div>)}</div></section><section className="dr-panel dr-insight"><span className="dr-eyebrow">{t("HARVEST OUTLOOK")}</span><h3>{t("Plan today.")}<br /><em>{t("Prepare tomorrow.")}</em></h3><p>{t("Your crop plan helps you organize expected availability and prepare a product listing when the harvest is confirmed.")}</p><div className="dr-insight-stat"><span>{t("PLANNED QUANTITY")}</span><strong>{Number(harvest.quantity || 0).toLocaleString(locale)} <small>{harvest.unit}</small></strong></div><div className="dr-insight-stat"><span>{t("EXPECTED DATE")}</span><strong>{harvest.harvestDate ? new Date(`${harvest.harvestDate}T00:00:00`).toLocaleDateString(locale, { day: "numeric", month: "short", year: "numeric" }) : t("Not set")}</strong></div><div className="dr-caveat">{t("Planning estimate only. Actual harvest depends on crop, variety, weather and farm conditions.")}</div></section></div>}

          {active === "price" && <div className="dr-feature-layout"><section className="dr-panel dr-form-panel"><div className="dr-panel-heading"><span className="dr-feature-icon"><BadgeIndianRupee /></span><div><span className="dr-eyebrow">{t("FARMER ECONOMICS")}</span><h2>{t("Calculate a fair price")}</h2><p>{t("Transparent cost-plus pricing. You always control the final selling price.")}</p></div></div><div className="dr-form-grid">{selectField("Product", price.product, v => setPrice({ ...price, product: v }), sampleProducts)}{field("Production cost / unit (INR )", price.production, v => setPrice({ ...price, production: v }), "number")}{field("Packaging / unit (INR )", price.packaging, v => setPrice({ ...price, packaging: v }), "number")}{field("Transport / unit (INR )", price.transport, v => setPrice({ ...price, transport: v }), "number")}{field("Target margin (%)", price.margin, v => setPrice({ ...price, margin: v }), "number")}{field("Quantity to price", price.quantity, v => setPrice({ ...price, quantity: v }), "number")}</div><div className="dr-button-row">{button("Save price recommendation", () => save("price", `${price.product} price estimate`, { ...price, calculatedCost: priceMath.cost, suggestedPrice: priceMath.suggested, estimatedProfit: priceMath.profit }), BadgeIndianRupee)}{button("AI explain this price", () => runAI("price", JSON.stringify({ product: price.product, costPerUnit: priceMath.cost, suggestedPrice: priceMath.suggested, estimatedProfit: priceMath.profit, targetMarginPercent: price.margin })), Sparkles, true)}</div>{aiOutput && <div className="dr-ai-output"><span className="dr-eyebrow">{t("PRICE ADVISOR NOTES")}</span><pre>{JSON.stringify(aiOutput, null, 2)}</pre><div className="dr-button-row mt-3"><button type="button" className="dr-button" onClick={speakAIOutput} disabled={isAISpeaking}>{t("Speak AI guidance")}</button><button type="button" className="dr-button secondary" onClick={stopAISpeech} disabled={!isAISpeaking}>{t("Stop speaking")}</button></div></div>}<div className="mt-7 border-t border-[#e6eee5] pt-6"><span className="dr-eyebrow">{t("MANDI REFERENCE (AGMARKNET)")}</span><p className="mt-1 text-sm text-[#718074]">{t("Compare reported wholesale modal prices from Government of India market data. Market prices are not guaranteed farm-gate offers.")}</p><div className="dr-form-grid mt-4">{field("State", marketState, setMarketState, "text", "Karnataka")}{field("District (optional)", marketDistrict, setMarketDistrict, "text", "Bidar")}</div><button className="dr-button mt-4" onClick={loadMarketPrices} disabled={marketBusy}>{marketBusy ? t("Fetching market data...") : t("Check mandi prices")}</button>{marketSourceType && <div className="mt-3 flex items-center gap-2"><span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${marketSourceType === "LIVE" ? "bg-emerald-100 text-emerald-800" : marketSourceType === "CACHED" ? "bg-blue-100 text-blue-800" : "bg-amber-100 text-amber-800"}`}>{marketSourceType === "LIVE" ? t("LIVE AGMARKNET FEED") : marketSourceType === "CACHED" ? "CACHED MANDI FEED" : "REGIONAL APMC BENCHMARK"}</span></div>}{marketNotice && <p className="mt-2 text-xs text-[#718074]">{marketNotice}</p>}{marketRows.length > 0 && <div className="mt-4 space-y-2">{marketRows.slice(0, 8).map((row, index) => <div key={`${row.market}-${row.arrivalDate}-${index}`} className="flex flex-wrap items-center justify-between gap-2 rounded-xl bg-[#f5f8f3] p-3 text-sm"><div><strong>{row.market}, {row.district}</strong><p className="text-xs text-[#718074]">{row.commodity} · {row.variety || "Standard"}  {t("· Arrival:")} {row.arrivalDate}</p></div><div className="text-right"><strong>{money(row.modalPrice)}  {t("/ quintal")}</strong><span className="block text-xs text-[#718074]">{money(row.modalPricePerKg)}  {t("/ kg")}</span></div></div>)}</div>}</div></section><section className="dr-panel dr-price-result"><span className="dr-eyebrow">{t("YOUR PRICE BREAKDOWN")}</span><p className="dr-result-label">{t("Suggested selling price / unit")}</p><div className="dr-price-big">{money(priceMath.suggested)}</div><div className="dr-cost-row"><span>{t("Break-even cost")}</span><strong>{money(priceMath.cost)}</strong></div><div className="dr-cost-row"><span>{t("Estimated profit / unit")}</span><strong className="green-text">{money(priceMath.profit)}</strong></div><div className="dr-cost-row"><span>{t("Estimated total revenue")}</span><strong>{money(priceMath.total)}</strong></div><div className="dr-result-note"><CheckCircle2 size={16} /> {t("Cost-plus estimate based on your inputs. It is not a live market quote.")}</div></section></div>}

          {active === "traceability" && <div className="dr-feature-layout"><section className="dr-panel dr-form-panel"><div className="dr-panel-heading"><span className="dr-feature-icon"><QrCode /></span><div><span className="dr-eyebrow">{t("BATCH TRANSPARENCY")}</span><h2>{t("Register a product batch")}</h2><p>{t("Give each harvest batch a shareable identity and record its origin details.")}</p></div></div><div className="dr-form-grid">{selectField("Product", batch.product, v => setBatch({ ...batch, product: v }), sampleProducts)}{field("Batch ID", batch.batchCode, v => setBatch({ ...batch, batchCode: v }), "text")}{field("Harvest date", batch.harvestDate, v => setBatch({ ...batch, harvestDate: v }), "date")}{field("Harvest quantity (kg)", batch.quantity, v => setBatch({ ...batch, quantity: v }), "number")}{field("Farm location (general area)", batch.location, v => setBatch({ ...batch, location: v }), "text", "Village / taluk")}</div>{button("Generate batch QR", () => { if (!batch.batchCode.trim() || Number(batch.quantity) <= 0) { setNotice("Enter a batch ID and positive quantity."); return } save("traceability", `${batch.product} · ${batch.batchCode.trim().toUpperCase()}`, { ...batch, batchCode: batch.batchCode.trim().toUpperCase() }); setBatch(current => ({ ...current, batchCode: current.batchCode.trim().toUpperCase() })); setNotice("Batch details saved. QR preview is ready on the right. Sign in as the producer to add timeline events.") }, QrCode)}<div className="mt-6 border-t border-[#e6eee5] pt-5"><span className="dr-eyebrow">{t("BATCH JOURNEY EVENTS")}</span><p className="mt-1 text-xs text-[#718074]">{t("After publishing the batch, add dated producer-recorded handling events.")}</p><div className="dr-form-grid mt-3">{selectField("Event", traceEventType, setTraceEventType, ["HARVESTED", "PACKED", "QUALITY_CHECK", "DISPATCHED", "RECEIVED"])}{field("Event note", traceEventNote, setTraceEventNote, "text", "e.g. Packed at farm on harvest day")}</div><button className="dr-button mt-3" onClick={addTraceEvent}>{t("Add batch journey event")}</button></div></section><section className="dr-panel dr-qr-panel"><span className="dr-eyebrow">{t("PUBLIC BATCH PREVIEW")}</span><div className="dr-qr-frame"><Image alt="QR code for this product batch" width={220} height={220} unoptimized src={`https://api.qrserver.com/v1/create-qr-code/?size=220x220&data=${encodeURIComponent(typeof window !== "undefined" ? `${window.location.origin}/trace/${batch.batchCode}` : `DirectRoots batch ${batch.batchCode}`)}`} /></div><h3>{batch.product} <span>#{batch.batchCode}</span></h3><p>{t("Harvest recorded:")} {batch.harvestDate || "Not set"}</p><p>{t("Quantity:")} {batch.quantity} {t("kg ·")} {batch.location || "Farm location not added"}</p><div className="dr-caveat">{t("QR preview links to a batch identifier. A public traceability page and independently verified claims require the batch record to be published and reviewed.")}</div><button className="dr-text-link" onClick={() => navigator.clipboard?.writeText(`${window.location.origin}/trace/${batch.batchCode}`)}><Copy size={14} /> {t("Copy batch link")}</button></section></div>}

          {active === "surplus" && <div className="dr-feature-layout"><section className="dr-panel dr-form-panel"><div className="dr-panel-heading"><span className="dr-feature-icon"><Recycle /></span><div><span className="dr-eyebrow">{t("SAVE THE HARVEST")}</span><h2>{t("Create a surplus offer")}</h2><p>{t("Offer extra produce at a price that helps it find a buyer sooner.")}</p></div></div><div className="dr-form-grid">{selectField("Product", surplus.product, v => setSurplus({ ...surplus, product: v }), sampleProducts)}{field("Surplus quantity", surplus.quantity, v => setSurplus({ ...surplus, quantity: v }), "number")}{selectField("Unit", surplus.unit, v => setSurplus({ ...surplus, unit: v }), ["kg", "quintal", "pieces", "bundles"])}{field("Usual price / unit (INR )", surplus.normalPrice, v => setSurplus({ ...surplus, normalPrice: v }), "number")}{field("Offer price / unit (INR )", surplus.offerPrice, v => setSurplus({ ...surplus, offerPrice: v }), "number")}{field("Offer valid until", surplus.expires, v => setSurplus({ ...surplus, expires: v }), "date")}</div><div className="dr-discount">{Number(surplus.normalPrice) > 0 ? Math.max(0, Math.round((1 - Number(surplus.offerPrice) / Number(surplus.normalPrice)) * 100)) : 0}{t("% customer saving at offer price")}</div><div className="dr-button-row">{button("Publish surplus offer", () => { if (Number(surplus.quantity) <= 0 || Number(surplus.offerPrice) <= 0 || Number(surplus.offerPrice) > Number(surplus.normalPrice)) { setNotice("Check quantity and prices. Offer price must be positive and no higher than the usual price."); return } save("surplus", `${surplus.product} surplus offer`, surplus) }, Recycle)}<Link href="/surplus-rescue" className="dr-button secondary">{t("Browse public offers")} <ArrowRight size={15}/></Link></div></section><section className="dr-panel dr-surplus-card"><span className="dr-eyebrow">{t("SURPLUS RESCUE")}</span><div className="dr-surplus-visual"><span>{t("FRESH FINDS")}</span><Recycle size={48} /></div><h3>{surplus.product}</h3><div className="dr-surplus-prices"><strong>{money(Number(surplus.offerPrice))}<small> / {surplus.unit}</small></strong><del>{money(Number(surplus.normalPrice))}</del></div><p>{surplus.quantity} {surplus.unit} {t("available ·")} {surplus.expires ? `Offer ends ${surplus.expires}` : t("Set an offer end date")}</p><div className="dr-caveat">{t("Only list produce that is safe, suitable for sale and available in the stated quantity. Follow local food handling requirements.")}</div></section></div>}

          {active === "voice" && <div className="dr-feature-layout"><section className="dr-panel dr-form-panel"><div className="dr-panel-heading"><span className="dr-feature-icon"><Mic /></span><div><span className="dr-eyebrow">{t("HANDS-FREE FARM TOOLS")}</span><h2>{t("Talk to your farm assistant")}</h2><p>{t("Speak a request in English or Kannada. The assistant prepares a draft; it never publishes without confirmation.")}</p></div></div><div className="dr-voice-box">
  <div className="flex items-center gap-3">
    <button
      type="button"
      className="dr-mic-button"
      onClick={startVoice}
      disabled={isListening}
      aria-label={t("Tap to speak")}
    >
      <Mic size={26} />
    </button>
    <button
      type="button"
      className="dr-button secondary"
      onClick={stopVoice}
      disabled={!isListening}
    >
      {t("Stop")} </button>
  </div>
  <span>{isListening ? t("Listening...") : t("Tap to speak")}</span><select aria-label={t("Voice language")} value={voiceLanguage} onChange={e => setVoiceLanguage(e.target.value)}><option value="en-IN">{t("English (India)")}</option><option value="kn-IN">{t("Kannada")}</option></select><small>{t("Browser speech recognition · Language support varies by browser")}</small></div><label className="dr-field"><span>{t("Or type your request")}</span><textarea rows={3} value={voiceText} onChange={e => setVoiceText(e.target.value)} placeholder={t("Example: I have 40 kg of tomatoes at 25 per kg. Prepare a listing.")} /></label><div className="dr-button-row">{button(busy ? "Processing..." : "Understand request", async () => { if (!voiceText.trim()) { setNotice("Speak or type a request first."); return } await runAI("voice", voiceText); }, Sparkles)}{button("Clear", () => { setVoiceText(""); setAiOutput(null) }, undefined, true)}</div>{aiOutput && <div className="dr-ai-output"><span className="dr-eyebrow">{t("ASSISTANT DRAFT")}</span>{aiOutput?.intent === "create_listing" && listingDraft ? (
        <div className="mt-4 space-y-3">
          <p className="text-sm">{t("Review and edit these details before publishing.")}</p>

          <label className="dr-field">
            <span>{t("Product name")}</span>
            <input value={listingDraft.name} onChange={e => setListingDraft((d: ListingDraft | null) => d ? ({ ...d, name: e.target.value }) : d)} />
          </label>

          <label className="dr-field">
            <span>{t("Category")}</span>
            <select value={listingDraft.category} onChange={e => setListingDraft((d: ListingDraft | null) => d ? ({ ...d, category: e.target.value }) : d)}>
              <option value="">{t("Select category")}</option>
              {["Vegetables", "Fruits", "Grains & Pulses", "Dairy", "Handlooms", "Handicrafts", "Village Products", "Spices & Herbs", "Organic"].map(category => <option key={category} value={category}>{category}</option>)}
            </select>
          </label>

          <div className="dr-form-grid">
            <label className="dr-field">
              <span>{t("Quantity")}</span>
              <input type="number" min="1" step="1" value={listingDraft.stock} onChange={e => setListingDraft((d: ListingDraft | null) => d ? ({ ...d, stock: e.target.value }) : d)} />
            </label>

            <label className="dr-field">
              <span>{t("Unit")}</span>
              <select value={listingDraft.unit} onChange={e => setListingDraft((d: ListingDraft | null) => d ? ({ ...d, unit: e.target.value }) : d)}>
                {["kg", "piece", "dozen", "bundle", "litre", "gram"].map(unit => <option key={unit} value={unit}>{unit}</option>)}
              </select>
            </label>

            <label className="dr-field">
              <span>{t("Price per unit (INR)")}</span>
              <input type="number" min="0" step="0.01" value={listingDraft.price} onChange={e => setListingDraft((d: ListingDraft | null) => d ? ({ ...d, price: e.target.value }) : d)} />
            </label>
          </div>

          <label className="dr-field">
            <span>{t("Description (optional)")}</span>
            <textarea rows={2} value={listingDraft.description} onChange={e => setListingDraft((d: ListingDraft | null) => d ? ({ ...d, description: e.target.value }) : d)} placeholder={t("Add details about your produce.")} />
          </label>

          <button
            className="dr-button mt-3"
            disabled={publishBusy || listingPublished}
            onClick={publishVoiceListing}
          >
            {listingPublished ? t("Published successfully") : publishBusy ? "Publishing..." : "Confirm & Publish"}
          </button>

          <p className="text-xs text-[#718074]">
            {t("Nothing is published until you explicitly confirm. Your account and confirmed farm location are checked by the server.")} </p>
        </div>
      ) : <pre>{JSON.stringify(aiOutput, null, 2)}</pre>}<p>{t("Review every field before creating or changing a listing.")}</p><button className="dr-button mt-3" onClick={() => { const text = String(aiOutput?.response || aiOutput?.summary || aiOutput?.intent || "Please review the assistant draft."); if (!("speechSynthesis" in window)) { setNotice("Spoken output is not supported in this browser. Read the text response instead."); return } window.speechSynthesis.cancel(); const utterance = new SpeechSynthesisUtterance(text); utterance.lang = voiceLanguage; window.speechSynthesis.speak(utterance) }}>{t("Speak response")}</button></div>}</section><section className="dr-panel dr-insight"><span className="dr-eyebrow">{t("TRY A VOICE COMMAND")}</span><h3>{t("Your farm,")}<br /><em>{t("your words.")}</em></h3>{["Show my orders for today", "Prepare a listing for 40 kg tomatoes at â‚¹25", "How much did I sell this week?", "à²¨à²¨à³à²¨à²‰à²¤à³à²ªà²¨à³à²¨à²—à²³ à²ªà²Ÿà³à²Ÿà²¿à²¯à²¨à³à²¨à³ à²¤à³‹à²°à²¿à²¸à²¿"].map(t => <button key={t} className="dr-prompt" onClick={() => setVoiceText(t)}>{t}<ChevronRight size={15} /></button>)}<div className="dr-caveat">{t("Voice recognition availability depends on browser and device. Kannada speech-to-text support varies; typing is always available.")}</div></section></div>}

          {active === "groups" && <div className="dr-feature-layout"><section className="dr-panel dr-form-panel"><div className="dr-panel-heading"><span className="dr-feature-icon"><Users /></span><div><span className="dr-eyebrow">{t("NEIGHBOURHOOD DELIVERY")}</span><h2>{t("Plan a shared delivery")}</h2><p>{t("Compare a simple separate-trip baseline with a proposed combined route.")}</p></div></div><div className="dr-form-grid">{field("Customers in group", group.customers, v => setGroup({ ...group, customers: v }), "number")}{field("Orders ready to group", group.orders, v => setGroup({ ...group, orders: v }), "number")}{field("Separate trip distance each (km)", group.separateKm, v => setGroup({ ...group, separateKm: v }), "number")}{field("Proposed shared route (km)", group.groupedKm, v => setGroup({ ...group, groupedKm: v }), "number")}{field("Current delivery fee / order (INR )", group.fee, v => setGroup({ ...group, fee: v }), "number")}</div>{button("Save group delivery plan", () => save("group-order", `${group.customers} customer shared route`, { ...group, separateDistance: groupedMath.separate, groupedDistance: groupedMath.grouped, distanceDifference: groupedMath.separate - groupedMath.grouped }), Route)}<Link href="/community-orders" className="mt-3 inline-flex items-center gap-2 rounded-xl border border-[#cbd8ca] px-4 py-3 text-sm font-bold text-[#245b3c]">{t("Open live community orders")} <ArrowRight size={15}/></Link></section><section className="dr-panel dr-route-result"><span className="dr-eyebrow">{t("ROUTE COMPARISON")}</span><div className="dr-route-line"><span className="route-pin"><MapPin /></span><div><strong>{t("Separate deliveries")}</strong><small>{group.customers} {t("individual trips")}</small></div><b>{groupedMath.separate.toFixed(1)} {t("km")}</b></div><div className="dr-route-line"><span className="route-pin green"><Truck /></span><div><strong>{t("Shared route estimate")}</strong><small>{t("One coordinated route")}</small></div><b>{groupedMath.grouped.toFixed(1)} {t("km")}</b></div><div className="dr-route-savings"><span>{t("Estimated distance difference")}</span><strong>{(groupedMath.separate - groupedMath.grouped).toFixed(1)} {t("km")}</strong><small>{groupedMath.separate > 0 ? `${Math.round((1 - groupedMath.grouped / groupedMath.separate) * 100)}% less distance than separate-trip baseline` : t("Enter trip details to compare")}</small></div><div className="dr-caveat">{t("Illustrative comparison only. A real group route must account for farm pickup points, customer coordinates, time windows, vehicle capacity and actual road routing.")}</div></section></div>}

          {active === "shopping" && <div className="dr-feature-layout"><section className="dr-panel dr-form-panel"><div className="dr-panel-heading"><span className="dr-feature-icon"><ShoppingBasket /></span><div><span className="dr-eyebrow">{t("PERSONAL SHOPPING")}</span><h2>{t("Build a smarter basket")}</h2><p>{t("Describe your needs and get a practical shopping suggestion.")}</p></div></div><div className="dr-form-grid">{field("Your budget (INR )", shopping.budget, v => setShopping({ ...shopping, budget: v }), "number")}{field("Number of people", shopping.people, v => setShopping({ ...shopping, people: v }), "number")}{selectField("Shopping preference", shopping.preference, v => setShopping({ ...shopping, preference: v }), ["Everyday vegetables", "High-protein vegetarian", "Seasonal local produce", "Low-cost family basket", "Organic preference"])}</div>{field("Additional preferences", aiText, setAiText, "text", "e.g. no onions, prefer leafy vegetables")}{button(busy ? "Building basket..." : "Generate shopping ideas", () => runAI("shopping", `Budget INR ${shopping.budget}; people ${shopping.people}; preference ${shopping.preference}; extra: ${aiText || "none"}. Suggest products and indicative quantities only.`), Sparkles)}{aiOutput && <div className="dr-ai-output"><span className="dr-eyebrow">{t("SHOPPING IDEAS · LIVE CATALOGUE MATCHES")}</span><pre>{JSON.stringify(aiOutput, null, 2)}</pre><p>{t("Recommendations are based on the catalogue snapshot. Stock and prices are checked again when you add products and at checkout.")}</p><button className="dr-button mt-3" disabled={busy} onClick={async () => { if (!session?.user) { setNotice("Please sign in before adding products to your cart."); window.location.href = "/login"; return } setBusy(true); let added = 0; for (const suggestion of (Array.isArray(aiOutput?.suggestions) ? aiOutput.suggestions : [])) { const productId = Number(suggestion.productId); if (!Number.isInteger(productId) || productId <= 0) continue; try { const response = await fetch(`/api/products?search=${encodeURIComponent(suggestion.productName || "")}&limit=10&sort=price_asc`); const items = await response.json(); const itemList = Array.isArray(items) ? items : Array.isArray(items?.products) ? items.products : []; const product = itemList.find((p: MarketplaceProduct) => String(p.id) === String(productId) && p.stock > 0) || null; if (product) { await addToCart({ id: String(product.id), name: product.name, price: product.price, unit: product.unit || "kg", imageUrl: product.imageUrl, farmer: product.farmer, category: product.category, description: product.description, stock: product.stock }); added++ } } catch {} } setBusy(false); setNotice(added ? `${added} live catalogue product(s) added to your cart. Review quantities and final prices before checkout.` : "No suggested products are currently available in the catalogue.") }}>{busy ? t("Adding products...") : t("Add suggested products to cart")}</button></div>}</section><section className="dr-panel dr-insight"><span className="dr-eyebrow">{t("SHOP WITH PURPOSE")}</span><h3>{t("A basket that")}<br /><em>{t("fits your life.")}</em></h3><div className="dr-insight-stat"><span>{t("YOUR BUDGET")}</span><strong>{money(Number(shopping.budget))}</strong></div><div className="dr-insight-stat"><span>{t("HOUSEHOLD SIZE")}</span><strong>{shopping.people} {t("people")}</strong></div><Link href="/marketplace" className="dr-button">{t("Browse live marketplace")} <ArrowRight size={16} /></Link><div className="dr-caveat">{t("AI recommendations are not connected to live inventory unless the marketplace product data is checked separately.")}</div></section></div>}

          {active === "recipe" && <div className="dr-feature-layout"><section className="dr-panel dr-form-panel"><div className="dr-panel-heading"><span className="dr-feature-icon"><WandSparkles /></span><div><span className="dr-eyebrow">{t("FROM DISH TO SHOPPING LIST")}</span><h2>{t("What are you cooking?")}</h2><p>{t("Turn a dish and serving count into an ingredient checklist.")}</p></div></div><div className="dr-form-grid">{field("Dish name", recipe.dish, v => setRecipe({ ...recipe, dish: v }), "text", "e.g. vegetable pulao")}{field("Number of servings", recipe.people, v => setRecipe({ ...recipe, people: v }), "number")}{field("Dietary notes", recipe.notes, v => setRecipe({ ...recipe, notes: v }), "text", "e.g. no garlic, mild spice")}</div>{button(busy ? "Preparing ingredients..." : "Generate ingredient list", () => runAI("recipe", `Dish: ${recipe.dish}; servings: ${recipe.people}; dietary notes: ${recipe.notes || "none"}. Return ingredient names and quantities.`), WandSparkles)}{aiOutput && <div className="dr-ai-output"><span className="dr-eyebrow">{t("YOUR RECIPE LIST")}</span><pre>{JSON.stringify(aiOutput, null, 2)}</pre><p>{t("Review ingredients and quantities. Recipe output is a suggestion, not a nutrition or allergy assessment.")}</p><button className="dr-button" onClick={async () => { const ingredients = Array.isArray(aiOutput?.ingredients) ? aiOutput.ingredients : []; if (!ingredients.length) { setNotice("No structured ingredient list found. Generate the recipe again."); return } if (!session?.user) { setNotice("Please sign in before adding matched ingredients to your cart."); window.location.href = "/login"; return } setBusy(true); let added = 0; for (const ingredient of ingredients) { const name = String(ingredient.name || "").trim(); if (!name) continue; try { const response = await fetch(`/api/products?search=${encodeURIComponent(name)}&limit=5&sort=price_asc`); if (!response.ok) continue; const productsData = await response.json(); const productList = Array.isArray(productsData) ? productsData : Array.isArray(productsData?.products) ? productsData.products : []; const product = productList.find((p: MarketplaceProduct) => p.stock > 0 && (p.name.toLowerCase().includes(name.toLowerCase()) || name.toLowerCase().includes(p.name.toLowerCase()))) || null; if (product) { await addToCart({ id: String(product.id), name: product.name, price: product.price, unit: product.unit || "kg", imageUrl: product.imageUrl, farmer: product.farmer, category: product.category, description: product.description, stock: product.stock }); added++ } } catch {} } setBusy(false); setNotice(added ? `${added} matching ingredient product(s) sent to your cart. Review quantities in the cart before checkout.` : "No matching live products found. Browse the marketplace to select ingredients."); }}><ShoppingBasket size={16}/> {busy ? t("Matching products...") : t("Add matching ingredients to cart")}</button><Link href="/marketplace" className="dr-text-link">{t("Find ingredients in marketplace")} <ArrowRight size={14} /></Link></div>}</section><section className="dr-panel dr-insight"><span className="dr-eyebrow">{t("QUICK IDEAS")}</span><h3>{t("What sounds")}<br /><em>{t("good today?")}</em></h3>{["Vegetable pulao", "Sambar and rice", "Fresh salad", "Aloo paratha", "Mixed vegetable curry"].map(d => <button className="dr-prompt" key={d} onClick={() => setRecipe({ ...recipe, dish: d })}>{d}<ChevronRight size={15} /></button>)}<div className="dr-caveat">{t("Ingredient suggestions vary by recipe style and region. Confirm quantities and dietary requirements before purchase.")}</div></section></div>}

          <footer className="dr-footer"><span>{t("DIRECTROOTS 2.0 · AGRI INTELLIGENCE")}</span><span>{t("Built for local growers and communities")} <Leaf size={13} /></span></footer>
        </main>
      </div>
    </div>
  )
}










