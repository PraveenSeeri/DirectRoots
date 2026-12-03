"use client"

import { useRef, useState } from "react"
import Link from "next/link"
import {
  Sparkles,
  Mic,
  MicOff,
  ShoppingCart,
  Volume2,
  Loader2,
  AlertCircle,
  CheckCircle2,
  MapPin,
  Leaf,
} from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useCart } from "@/lib/cart-context"
import { useLanguage } from "@/lib/LanguageContext"
import { toast } from "sonner"

interface AiRecommendation {
  productId: number
  name: string
  category: string
  price: number
  unit: string
  stock: number
  imageUrl: string | null
  isOrganic?: boolean
  distanceKm: number | null
  farmerName: string
  farmerLocation: string
  suggestedQuantity?: number
  reason?: string
}

interface AiAssistantResponse {
  mode: "assistant" | "voice"
  engine: string
  disclaimer?: string
  summary?: string
  spokenReply?: string
  estimatedTotal?: number
  locationAware?: boolean
  recommendations?: AiRecommendation[]
  matches?: AiRecommendation[]
}

const SAMPLE_PROMPTS = [
  { label: "Vegetables for family of four", mode: "assistant" as const, lang: "en" as const },
  { label: "I have ₹500. Suggest products.", mode: "assistant" as const, lang: "en" as const },
  { label: "Find organic products near me.", mode: "assistant" as const, lang: "en" as const },
  { label: "Show me fresh tomatoes.", mode: "voice" as const, lang: "en" as const },
  { label: "Find vegetables under 100 rupees.", mode: "voice" as const, lang: "en" as const },
  { label: "ನನಗೆ ಟೊಮೇಟೊ ತೋರಿಸಿ", mode: "voice" as const, lang: "kn" as const },
  { label: "ತರಕಾರಿಗಳನ್ನು ಹುಡುಕಿ", mode: "voice" as const, lang: "kn" as const },
]

interface BrowserSpeechRecognition {
  lang: string
  interimResults: boolean
  continuous: boolean
  onresult: ((e: { results: { [i: number]: { [j: number]: { transcript: string } } } }) => void) | null
  onerror: (() => void) | null
  onend: (() => void) | null
  start: () => void
  stop: () => void
}

