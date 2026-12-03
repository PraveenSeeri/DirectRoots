"use client"

import { useState } from "react"
import Link from "next/link"
import {
  ChefHat,
  Plus,
  Minus,
  Trash2,
  ShoppingCart,
  Loader2,
  AlertCircle,
  CheckCircle2,
  Sparkles,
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
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

interface MatchedIngredient {
  ingredientName: string
  suggestedQty: number
  recipeNote: string
  productId: number
  name: string
  category: string
  price: number
  unit: string
  stock: number
  imageUrl: string | null
  farmerName: string
}

interface RecipeResponse {
  engine: string
  dish: string
  servings: number
  notes: string
  disclaimer: string
  matchedIngredients: MatchedIngredient[]
  unavailableIngredients: Array<{ ingredientName: string; neededAmount: string; reason: string }>
}

const POPULAR_DISHES = [
  "Vegetable Pulao",
  "Paneer Curry",
  "Sambar",
  "Vegetable Biryani",
  "Mixed Vegetable Curry",
  "Aloo Paratha",
]

export default function CustomerRecipeToCartPage() {
  const { t } = useLanguage()
  const { addToCart } = useCart()
  const [dish, setDish] = useState("Vegetable Pulao")
  const [servings, setServings] = useState(4)
  const [dietaryNotes, setDietaryNotes] = useState("")
  const [loading, setLoading] = useState(false)
  const [recipe, setRecipe] = useState<RecipeResponse | null>(null)
  const [items, setItems] = useState<MatchedIngredient[]>([])
  const [confirmOpen, setConfirmOpen] = useState(false)
  const [adding, setAdding] = useState(false)

  const generateRecipe = async (dishOverride?: string) => {
    const targetDish = (dishOverride ?? dish).trim()
    if (!targetDish) {
      toast.error(t("Enter a dish name first."))
      return
    }
    setLoading(true)
    try {
      const res = await fetch("/api/customer/ai", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          mode: "recipe",
          prompt: targetDish,
          servings,
          dietaryNotes,
        }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not match recipe.")
      setRecipe(payload)
      setItems(Array.isArray(payload.matchedIngredients) ? payload.matchedIngredients : [])
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Recipe lookup failed.")
    } finally {
      setLoading(false)
    }
  }

  const updateQty = (productId: number, delta: number) => {
    setItems((prev) =>
      prev.map((item) => {
        if (item.productId !== productId) return item
        const nextQty = Math.max(1, Math.min(item.stock, item.suggestedQty + delta))
        return { ...item, suggestedQty: nextQty }
      })
    )
  }

  const removeIngredient = (productId: number) => {
    setItems((prev) => prev.filter((item) => item.productId !== productId))
  }

  const estimatedTotal = items.reduce((s, item) => s + item.price * item.suggestedQty, 0)

  const handleConfirmAdd = async () => {
    if (items.length === 0) return
    setAdding(true)
    try {
      for (const item of items) {
        await addToCart(
          {
            id: String(item.productId),
            name: item.name,
            price: item.price,
            unit: item.unit,
            imageUrl: item.imageUrl || undefined,
            farmer: item.farmerName,
            category: item.category,
            description: item.recipeNote,
            stock: item.stock,
          },
          item.suggestedQty
        )
      }
      toast.success(`Added ${items.length} recipe ingredients to your cart!`)
      setConfirmOpen(false)
    } finally {
      setAdding(false)
    }
  }

  return (
    <div className="space-y-6 max-w-5xl">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816] flex items-center gap-2">
          <ChefHat className="h-6 w-6 text-[#6B8E23]" /> {t("AI Recipe-to-Cart Generator")} </h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Enter any dish to match real available farm ingredients, adjust quantities, exclude unwanted items, and review DB prices before adding to cart.")} </p>
      </div>

      <Card className="border-[#E5D7C4] bg-white">
        <CardContent className="p-5 space-y-4">
          <form
            onSubmit={(e) => {
              e.preventDefault()
              generateRecipe()
            }}
            className="grid gap-4 sm:grid-cols-4 items-end"
          >
            <div className="sm:col-span-2 space-y-1.5">
              <Label htmlFor="recipe-dish">{t("Dish / Recipe Name")}</Label>
              <Input
                id="recipe-dish"
                value={dish}
                onChange={(e) => setDish(e.target.value)}
                placeholder={t("e.g., Vegetable Pulao, Sambar, Paneer Curry")}
                className="border-[#E5D7C4]"
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="recipe-servings">{t("Servings")}</Label>
              <Input
                id="recipe-servings"
                type="number"
                min={1}
                max={50}
                value={servings}
                onChange={(e) => setServings(Math.max(1, Math.min(50, Number(e.target.value) || 1)))}
                className="border-[#E5D7C4]"
              />
            </div>
            <Button type="submit" disabled={loading} className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white">
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
              {t("Match Ingredients")} </Button>
            <div className="sm:col-span-4 space-y-1.5">
              <Label htmlFor="recipe-notes">{t("Dietary Preferences (optional)")}</Label>
              <Input
                id="recipe-notes"
                value={dietaryNotes}
                onChange={(e) => setDietaryNotes(e.target.value)}
                placeholder={t("e.g., No onion/garlic, low spice, organic preferred")}
                className="border-[#E5D7C4]"
              />
            </div>
          </form>

          <div className="flex flex-wrap gap-2 pt-2 border-t border-[#F0EAE0]">
            {POPULAR_DISHES.map((d) => (
              <button
                key={d}
                type="button"
                onClick={() => {
                  setDish(d)
                  generateRecipe(d)
                }}
                className="rounded-full border border-[#E5D7C4] bg-[#F8F5F0] px-3 py-1 text-xs font-medium text-[#354024] hover:border-[#6B8E23]"
              >
                {t(d)}
              </button>
            ))}
          </div>
        </CardContent>
      </Card>

      {recipe && (
        <div className="grid gap-6 lg:grid-cols-3">
          {/* Available Matched Ingredients */}
          <Card className="border-[#E5D7C4] bg-white lg:col-span-2">
            <CardHeader className="border-b border-[#F0EAE0]">
              <div className="flex items-center justify-between gap-2">
                <CardTitle className="text-base text-[#1D2816]">
                  {t("Available Ingredients for")} {recipe.dish} ({recipe.servings} {t("servings)")} </CardTitle>
                <span className="rounded-full bg-[#eaf3e9] px-2.5 py-0.5 text-[11px] font-semibold text-[#354024]">
                  {recipe.engine === "gemini" ? t("Gemini AI") : t("Live DB Matcher")}
                </span>
              </div>
              <p className="text-xs text-[#5e6b54]">{recipe.notes}</p>
            </CardHeader>
            <CardContent className="p-5 space-y-3">
              {items.length === 0 ? (
                <p className="text-sm text-[#5e6b54] py-4 text-center">
                  {t("All ingredients removed or none matched in live marketplace inventory.")} </p>
              ) : (
                items.map((item) => (
                  <div
                    key={item.productId}
                    className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#E5D7C4] p-3"
                  >
                    <div className="min-w-0">
                      <Link
                        href={`/marketplace/${item.productId}`}
                        className="font-bold text-sm text-[#1D2816] hover:text-[#6B8E23]"
                      >
                        {item.name}
                      </Link>
                      <p className="text-xs text-[#5e6b54]">
                        For &ldquo;{item.ingredientName}&rdquo; · ₹{item.price}/{item.unit} · {item.farmerName}
                      </p>
                      <p className="text-[11px] text-[#8a947d]">{t("Stock available:")} {item.stock}</p>
                    </div>

                    <div className="flex items-center gap-2">
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        aria-label={`Decrease quantity for ${item.name}`}
                        onClick={() => updateQty(item.productId, -1)}
                        className="h-8 w-8 border-[#E5D7C4]"
                      >
                        <Minus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-6 text-center text-sm font-bold">{item.suggestedQty}</span>
                      <Button
                        type="button"
                        size="icon"
                        variant="outline"
                        aria-label={`Increase quantity for ${item.name}`}
                        onClick={() => updateQty(item.productId, 1)}
                        className="h-8 w-8 border-[#E5D7C4]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </Button>
                      <span className="w-16 text-right font-bold text-sm text-[#354024]">
                        ₹{(item.price * item.suggestedQty).toFixed(2)}
                      </span>
                      <Button
                        type="button"
                        size="icon"
                        variant="ghost"
                        aria-label={`Remove ${item.name}`}
                        onClick={() => removeIngredient(item.productId)}
                        className="h-8 w-8 text-rose-600 hover:bg-rose-50"
                      >
                        <Trash2 className="h-4 w-4" />
                      </Button>
                    </div>
                  </div>
                ))
              )}

              {items.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#F0EAE0] pt-4">
                  <div>
                    <p className="text-xs text-[#5e6b54]">{t("Estimated Ingredients Total")}</p>
                    <p className="text-xl font-bold text-[#354024]">₹{estimatedTotal.toFixed(2)}</p>
                  </div>
                  <Button
                    type="button"
                    onClick={() => setConfirmOpen(true)}
                    className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white"
                  >
                    <ShoppingCart className="h-4 w-4" /> {t("Add Selected to Cart")} </Button>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Unavailable Ingredients */}
          <Card className="border-[#E5D7C4] bg-[#FDFBF7] h-fit">
            <CardHeader>
              <CardTitle className="text-sm font-bold text-[#354024] flex items-center gap-2">
                <AlertCircle className="h-4 w-4 text-amber-600" />
                {t("Unavailable Ingredients (")}{recipe.unavailableIngredients.length})
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-xs">
              {recipe.unavailableIngredients.length === 0 ? (
                <p className="text-[#5e6b54]">{t("Every suggested ingredient matched a live farm product!")}</p>
              ) : (
                recipe.unavailableIngredients.map((u, idx) => (
                  <div key={`${u.ingredientName}-${idx}`} className="rounded-lg border border-[#E5D7C4] bg-white p-2.5">
                    <p className="font-semibold text-[#1D2816]">{u.ingredientName}</p>
                    <p className="text-[#5e6b54]">{t("Needed:")} {u.neededAmount}</p>
                    <p className="text-[11px] text-amber-700 mt-0.5">{u.reason}</p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <Dialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CheckCircle2 className="h-5 w-5 text-[#6B8E23]" /> {t("Confirm Recipe Cart Additions")} </DialogTitle>
            <DialogDescription>
              {items.length} {t("ingredient product(s) will be added to your cart at authoritative marketplace prices (Estimated subtotal: ₹")}{estimatedTotal.toFixed(2)}).
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmOpen(false)} disabled={adding}>
              {t("Cancel")} </Button>
            <Button onClick={handleConfirmAdd} disabled={adding} className="gap-2 bg-[#6B8E23] text-white">
              {adding && <Loader2 className="h-4 w-4 animate-spin" />}
              {t("Confirm Add to Cart")} </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
