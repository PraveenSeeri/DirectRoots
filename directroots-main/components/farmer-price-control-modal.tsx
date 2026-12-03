"use client"

import { useState, useMemo } from "react"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { IndianRupee, AlertCircle, CheckCircle2, ShieldCheck, Sparkles, Loader2 } from "lucide-react"
import { toast } from "sonner"
import { getPriceGuidance } from "@/lib/price-intelligence"
import { useLanguage } from "@/lib/LanguageContext"

interface FarmerPriceControlModalProps {
  isOpen: boolean
  onClose: () => void
  product: {
    id: number
    name: string
    price: number
    unit: string
    category: string
  } | null
  onSuccess?: (updatedProduct: { id: number; price: number }) => void
}

export function FarmerPriceControlModal({
  isOpen,
  onClose,
  product,
  onSuccess,
}: FarmerPriceControlModalProps) {
  const { t } = useLanguage()
  const [newPrice, setNewPrice] = useState<string>(
    product && product.price > 0 ? String(product.price) : ""
  )
  const [prevProductKey, setPrevProductKey] = useState<string | null>(
    product ? `${product.id}:${product.price}:${isOpen}` : null
  )
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [showConfirm, setShowConfirm] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  const currentProductKey = product ? `${product.id}:${product.price}:${isOpen}` : null
  if (product && currentProductKey !== prevProductKey) {
    setPrevProductKey(currentProductKey)
    setNewPrice(product.price > 0 ? String(product.price) : "")
    setErrorMsg(null)
    setShowConfirm(false)
  }

  const guidance = useMemo(
    () => (product ? getPriceGuidance(product.name, product.category, product.unit) : null),
    [product]
  )

  const isInitialFix = !product || product.price === 0
  const currentPrice = product?.price || 0
  const unit = product?.unit || "kg"

  if (!product) return null

  const parsedPrice = parseFloat(newPrice)
  const isValidPrice = !isNaN(parsedPrice) && parsedPrice > 0 && parsedPrice <= 100000

  const handleApplyRecommended = () => {
    if (guidance) {
      setNewPrice(String(guidance.recommendedPrice))
      setErrorMsg(null)
    }
  }

  const handleProceedToConfirm = (e: React.FormEvent) => {
    e.preventDefault()
    if (!isValidPrice) {
      setErrorMsg("Please enter a valid positive price (₹1 - ₹1,00,000).")
      return
    }
    setErrorMsg(null)
    setShowConfirm(true)
  }

  const handleFinalSubmit = async () => {
    if (!isValidPrice) return
    setIsSubmitting(true)
    setErrorMsg(null)

    try {
      const res = await fetch(`/api/farmer/products/${product.id}/rate`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ price: parsedPrice }),
      })

      const data = await res.json()

      if (!res.ok) {
        throw new Error(data.error || "Failed to update price.")
      }

      toast.success(
        isInitialFix
          ? `Product rate fixed at ₹${data.product.price} / ${unit}!`
          : `Selling rate updated to ₹${data.product.price} / ${unit}!`
      )

      if (onSuccess) {
        onSuccess({ id: product.id, price: data.product.price })
      }
      onClose()
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "An error occurred while updating price."
      setErrorMsg(msg)
      toast.error(msg)
    } finally {
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-lg sm:rounded-2xl border-[#6B8E23]/40 shadow-2xl">
        <DialogHeader className="border-b border-border/60 pb-3">
          <div className="flex items-center gap-2">
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#6B8E23]/20 text-[#354024]">
              <IndianRupee className="h-5 w-5" />
            </div>
            <div>
              <DialogTitle className="text-xl font-bold tracking-tight text-[#354024]">
                {isInitialFix ? t("Fix Product Rate") : t("Change Product Rate")}
              </DialogTitle>
              <DialogDescription className="text-xs text-muted-foreground">
                {t("Direct Farmer Price Control — You set 100% of your selling price with 0% platform deductions.")} </DialogDescription>
            </div>
          </div>
        </DialogHeader>

        {!showConfirm ? (
          <form onSubmit={handleProceedToConfirm} className="space-y-4 py-2">
            {/* Product Summary Header */}
            <div className="rounded-xl bg-muted/40 p-3 border border-border/60 flex items-center justify-between">
              <div>
                <p className="text-sm font-semibold text-foreground">{product.name}</p>
                <p className="text-xs text-muted-foreground">{t("Category:")} {product.category}</p>
              </div>
              <div className="text-right">
                <span className="text-xs text-muted-foreground">{t("Current Rate:")}</span>
                <p className="text-sm font-bold text-foreground">
                  {currentPrice > 0 ? `₹${currentPrice} / ${unit}` : t("Not Set")}
                </p>
              </div>
            </div>

            {/* Price Intelligence & APMC Range Card */}
            {guidance && (
              <div className="rounded-xl border border-amber-200/80 bg-amber-50/60 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                    <Sparkles className="h-3.5 w-3.5 text-amber-600" />
                    <span>{t("Price Intelligence & Mandi Guidance")}</span>
                  </div>
                  <span className="text-[10px] text-amber-700 bg-amber-100/70 px-2 py-0.5 rounded-full font-medium">
                    {guidance.source}
                  </span>
                </div>

                <div className="grid grid-cols-2 gap-2 pt-1">
                  <div className="rounded-lg bg-white/80 p-2.5 border border-amber-100">
                    <span className="text-[11px] text-muted-foreground block">{t("Suggested Range:")}</span>
                    <span className="text-sm font-bold text-amber-950">
                      ₹{guidance.minPrice} – ₹{guidance.maxPrice} <span className="text-xs font-normal text-muted-foreground">/ {unit}</span>
                    </span>
                  </div>
                  <div className="rounded-lg bg-white/80 p-2.5 border border-amber-100 flex flex-col justify-between">
                    <div>
                      <span className="text-[11px] text-muted-foreground block">{t("Recommended:")}</span>
                      <span className="text-sm font-bold text-emerald-700">
                        ₹{guidance.recommendedPrice} <span className="text-xs font-normal text-muted-foreground">/ {unit}</span>
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={handleApplyRecommended}
                      className="text-[10px] text-emerald-800 hover:text-emerald-950 underline self-start font-medium pt-1"
                    >
                      {t("Use Recommended")} </button>
                  </div>
                </div>
              </div>
            )}

            {/* Price Input Form */}
            <div className="space-y-2">
              <Label htmlFor="farmerPrice" className="text-sm font-medium text-foreground">
                {t("Enter Your Final Selling Rate (₹)")} <span className="text-destructive">*</span>
              </Label>
              <div className="relative">
                <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold text-sm">
                  ₹
                </span>
                <Input
                  id="farmerPrice"
                  type="number"
                  step="0.01"
                  min="0.01"
                  max="100000"
                  value={newPrice}
                  onChange={(e) => {
                    setNewPrice(e.target.value)
                    setErrorMsg(null)
                  }}
                  placeholder={`e.g. ${guidance?.recommendedPrice || "30"}`}
                  className="pl-8 text-base font-semibold border-[#6B8E23]/50 focus-visible:ring-[#6B8E23]"
                  autoFocus
                />
                <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                  {t("per")} {unit}
                </span>
              </div>
            </div>

            {/* Live Customer Preview Card */}
            {isValidPrice && (
              <div className="rounded-xl border border-[#6B8E23]/40 bg-[#6B8E23]/10 p-3.5 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-semibold text-[#354024]">{t("Customer Price Preview:")}</span>
                  <span className="text-base font-bold text-[#354024]">
                    ₹{parsedPrice.toFixed(2)} <span className="text-xs font-normal text-muted-foreground">/{unit}</span>
                  </span>
                </div>
                <div className="flex items-center gap-1.5 text-xs text-[#354024]/90 pt-1 border-t border-[#6B8E23]/20">
                  <ShieldCheck className="h-4 w-4 text-[#6B8E23] shrink-0" />
                  <span>
                    <strong>{t("100% Direct Payout:")}</strong> {t("You receive the entire ₹")}{parsedPrice.toFixed(2)} {t("per")} {unit}{t(". Zero platform fees.")} </span>
                </div>
              </div>
            )}

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0 pt-2">
              <Button type="button" variant="outline" onClick={onClose}>
                {t("Cancel")} </Button>
              <Button
                type="submit"
                disabled={!isValidPrice}
                className="bg-[#6B8E23] hover:bg-[#55701B] text-[#E5D7C4] font-semibold"
              >
                {isInitialFix ? t("Review & Fix Rate") : t("Review & Change Rate")}
              </Button>
            </DialogFooter>
          </form>
        ) : (
          /* Confirmation Screen */
          <div className="space-y-4 py-2">
            <div className="rounded-xl bg-amber-50 border border-amber-200 p-4 space-y-2 text-center">
              <h4 className="text-sm font-bold text-amber-950">{t("Confirm New Product Rate")}</h4>
              <p className="text-xs text-amber-800">
                {t("Are you sure you want to")} {isInitialFix ? t("fix") : t("update")} {t("the selling rate for")} <strong>{product.name}</strong>?
              </p>
              <div className="my-3 py-2 border-y border-amber-200/80 flex items-center justify-center gap-6">
                <div>
                  <span className="text-[11px] text-muted-foreground block">{t("Previous Rate:")}</span>
                  <span className="text-sm font-semibold text-stone-600 line-through">
                    {currentPrice > 0 ? `₹${currentPrice} / ${unit}` : t("None")}
                  </span>
                </div>
                <div className="text-xl font-bold text-amber-600">→</div>
                <div>
                  <span className="text-[11px] text-muted-foreground block">{t("New Final Rate:")}</span>
                  <span className="text-lg font-bold text-emerald-700">
                    ₹{parsedPrice.toFixed(2)} / {unit}
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-muted-foreground">
                {t("Customers will immediately see this updated price. Orders already placed will preserve their original snapshot price.")} </p>
            </div>

            {errorMsg && (
              <div className="flex items-center gap-2 rounded-lg bg-destructive/10 p-2.5 text-xs text-destructive">
                <AlertCircle className="h-4 w-4 shrink-0" />
                <span>{errorMsg}</span>
              </div>
            )}

            <DialogFooter className="gap-2 sm:gap-0">
              <Button
                type="button"
                variant="outline"
                disabled={isSubmitting}
                onClick={() => setShowConfirm(false)}
              >
                {t("Back to Edit")} </Button>
              <Button
                type="button"
                disabled={isSubmitting}
                onClick={handleFinalSubmit}
                className="bg-[#6B8E23] hover:bg-[#55701B] text-[#E5D7C4] font-semibold gap-1.5"
              >
                {isSubmitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    {t("Saving Rate...")} </>
                ) : (
                  <>
                    <CheckCircle2 className="h-4 w-4" />
                    {t("Confirm & Save Rate")} </>
                )}
              </Button>
            </DialogFooter>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
