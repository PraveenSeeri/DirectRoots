"use client"

import { useState, useEffect, useMemo } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { ArrowLeft, Upload, ImagePlus, Loader2, AlertTriangle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { categories } from "@/lib/data"
import { getPriceGuidance } from "@/lib/price-intelligence"
import { Sparkles, ShieldCheck } from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"
import { toast } from "sonner"

export default function NewProductPage() {
  const { t } = useLanguage()
  const router = useRouter()
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isUploading, setIsUploading] = useState(false)
  const [locationConfirmed, setLocationConfirmed] = useState<boolean | null>(null)
  const [formData, setFormData] = useState({
    name: "",
    category: "",
    price: "",
    stock: "",
    description: "",
    imageUrl: "",
    unit: "kg",
  })
  const guidance = useMemo(
    () => (
      formData.name || formData.category
        ? getPriceGuidance(formData.name, formData.category || "Vegetables", formData.unit)
        : null
    ),
    [formData.name, formData.category, formData.unit]
  )

  // Check if farmer has confirmed their GPS location on profile
  useEffect(() => {
    fetch("/api/profile")
      .then((r) => r.json())
      .then((data) => {
        const lat = data?.lat
        const lng = data?.lng
        const hasLocation =
          lat != null &&
          lng != null &&
          !(Math.abs(lat - 17.91331) < 0.0001 && Math.abs(lng - 77.53011) < 0.0001)
        setLocationConfirmed(hasLocation)
      })
      .catch(() => setLocationConfirmed(false))
  }, [])

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    if (!file) return

    setIsUploading(true)
    try {
      const uploadData = new FormData()
      uploadData.append("file", file)

      const res = await fetch("/api/upload", {
        method: "POST",
        body: uploadData,
      })

      if (res.ok) {
        const { url } = await res.json()
        setFormData((prev) => ({ ...prev, imageUrl: url }))
        toast.success(t("Image uploaded successfully!"))
      } else {
        const data = await res.json().catch(() => ({}))
        toast.error(data.error || "Upload failed")
        console.error("Upload failed", data.error)
      }
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : "An unexpected error occurred during upload.")
      console.error(err)
    } finally {
      setIsUploading(false)
    }
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    try {
      const res = await fetch("/api/products", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          category: formData.category,
          price: parseFloat(formData.price),
          stock: parseInt(formData.stock),
          description: formData.description,
          imageUrl: formData.imageUrl,
          unit: formData.unit,
        }),
      })

      if (res.ok) {
        toast.success(t("Product created successfully!"))
        router.push("/farmer")
        router.refresh()
      } else {
        const errData = await res.json().catch(() => ({}))
        toast.error(errData.error || "Failed to create product")
        console.error("Failed to create product", errData.error)
      }
    } catch (err) {
      console.error(err)
      toast.error(t("An error occurred while creating product"))
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    setFormData({ ...formData, [e.target.name]: e.target.value })
  }

  return (
    <div className="min-h-screen">
      <div className="border-b border-[#6B8E23] bg-secondary/30 py-8">
        <div className="mx-auto max-w-7xl px-4 lg:px-8">
          <Link
            href="/farmer"
            className="mb-4 inline-flex items-center gap-2 text-sm text-muted-foreground hover:text-foreground"
          >
            <ArrowLeft className="h-4 w-4" />
            {t("Back to Dashboard")}
          </Link>
          <h1 className="text-3xl font-bold tracking-tight">{t("Add New Product")}</h1>
          <p className="mt-2 text-muted-foreground">
            {t("List a new product for customers to purchase")}
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 py-8 lg:px-8">
        {/* Location warning â€” shown if farm GPS not confirmed */}
        {locationConfirmed === false && (
          <div className="mb-6 flex items-start gap-3 rounded-lg border border-orange-400 bg-orange-50 p-4 text-orange-800">
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-orange-500" />
            <div>
              <p className="font-semibold">{t("Farm location not set")}</p>
              <p className="mt-1 text-sm">
                {t("You must pin your farm location on the map before you can list products. Customers within 50 km of your farm will be able to purchase from you.")} </p>
              <Link
                href="/profile"
                className="mt-2 inline-block text-sm font-medium underline hover:text-orange-900"
              >
                {t("Go to Profile â†’ Set Farm Location")} </Link>
            </div>
          </div>
        )}
        <form onSubmit={handleSubmit}>
          <div className="space-y-6">

            {/* Product Image */}
            <Card>
              <CardHeader>
                <CardTitle>{t("Product Image")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#6B8E23] bg-muted/30 p-12 transition-colors hover:border-primary/50 relative">
                  <div className="mb-4 rounded-full bg-primary/10 p-4">
                    {formData.imageUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={formData.imageUrl} alt="Preview" className="h-20 w-20 object-cover rounded-md" />
                    ) : (
                      <ImagePlus className="h-8 w-8 text-primary" />
                    )}
                  </div>
                  <p className="mb-2 text-sm font-medium">
                    {formData.imageUrl ? t("Drag to replace image") : t("Drag and drop your image here")}
                  </p>
                  <p className="mb-4 text-xs text-muted-foreground">
                    {t("PNG, JPG up to 5MB")}
                  </p>
                  <Button type="button" variant="outline" className="gap-2 relative">
                    {isUploading ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        {t("Uploading...")}
                      </>
                    ) : (
                      <>
                        <Upload className="h-4 w-4" />
                        {t("Choose File")}
                      </>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageUpload}
                      disabled={isUploading}
                      className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                    />
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Product Details */}
            <Card>
              <CardHeader>
                <CardTitle>{t("Product Details")}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-4">

                <div className="space-y-2">
                  <Label htmlFor="name">{t("Product Name")}</Label>
                  <Input
                    id="name"
                    name="name"
                    placeholder={t("e.g., Organic Tomatoes")}
                    value={formData.name}
                    onChange={handleChange}
                    required
                  />
                </div>

                <div className="space-y-2">
                  <Label htmlFor="category">{t("Category")}</Label>
                  <Select
                    value={formData.category}
                    onValueChange={(value) =>
                      setFormData({ ...formData, category: value })
                    }
                  >
                    <SelectTrigger>
                      <SelectValue placeholder={t("Select a category")} />
                    </SelectTrigger>
                    <SelectContent>
                      {categories
                        .filter((c) => c !== "All")
                        .map((category) => (
                          <SelectItem key={category} value={category}>
                            {category}
                          </SelectItem>
                        ))}
                    </SelectContent>
                  </Select>
                </div>

                                {/* Unit & Stock Row */}
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <Label htmlFor="unit">{t("Selling Unit")}</Label>
                    <Select
                      value={formData.unit}
                      onValueChange={(value) => setFormData({ ...formData, unit: value })}
                    >
                      <SelectTrigger>
                        <SelectValue placeholder={t("Select unit")} />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="kg">{t("kg (Kilogram)")}</SelectItem>
                        <SelectItem value="250g">{t("250g (Quarter kilo)")}</SelectItem>
                        <SelectItem value="500g">{t("500g (Half kilo)")}</SelectItem>
                        <SelectItem value="gram">{t("gram")}</SelectItem>
                        <SelectItem value="litre">{t("litre")}</SelectItem>
                        <SelectItem value="piece">{t("piece")}</SelectItem>
                        <SelectItem value="dozen">{t("dozen (12 pcs)")}</SelectItem>
                        <SelectItem value="bundle">{t("bundle")}</SelectItem>
                        <SelectItem value="set">{t("set")}</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>

                  <div className="space-y-2">
                    <Label htmlFor="stock">{t("Stock Quantity")} ({formData.unit})</Label>
                    <div className="relative">
                      <Input
                        id="stock"
                        name="stock"
                        type="number"
                        min="0"
                        placeholder="0"
                        value={formData.stock}
                        onChange={handleChange}
                        required
                      />
                      <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm text-muted-foreground">
                        {formData.unit}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Price Intelligence & Rate Guidance */}
                {guidance && (
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                        <Sparkles className="h-4 w-4 text-amber-600" />
                        <span>{t("Farmer Price Intelligence — Suggested Rate")}</span>
                      </div>
                      <span className="text-[10px] text-amber-800 bg-amber-100 px-2 py-0.5 rounded-full font-medium">
                        {guidance.source}
                      </span>
                    </div>
                    <div className="grid grid-cols-2 gap-3 pt-1">
                      <div className="rounded-lg bg-white p-2.5 border border-amber-100">
                        <span className="text-[11px] text-muted-foreground block">{t("Suggested Range:")}</span>
                        <span className="text-sm font-bold text-amber-950">
                          ₹{guidance.minPrice} – ₹{guidance.maxPrice} / {formData.unit}
                        </span>
                      </div>
                      <div className="rounded-lg bg-white p-2.5 border border-amber-100 flex items-center justify-between">
                        <div>
                          <span className="text-[11px] text-muted-foreground block">{t("Recommended:")}</span>
                          <span className="text-sm font-bold text-emerald-700">
                            ₹{guidance.recommendedPrice} / {formData.unit}
                          </span>
                        </div>
                        <Button
                          type="button"
                          size="sm"
                          variant="outline"
                          className="text-xs h-7 border-emerald-300 text-emerald-800 hover:bg-emerald-50"
                          onClick={() => setFormData((prev) => ({ ...prev, price: String(guidance.recommendedPrice) }))}
                        >
                          {t("Apply")} </Button>
                      </div>
                    </div>
                  </div>
                )}

                {/* Fix Product Rate Input */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="price" className="font-semibold">{t("Fix Product Rate")} {t("(₹ per")} {formData.unit})</Label>
                    <span className="text-xs text-muted-foreground">{t("0% Platform Deductions")}</span>
                  </div>
                  <div className="relative">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground font-semibold">
                      ₹
                    </span>
                    <Input
                      id="price"
                      name="price"
                      type="number"
                      step="0.01"
                      min="0.01"
                      placeholder={guidance ? String(guidance.recommendedPrice) : "0.00"}
                      className="pl-7 text-base font-semibold border-[#6B8E23]/60 focus-visible:ring-[#6B8E23]"
                      value={formData.price}
                      onChange={handleChange}
                      required
                    />
                    <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                      {t("per")} {formData.unit}
                    </span>
                  </div>
                </div>

                {/* Customer Price Preview */}
                {parseFloat(formData.price) > 0 && (
                  <div className="rounded-xl border border-[#6B8E23]/40 bg-[#6B8E23]/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#354024]">
                      <span>{t("Customer Final Selling Price:")}</span>
                      <span className="text-sm font-bold text-[#354024]">
                        ₹{parseFloat(formData.price).toFixed(2)} / {formData.unit}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[#354024]/90 pt-1 border-t border-[#6B8E23]/20">
                      <ShieldCheck className="h-4 w-4 text-[#6B8E23] shrink-0" />
                      <span>{t("You receive 100% of this payment directly. DirectRoots charges ₹0 platform fee.")}</span>
                    </div>
                  </div>
                )}

                <div className="space-y-2">
                  <Label htmlFor="description">{t("Description")}</Label>
                  <Textarea
                    id="description"
                    name="description"
                    placeholder={t("Describe your product, including growing methods, freshness, and any special qualities...")}
                    rows={4}
                    value={formData.description}
                    onChange={handleChange}
                    required
                  />
                </div>

              </CardContent>
            </Card>

            {/* Farming Practices */}
            <Card>
              <CardHeader>
                <CardTitle>{t("Farming Practices")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                  {[
                    { label: t("Certified Organic"), desc: t("USDA certified organic produce") },
                    { label: t("No Pesticides"), desc: t("Grown without synthetic pesticides") },
                    { label: t("Non-GMO"), desc: t("Non-genetically modified") },
                    { label: t("Sustainably Grown"), desc: t("Eco-friendly farming practices") },
                  ].map((practice) => (
                    <label
                      key={practice.label}
                      className="flex cursor-pointer items-center gap-3 rounded-lg border border-[#6B8E23] p-4 transition-colors hover:bg-muted/50"
                    >
                      <input
                        type="checkbox"
                        className="h-4 w-4 rounded border-[#6B8E23] text-primary focus:ring-primary"
                      />
                      <div>
                        <p className="font-medium">{practice.label}</p>
                        <p className="text-sm text-muted-foreground">{practice.desc}</p>
                      </div>
                    </label>
                  ))}
                </div>
              </CardContent>
            </Card>

            {/* Submit */}
            <div className="flex flex-col gap-4 sm:flex-row sm:justify-end">
              <Link href="/farmer">
                <Button type="button" variant="outline" className="w-full sm:w-auto">
                  {t("Cancel")}
                </Button>
              </Link>
              <Button
                type="submit"
                disabled={isSubmitting || locationConfirmed === false}
                className="w-full sm:w-auto"
                title={locationConfirmed === false ? t("Set your farm location on your profile first") : undefined}
              >
                {isSubmitting ? t("Adding Product...") : t("Add Product")}
              </Button>
            </div>

          </div>
        </form>
      </div>
    </div>
  )
}