export default function CustomerAiAssistantPage() {
  const { addToCart } = useCart()
  const { language: globalLanguage, t } = useLanguage()
  const [prompt, setPrompt] = useState("")
  const [mode, setMode] = useState<"assistant" | "voice">("assistant")
  const [language, setLanguage] = useState<"en" | "kn">(globalLanguage)
  const [budget, setBudget] = useState("")
  const [organicOnly, setOrganicOnly] = useState(false)
  const [loading, setLoading] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)
  const [result, setResult] = useState<AiAssistantResponse | null>(null)
  const [selectedIds, setSelectedIds] = useState<Record<number, boolean>>({})
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [adding, setAdding] = useState(false)
  const [listening, setListening] = useState(false)
  const recognitionRef = useRef<BrowserSpeechRecognition | null>(null)

  const itemsList: AiRecommendation[] = result?.recommendations || result?.matches || []

  const runQuery = async (overridePrompt?: string, overrideMode?: "assistant" | "voice", overrideLang?: "en" | "kn") => {
    const queryText = (overridePrompt ?? prompt).trim()
    const activeMode = overrideMode ?? mode
    const activeLang = overrideLang ?? language
    if (!queryText) {
      toast.error(t("Please enter a shopping question or voice command."))
      return
    }

    setLoading(true)
    setErrorMsg(null)
    try {
      const parsedBudget = budget.trim() ? Number(budget) : undefined
      const res = await fetch("/api/customer/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: activeMode,
          prompt: queryText,
          language: activeLang,
          organicOnly,
          ...(parsedBudget && Number.isFinite(parsedBudget) ? { budget: parsedBudget } : {}),
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "AI assistant request failed.")
      setResult(payload)
      const returnedItems: AiRecommendation[] = payload.recommendations || payload.matches || []
      const initialSelection: Record<number, boolean> = {}
      for (const item of returnedItems) initialSelection[item.productId] = true
      setSelectedIds(initialSelection)
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : "Failed to run assistant.")
    } finally {
      setLoading(false)
    }
  }

  const toggleVoiceCapture = () => {
    if (listening) {
      recognitionRef.current?.stop()
      setListening(false)
      return
    }
    const win = window as unknown as {
      SpeechRecognition?: new () => BrowserSpeechRecognition
      webkitSpeechRecognition?: new () => BrowserSpeechRecognition
    }
    const Ctor = win.SpeechRecognition || win.webkitSpeechRecognition
    if (!Ctor) {
      toast.info(t("Browser speech recognition is unavailable here. Type your request below."))
      return
    }
    const rec = new Ctor()
    rec.lang = language === "kn" ? "kn-IN" : "en-IN"
    rec.interimResults = false
    rec.continuous = false
    rec.onresult = (e) => {
      const text = e.results?.[0]?.[0]?.transcript || ""
      if (text) {
        setPrompt(text)
        setMode("voice")
        runQuery(text, "voice", language)
      }
    }
    rec.onerror = () => {
      setListening(false)
      toast.info(t("Could not capture speech cleanly. Please type your command instead."))
    }
    rec.onend = () => setListening(false)
    recognitionRef.current = rec
    setListening(true)
    rec.start()
  }

  const speakResponse = (text: string) => {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      toast.info(t("Speech synthesis is unavailable in this browser."))
      return
    }
    window.speechSynthesis.cancel()
    const utter = new SpeechSynthesisUtterance(text)
    utter.lang = language === "kn" ? "kn-IN" : "en-IN"
    window.speechSynthesis.speak(utter)
  }

  const checkedItems = itemsList.filter((i) => selectedIds[i.productId])

  const confirmAddSelectedToCart = async () => {
    if (checkedItems.length === 0) return
    setAdding(true)
    try {
      for (const item of checkedItems) {
        await addToCart(
          {
            id: String(item.productId),
            name: item.name,
            price: item.price,
            unit: item.unit,
            imageUrl: item.imageUrl || undefined,
            farmer: item.farmerName,
            category: item.category,
            description: item.reason || "",
            stock: item.stock,
          },
          item.suggestedQuantity || 1
        )
      }
      toast.success(`Added ${checkedItems.length} item(s) to your cart.`)
      setConfirmOpen(false)
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816] flex items-center gap-2">
          <Sparkles className="h-6 w-6 text-[#6B8E23]" /> {t("AI Shopping & Voice Assistant")} </h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Powered by Google Gemini + live DirectRoots inventory verification. Supports English & Kannada voice or text commands.")} </p>
      </div>

      {/* Mode & Input Card */}
      <Card className="border-[#E5D7C4] bg-white">
        <CardHeader className="pb-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <CardTitle className="text-base">{t("Ask or Speak Your Shopping Request")}</CardTitle>
            <div className="flex items-center gap-2 text-xs">
              <button
                type="button"
                onClick={() => setMode("assistant")}
                className={`rounded-lg px-3 py-1 font-semibold border ${
                  mode === "assistant"
                    ? "bg-[#354024] text-white border-[#354024]"
                    : "border-[#E5D7C4] text-[#354024]"
                }`}
              >
                {t("AI Advisor")} </button>
              <button
                type="button"
                onClick={() => setMode("voice")}
                className={`rounded-lg px-3 py-1 font-semibold border ${
                  mode === "voice"
                    ? "bg-[#354024] text-white border-[#354024]"
                    : "border-[#E5D7C4] text-[#354024]"
                }`}
              >
                {t("Voice Intent Search")} </button>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              runQuery()
            }}
            className="space-y-3"
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <label htmlFor="ai-shopping-prompt" className="sr-only">
                {t("Shopping prompt or voice command")} </label>
              <Input
                id="ai-shopping-prompt"
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                placeholder={
                  language === "kn"
                    ? "ಉದಾ: ನನಗೆ ಟೊಮೇಟೊ ತೋರಿಸಿ ಅಥವಾ 500 ರೂಪಾಯಿ ಬಜೆಟ್ ತರಕಾರಿಗಳು"
                    : t("e.g., Suggest vegetables for a family of four under ₹500")
                }
                className="flex-1 border-[#E5D7C4]"
              />
              <Button
                type="button"
                variant="outline"
                onClick={toggleVoiceCapture}
                className={`gap-1.5 ${
                  listening ? "border-rose-500 bg-rose-50 text-rose-700" : "border-[#E5D7C4] text-[#354024]"
                }`}
              >
                {listening ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
                {listening ? t("Stop Mic") : t("Speak")}
              </Button>
              <Button type="submit" disabled={loading} className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
                {t("Get Suggestions")} </Button>
            </div>

            <div className="flex flex-wrap items-center gap-4 text-xs text-[#354024]">
              <div className="flex items-center gap-2">
                <Label htmlFor="ai-budget" className="text-xs">{t("Max Budget (₹)")}</Label>
                <Input
                  id="ai-budget"
                  type="number"
                  min={50}
                  value={budget}
                  onChange={(e) => setBudget(e.target.value)}
                  placeholder={t("Optional")}
                  className="h-8 w-28 text-xs border-[#E5D7C4]"
                />
              </div>

              <div className="flex items-center gap-2">
                <Label htmlFor="ai-lang" className="text-xs">{t("Language")}</Label>
                <select
                  id="ai-lang"
                  value={language}
                  onChange={(e) => setLanguage(e.target.value === "kn" ? "kn" : "en")}
                  className="h-8 rounded-md border border-[#E5D7C4] bg-white px-2 text-xs"
                >
                  <option value="en">{t("English (EN)")}</option>
                  <option value="kn">{t("ಕನ್ನಡ (Kannada)")}</option>
                </select>
              </div>

              <label className="flex items-center gap-1.5 font-medium">
                <input
                  type="checkbox"
                  checked={organicOnly}
                  onChange={(e) => setOrganicOnly(e.target.checked)}
                />
                {t("Organic only")} </label>
            </div>
          </form>

          {/* Sample Prompts */}
          <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F0EAE0]">
            {SAMPLE_PROMPTS.map((sample) => (
              <button
                key={sample.label}
                type="button"
                onClick={() => {
                  setPrompt(sample.label)
                  setMode(sample.mode)
                  setLanguage(sample.lang)
                  runQuery(sample.label, sample.mode, sample.lang)
                }}
                className="rounded-full border border-[#E5D7C4] bg-[#F8F5F0] px-3 py-1 text-xs font-medium text-[#354024] hover:border-[#6B8E23]"
              >
                {sample.label}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {errorMsg && (
        <div role="alert" className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-700 flex items-center gap-2">
          <AlertCircle className="h-4 w-4 shrink-0" />
          {errorMsg}
        </div>
      )}

      {/* Results */}
      {result && (
        <Card className="border-[#E5D7C4] bg-white">
          <CardHeader className="pb-3 flex flex-row flex-wrap items-center justify-between gap-2 border-b border-[#F0EAE0]">
            <div className="space-y-1">
              <div className="flex items-center gap-2">
                <CardTitle className="text-base text-[#1D2816]">{t("Verified Marketplace Matches")}</CardTitle>
                <span className="rounded-full bg-[#eaf3e9] px-2.5 py-0.5 text-[11px] font-semibold text-[#354024]">
                  {result.engine === "gemini" ? t("Gemini AI + Live DB") : t("Live Catalogue Guide")}
                </span>
              </div>
              <p className="text-sm text-[#354024]">{result.summary || result.spokenReply}</p>
              {result.disclaimer && <p className="text-xs text-[#5e6b54]">{result.disclaimer}</p>}
            </div>

            {(result.summary || result.spokenReply) && (
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => speakResponse(result.summary || result.spokenReply || "")}
                className="gap-1.5 border-[#E5D7C4]"
              >
                <Volume2 className="h-4 w-4 text-[#6B8E23]" /> {t("Speak Reply")} </Button>
            )}
          </CardHeader>

          <CardContent className="p-5 space-y-4">
            {itemsList.length === 0 ? (
              <p className="text-sm text-[#5e6b54] text-center py-6">
                {t("No matching in-stock items were found for this query. Try broadening your request or browsing the")}{" "}
                <Link href="/marketplace" className="text-[#6B8E23] underline font-semibold">
                  {t("marketplace")} </Link>
                .
              </p>
            ) : (
              <>
                <div className="grid gap-3 md:grid-cols-2">
                  {itemsList.map((item) => (
                    <label
                      key={item.productId}
                      className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#E5D7C4] p-3.5 hover:border-[#6B8E23]"
                    >
                      <input
                        type="checkbox"
                        className="mt-1"
                        checked={Boolean(selectedIds[item.productId])}
                        onChange={(e) =>
                          setSelectedIds((prev) => ({ ...prev, [item.productId]: e.target.checked }))
                        }
                      />
                      <div className="flex-1 min-w-0 space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <Link
                            href={`/marketplace/${item.productId}`}
                            className="font-bold text-sm text-[#1D2816] hover:text-[#6B8E23]"
                          >
                            {item.name}
                          </Link>
                          <span className="font-bold text-sm text-[#354024]">
                            ₹{item.price}/{item.unit}
                          </span>
                        </div>
                        <p className="text-xs text-[#5e6b54] flex flex-wrap items-center gap-2">
                          <span>{item.farmerName}</span>
                          <span className="inline-flex items-center gap-0.5">
                            <MapPin className="h-3 w-3 text-[#6B8E23]" />
                            {item.farmerLocation}
                            {item.distanceKm !== null ? ` (${item.distanceKm} km)` : ""}
                          </span>
                          {item.isOrganic && (
                            <span className="inline-flex items-center gap-0.5 text-[#6B8E23] font-semibold">
                              <Leaf className="h-3 w-3" />  {t("Organic")} </span>
                          )}
                        </p>
                        {item.reason && <p className="text-xs text-[#354024]">{item.reason}</p>}
                        <p className="text-[11px] text-[#8a947d]">
                           {t("Available stock:")} {item.stock} {item.unit}
                          {item.suggestedQuantity ? ` · Suggested qty: ${item.suggestedQuantity}` : ""}
                        </p>
                      </div>
                    </label>
                  ))}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EAE0] pt-4">
                  <div className="text-sm font-semibold text-[#354024]">
                    {t("Selected (")}{checkedItems.length} {t("items) estimated subtotal: ₹")} {checkedItems
                      .reduce((s, i) => s + i.price * (i.suggestedQuantity || 1), 0)
                      .toFixed(2)}
                  </div>
                  <Button
                    type="button"
                    disabled={checkedItems.length === 0}
                    onClick={() => setConfirmOpen(true)}
                    className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white"
                  >
                    <ShoppingCart className="h-4 w-4" /> {t("Review & Add to Cart")} </Button>
                </div>
              </>
            )}
          </CardContent>
        </Card>
      )}

      {/* Confirmation Dialog before Cart Action */}
      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-[#6B8E23]" /> {t("Confirm Add to Shopping Cart")} </DialogTitle>
            <DialogDescription>
              {t("DirectRoots never adds items or places orders automatically. Confirm adding these")} {checkedItems.length} {t("item(s) at current database prices:")} </DialogDescription>
          </DialogHeader>
          <div className="space-y-1.5 text-sm max-h-60 overflow-y-auto">
            {checkedItems.map((i) => (
              <div key={i.productId} className="flex justify-between rounded-lg bg-[#F8F5F0] px-3 py-2">
                <span>
                  {i.name} × {i.suggestedQuantity || 1} ({i.unit})
                </span>
                <span className="font-bold">₹{(i.price * (i.suggestedQuantity || 1)).toFixed(2)}</span>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={adding}>
              {t("Cancel")} </Button>
            <Button onClick={confirmAddSelectedToCart} disabled={adding} className="gap-2 bg-[#6B8E23] text-white">
              {adding && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("Confirm & Add to Cart")} </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
