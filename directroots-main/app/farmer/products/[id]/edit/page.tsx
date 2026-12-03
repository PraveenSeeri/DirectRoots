"use client"

import { useState, useEffect, useMemo, use } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { useSession } from "next-auth/react"
import { ArrowLeft, Upload, ImagePlus, Loader2 } from "lucide-react"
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
import { DeleteProductButton } from "@/components/delete-product-button"
import { toast } from "sonner"

type EditableProduct = {
  id: number
  farmerId: number
  name: string
  category: string
  price: number
  stock: number
  description: string | null
  imageUrl: string | null
  unit: string | null
  isOrganic: boolean
  isHandmade: boolean
  craftType: string | null
}
export default function EditProductPage({ params }: { params: Promise<{ id: string }> }) {
  const { t } = useLanguage()
  const router = useRouter()
  const { data: session, status } = useSession()
  const unwrappedParams = use(params)
  
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isLoading, setIsLoading] = useState(true)
  const [isUploading, setIsUploading] = useState(false)
  const [error, setError] = useState<string | null>(null)
  
  const [formData, setFormData] = useState({
    name: "",
    category: "",
    price: "",
    stock: "",
    description: "",
    imageUrl: "",
    unit: "kg",
    isOrganic: false,
    isHandmade: false,
    craftType: "",
  })
  const guidance = useMemo(
    () =>
      formData.name || formData.category
        ? getPriceGuidance(formData.name, formData.category || "Vegetables", formData.unit || "kg")
        : null,
    [formData.name, formData.category, formData.unit]
  )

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

  useEffect(() => {
    const fetchProduct = async () => {
      if (status === "loading") return
      if (status === "unauthenticated") {
        router.push("/login")
        return
      }

      try {
        const res = await fetch(`/api/products/${unwrappedParams.id}`)
        if (!res.ok) {
          setError("Product not found")
          setIsLoading(false)
          return
        }

        const product: EditableProduct = await res.json()
        
        if (product.farmerId.toString() !== session?.user?.id) {
          setError("You do not have permission to edit this product.")
          setIsLoading(false)
          return
        }

        setFormData({
          name: product.name || "",
          category: product.category || "",
          price: product.price?.toString() || "",
          stock: product.stock?.toString() || "",
          description: product.description || "",
          imageUrl: product.imageUrl || "",
          unit: product.unit || "kg",
          isOrganic: product.isOrganic || false,
          isHandmade: product.isHandmade || false,
          craftType: product.craftType || "",
        })
      } catch (err) {
        console.error(err)
        setError("Failed to load product")
      } finally {
        setIsLoading(false)
      }
    }

    fetchProduct()
  }, [unwrappedParams.id, status, session, router])


  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setIsSubmitting(true)

    try {
      const res = await fetch(`/api/products/${unwrappedParams.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          category: formData.category,
          price: parseFloat(formData.price),
          stock: parseInt(formData.stock),
          description: formData.description,
          imageUrl: formData.imageUrl,
          unit: formData.unit,
          isOrganic: formData.isOrganic,
          isHandmade: formData.isHandmade,
          craftType: formData.craftType,
        }),
      })

      if (res.ok) {
        router.push("/farmer")
        router.refresh()
      } else {
        console.error("Failed to update product")
      }
    } catch (err) {
      console.error(err)
    } finally {
      setIsSubmitting(false)
    }
  }

  const handleChange = (
    e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>
  ) => {
    const { name, value, type } = e.target
    if (type === "checkbox") {
      setFormData({ ...formData, [name]: (e.target as HTMLInputElement).checked })
    } else {
      setFormData({ ...formData, [name]: value })
    }
  }

  if (isLoading || status === "loading") {
    return (
      <div className="flex min-h-screen items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center p-4">
        <h2 className="mb-4 text-2xl font-bold text-destructive">{error}</h2>
        <Link href="/farmer">
          <Button variant="outline">{t("Back to Dashboard")}</Button>
        </Link>
      </div>
    )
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
          <h1 className="text-3xl font-bold tracking-tight">{t("Edit Product")}</h1>
          <p className="mt-2 text-muted-foreground">
            {t("Update the details of your listing")}
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-3xl px-4 py-8 lg:px-8">
        <form onSubmit={handleSubmit}>
          <div className="space-y-6">

            {/* Product Image */}
            <Card>
              <CardHeader>
                <CardTitle>{t("Product Image")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="flex flex-col items-center justify-center rounded-lg border-2 border-dashed border-[#6B8E23] bg-muted/30 p-12 transition-colors hover:border-primary/50">
                  <div className="mb-4 rounded-full bg-primary/10 p-4">
                    {formData.imageUrl ? (
                      /* eslint-disable-next-line @next/next/no-img-element */
                      <img src={formData.imageUrl} alt="Product" className="h-16 w-16 object-cover rounded-md" />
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
                  <Input 
                    type="hidden" 
                    name="imageUrl" 
                    value={formData.imageUrl} 
                  />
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

                {/* Price Intelligence & Rate Guidance */}
                {guidance && (
                  <div className="rounded-xl border border-amber-200/80 bg-amber-50/70 p-4 space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-900">
                        <Sparkles className="h-4 w-4 text-amber-600" />
                        <span>{t("Price Intelligence — Mandi Benchmark")}</span>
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

                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="space-y-2">
                    <div className="flex items-center justify-between">
                      <Label htmlFor="price" className="font-semibold">{t("Change Product Rate")} {t("(₹ per")} {formData.unit})</Label>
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
                        placeholder="0.00"
                        className="pl-7 text-base font-semibold border-[#6B8E23]/60 focus-visible:ring-[#6B8E23]"
                        value={formData.price}
                        onChange={handleChange}
                        required
                      />
                    </div>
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

                {/* Customer Price Preview */}
                {parseFloat(formData.price) > 0 && (
                  <div className="rounded-xl border border-[#6B8E23]/40 bg-[#6B8E23]/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between text-xs font-semibold text-[#354024]">
                      <span>{t("Customer Selling Price:")}</span>
                      <span className="text-sm font-bold text-[#354024]">
                        ₹{parseFloat(formData.price).toFixed(2)} / {formData.unit}
                      </span>
                    </div>
                    <div className="flex items-center gap-1.5 text-xs text-[#354024]/90 pt-1 border-t border-[#6B8E23]/20">
                      <ShieldCheck className="h-4 w-4 text-[#6B8E23] shrink-0" />
                      <span>{t("Zero platform fee. 100% of this payment is credited directly to you.")}</span>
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
                <CardTitle>{t("Properties & Practices")}</CardTitle>
              </CardHeader>
              <CardContent>
                <div className="grid gap-4 sm:grid-cols-2">
                  <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-[#6B8E23] p-4 transition-colors hover:bg-muted/50">
                    <input
                      type="checkbox"
                      name="isOrganic"
                      checked={formData.isOrganic}
                      onChange={handleChange}
                      className="h-4 w-4 rounded border-[#6B8E23] text-primary focus:ring-primary"
                    />
                    <div>
                      <p className="font-medium">{t("Certified Organic")}</p>
                      <p className="text-sm text-muted-foreground">{t("Grown naturally")}</p>
                    </div>
                  </label>

                  <label className="flex cursor-pointer items-center gap-3 rounded-lg border border-[#6B8E23] p-4 transition-colors hover:bg-muted/50">
                    <input
                      type="checkbox"
                      name="isHandmade"
                      checked={formData.isHandmade}
                      onChange={handleChange}
                      className="h-4 w-4 rounded border-[#6B8E23] text-primary focus:ring-primary"
                    />
                    <div>
                      <p className="font-medium">{t("Handmade Craft")}</p>
                      <p className="text-sm text-muted-foreground">{t("Artisan created item")}</p>
                    </div>
                  </label>
                </div>
              </CardContent>
            </Card>

            {/* Submit & Delete */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              {parseInt(unwrappedParams.id, 10) > 0 ? (
                <DeleteProductButton
                  productId={parseInt(unwrappedParams.id, 10)}
                  productName={formData.name || "this product"}
                  label={t("Delete Product")}
                  size="default"
                  className="w-full sm:w-auto"
                  onDeleted={() => {
                    router.push("/farmer")
                    router.refresh()
                  }}
                />
              ) : (
                <span />
              )}
              <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
                <Link href="/farmer">
                  <Button type="button" variant="outline" className="w-full sm:w-auto">
                    {t("Cancel")}
                  </Button>
                </Link>
                <Button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full sm:w-auto"
                >
                  {isSubmitting ? t("Saving Updates...") : t("Save Updates")}
                </Button>
              </div>
            </div>

          </div>
        </form>
      </div>
    </div>
  )
}

