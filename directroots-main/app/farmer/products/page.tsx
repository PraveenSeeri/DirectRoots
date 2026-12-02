"use client"

import { useState, useMemo } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from "@/components/ui/dialog"
import {
  Package,
  Plus,
  Search,
  Edit,
  BadgeIndianRupee,
  Power,
  PowerOff,
  Star,
  Loader2,
  Leaf,
  Hammer,
  CheckCircle2,
  AlertTriangle,
} from "lucide-react"
import { FarmerPriceControlModal } from "@/components/farmer-price-control-modal"
import { DeleteProductButton } from "@/components/delete-product-button"
import { toast } from "sonner"

type FarmerProduct = {
  id: number
  name: string
  category: string
  price: number
  stock: number
  unit: string
  imageUrl: string | null
  isOrganic: boolean
  isHandmade: boolean
  craftType: string | null
  harvestDate: string | null
  createdAt: string
  updatedAt: string
  unitsSold: number
  revenue: number
  orderCount: number
  reviewCount: number
  averageRating: number
  hasHistory: boolean
  isActive: boolean
}

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to fetch products")
    return res.json()
  })

export default function FarmerProductsPage() {
  const { data: products, error, isLoading, mutate } = useSWR<FarmerProduct[]>(
    "/api/farmer/products?includeInactive=true",
    fetcher
  )

  const [search, setSearch] = useState("")
  const [categoryFilter, setCategoryFilter] = useState("ALL")
  const [statusTab, setStatusTab] = useState<"ALL" | "ACTIVE" | "INACTIVE">("ALL")

  const [priceModalProduct, setPriceModalProduct] = useState<FarmerProduct | null>(null)
  const [reactivateProduct, setReactivateProduct] = useState<FarmerProduct | null>(null)
  const [reactivateQty, setReactivateQty] = useState("20")
  const [togglingId, setTogglingId] = useState<number | null>(null)

  const productList = useMemo(() => (Array.isArray(products) ? products : []), [products])

  const categories = useMemo(() => {
    const set = new Set<string>()
    for (const p of productList) {
      if (p.category) set.add(p.category)
    }
    return ["ALL", ...Array.from(set).sort()]
  }, [productList])

  const counts = useMemo(() => {
    const active = productList.filter((p) => p.stock > 0).length
    const inactive = productList.filter((p) => p.stock === 0).length
    const totalRevenue = productList.reduce((sum, p) => sum + (p.revenue || 0), 0)
    return { total: productList.length, active, inactive, totalRevenue }
  }, [productList])

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase()
    return productList.filter((p) => {
      if (statusTab === "ACTIVE" && p.stock <= 0) return false
      if (statusTab === "INACTIVE" && p.stock > 0) return false
      if (categoryFilter !== "ALL" && p.category !== categoryFilter) return false
      if (q && !p.name.toLowerCase().includes(q) && !p.category.toLowerCase().includes(q)) {
        return false
      }
      return true
    })
  }, [productList, search, categoryFilter, statusTab])

  const handleDeactivate = async (p: FarmerProduct) => {
    setTogglingId(p.id)
    try {
      const res = await fetch(`/api/products/${p.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stock: 0 }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        toast.error(d.error || "Could not deactivate product")
        return
      }
      toast.success(`"${p.name}" deactivated (hidden from marketplace).`)
      mutate()
    } catch {
      toast.error("Failed to update product status")
    } finally {
      setTogglingId(null)
    }
  }

  const handleConfirmReactivate = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!reactivateProduct) return
    const qty = parseInt(reactivateQty, 10)
    if (isNaN(qty) || qty <= 0) {
      toast.error("Enter a positive stock quantity to activate this product.")
      return
    }
    setTogglingId(reactivateProduct.id)
    try {
      const res = await fetch(`/api/products/${reactivateProduct.id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ stock: qty }),
      })
      if (!res.ok) {
        const d = await res.json().catch(() => ({}))
        toast.error(d.error || "Could not reactivate product")
        return
      }
      toast.success(`"${reactivateProduct.name}" reactivated with ${qty} ${reactivateProduct.unit}!`)
      setReactivateProduct(null)
      mutate()
    } catch {
      toast.error("Failed to reactivate product")
    } finally {
      setTogglingId(null)
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
      </div>
    )
  }

  if (error) {
    return (
      <div className="mx-auto max-w-2xl px-4 py-12 text-center">
        <AlertTriangle className="mx-auto h-10 w-10 text-amber-500 mb-3" />
        <p className="text-sm font-semibold text-[#354024]">Failed to load your products catalog.</p>
        <Button onClick={() => mutate()} className="mt-4 bg-[#6B8E23] text-white">
          Retry
        </Button>
      </div>
    )
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      {/* Header Row */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-[#354024] dark:text-foreground">My Products Catalog</h1>
          <p className="text-sm text-muted-foreground">
            Manage listings, edit prices, activate/deactivate stock visibility, or archive products.
          </p>
        </div>
        <Link href="/farmer/products/new">
          <Button className="bg-[#6B8E23] hover:bg-[#58761c] text-white gap-2">
            <Plus className="h-4 w-4" />
            Add New Product
          </Button>
        </Link>
      </div>

      {/* Summary Bar */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Total Listings</p>
            <p className="mt-1 text-2xl font-bold text-[#354024]">{counts.total}</p>
          </CardContent>
        </Card>
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Active on Marketplace</p>
            <p className="mt-1 text-2xl font-bold text-emerald-700">{counts.active}</p>
          </CardContent>
        </Card>
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Inactive / Out of Stock</p>
            <p className="mt-1 text-2xl font-bold text-amber-700">{counts.inactive}</p>
          </CardContent>
        </Card>
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardContent className="p-4">
            <p className="text-xs font-semibold uppercase text-muted-foreground">Product Lifetime Sales</p>
            <p className="mt-1 text-2xl font-bold text-[#354024]">
              ₹{counts.totalRevenue.toLocaleString("en-IN", { minimumFractionDigits: 2 })}
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Filters & Search */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader className="pb-4">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
            <div className="flex flex-wrap gap-1.5">
              {(
                [
                  { id: "ALL", label: `All (${counts.total})` },
                  { id: "ACTIVE", label: `Active (${counts.active})` },
                  { id: "INACTIVE", label: `Inactive / Archived (${counts.inactive})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setStatusTab(tab.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                    statusTab === tab.id
                      ? "bg-[#354024] text-white"
                      : "bg-[#E5D7C4]/40 text-[#354024] hover:bg-[#E5D7C4]"
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-col sm:flex-row gap-2">
              <div className="relative">
                <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
                <Input
                  placeholder="Search products..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  className="pl-8 h-9 w-full sm:w-56 text-xs"
                />
              </div>
              <Select value={categoryFilter} onValueChange={setCategoryFilter}>
                <SelectTrigger className="h-9 w-full sm:w-44 text-xs">
                  <SelectValue placeholder="Category" />
                </SelectTrigger>
                <SelectContent>
                  {categories.map((cat) => (
                    <SelectItem key={cat} value={cat}>
                      {cat === "ALL" ? "All Categories" : cat}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>
        </CardHeader>

        <CardContent>
          {filteredProducts.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#E5D7C4] rounded-xl">
              <Package className="mx-auto h-10 w-10 text-muted-foreground/50 mb-2" />
              <p className="text-sm font-semibold text-[#354024]">No products match your filter</p>
              <p className="text-xs text-muted-foreground mt-1">
                Try clearing your filters or add a new farm/artisan product listing.
              </p>
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-border bg-[#E5D7C4]/30 text-[11px] uppercase tracking-wider text-[#354024]">
                  <tr>
                    <th className="py-3 px-3 font-semibold">Product</th>
                    <th className="py-3 px-3 font-semibold">Category</th>
                    <th className="py-3 px-3 font-semibold">Selling Rate</th>
                    <th className="py-3 px-3 font-semibold">Stock Status</th>
                    <th className="py-3 px-3 font-semibold">Performance</th>
                    <th className="py-3 px-3 font-semibold text-right">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {filteredProducts.map((p) => {
                    const isInactive = p.stock === 0
                    const isLow = p.stock > 0 && p.stock <= 5
                    return (
                      <tr key={p.id} className="hover:bg-muted/30">
                        <td className="py-3 px-3">
                          <div className="flex items-center gap-3 min-w-[200px]">
                            <div className="h-11 w-11 shrink-0 overflow-hidden rounded-lg border border-[#E5D7C4] bg-muted">
                              {p.imageUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img
                                  src={p.imageUrl}
                                  alt={p.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                                  <Package className="h-5 w-5" />
                                </div>
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-sm text-[#354024] dark:text-foreground truncate">
                                {p.name}
                              </p>
                              <div className="flex flex-wrap items-center gap-1 mt-0.5">
                                {p.isOrganic && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-emerald-100 px-1.5 py-0.5 text-[10px] font-semibold text-emerald-800">
                                    <Leaf className="h-2.5 w-2.5" /> Organic
                                  </span>
                                )}
                                {p.isHandmade && (
                                  <span className="inline-flex items-center gap-0.5 rounded bg-amber-100 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800">
                                    <Hammer className="h-2.5 w-2.5" /> Handmade
                                  </span>
                                )}
                              </div>
                            </div>
                          </div>
                        </td>

                        <td className="py-3 px-3 text-muted-foreground">{p.category}</td>

                        <td className="py-3 px-3 font-semibold text-[#354024]">
                          ₹{p.price.toFixed(2)} <span className="font-normal text-muted-foreground">/ {p.unit}</span>
                        </td>

                        <td className="py-3 px-3">
                          {isInactive ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-stone-200 px-2.5 py-0.5 text-[11px] font-semibold text-stone-700">
                              Inactive (0 {p.unit})
                            </span>
                          ) : isLow ? (
                            <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                              Low ({p.stock} {p.unit})
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-800">
                              <CheckCircle2 className="h-3 w-3" /> {p.stock} {p.unit}
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3">
                          <div className="space-y-0.5">
                            <p className="font-semibold text-[#354024]">
                              {p.unitsSold} {p.unit} sold • ₹{p.revenue.toFixed(0)}
                            </p>
                            <p className="text-[11px] text-muted-foreground flex items-center gap-1">
                              <Star className="h-3 w-3 text-amber-500 fill-amber-500" />
                              {p.reviewCount > 0 ? `${p.averageRating} (${p.reviewCount})` : "No reviews"}
                            </p>
                          </div>
                        </td>

                        <td className="py-3 px-3">
                          <div className="flex flex-wrap items-center justify-end gap-1.5">
                            <Button
                              type="button"
                              variant="outline"
                              size="sm"
                              onClick={() => setPriceModalProduct(p)}
                              className="h-8 gap-1 border-[#6B8E23]/50 text-[#354024] hover:bg-[#6B8E23]/10 text-xs"
                            >
                              <BadgeIndianRupee className="h-3.5 w-3.5 text-[#6B8E23]" />
                              Fix Rate
                            </Button>

                            <Link href={`/farmer/products/${p.id}/edit`}>
                              <Button variant="outline" size="sm" className="h-8 gap-1 text-xs">
                                <Edit className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                            </Link>

                            {isInactive ? (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={togglingId === p.id}
                                onClick={() => {
                                  setReactivateProduct(p)
                                  setReactivateQty("20")
                                }}
                                className="h-8 gap-1 border-emerald-300 text-emerald-700 hover:bg-emerald-50 text-xs"
                              >
                                <Power className="h-3.5 w-3.5" />
                                Activate
                              </Button>
                            ) : (
                              <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                disabled={togglingId === p.id}
                                onClick={() => handleDeactivate(p)}
                                className="h-8 gap-1 border-amber-300 text-amber-800 hover:bg-amber-50 text-xs"
                                title="Hide from marketplace by setting stock to 0"
                              >
                                <PowerOff className="h-3.5 w-3.5" />
                                Deactivate
                              </Button>
                            )}

                            <DeleteProductButton
                              productId={p.id}
                              productName={p.name}
                              onDeleted={() => mutate()}
                            />
                          </div>
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </CardContent>
      </Card>

      {/* Price Control Modal */}
      <FarmerPriceControlModal
        isOpen={Boolean(priceModalProduct)}
        onClose={() => setPriceModalProduct(null)}
        product={priceModalProduct}
        onSuccess={() => {
          setPriceModalProduct(null)
          mutate()
        }}
      />

      {/* Reactivate / Restock Modal */}
      <Dialog
        open={Boolean(reactivateProduct)}
        onOpenChange={(open) => {
          if (!open) setReactivateProduct(null)
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Activate Product Listing</DialogTitle>
            <DialogDescription>
              Set available inventory for <strong>{reactivateProduct?.name}</strong> so it becomes visible to customers on the DirectRoots marketplace.
            </DialogDescription>
          </DialogHeader>
          <form onSubmit={handleConfirmReactivate} className="space-y-4 py-2">
            <div>
              <label className="text-xs font-semibold text-[#354024]">
                Stock Quantity ({reactivateProduct?.unit})
              </label>
              <Input
                type="number"
                min={1}
                step={1}
                value={reactivateQty}
                onChange={(e) => setReactivateQty(e.target.value)}
                className="mt-1"
                required
              />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setReactivateProduct(null)}>
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={togglingId !== null}
                className="bg-[#6B8E23] hover:bg-[#58761c] text-white"
              >
                {togglingId !== null ? "Activating..." : "Activate Product"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  )
}
