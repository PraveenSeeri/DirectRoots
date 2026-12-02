"use client"

import { useState } from "react"
import Link from "next/link"
import Image from "next/image"
import { MapPin, Plus, Star, Scale, Leaf } from "lucide-react"
import { Button } from "@/components/ui/button"
import { useCart } from "@/lib/cart-context"
import { toast } from "sonner"

export interface CustomerDashboardProduct {
  id: number
  farmerId: number
  name: string
  description: string | null
  price: number
  stock: number
  imageUrl: string | null
  category: string
  unit: string
  isOrganic: boolean
  isHandmade: boolean
  distanceKm: number | null
  withinDeliveryRadius: boolean
  rating: number
  reviewCount: number
  farmer: {
    id: number
    name: string
    farmName: string | null
    location: string
  }
}

const FALLBACK_IMAGES: Record<string, string> = {
  Vegetables: "https://images.unsplash.com/photo-1540420773420-3366772f4999?w=600&q=80",
  Fruits: "https://images.unsplash.com/photo-1553279768-865429fa0078?w=600&q=80",
  Dairy: "https://images.unsplash.com/photo-1550583724-b2692b85b150?w=600&q=80",
  "Grains & Pulses": "https://images.unsplash.com/photo-1586201375761-83865001e31c?w=600&q=80",
  "Spices & Herbs": "https://images.unsplash.com/photo-1615485500704-8e990f9900f7?w=600&q=80",
  "Handmade Crafts": "https://images.unsplash.com/photo-1618221195710-dd6b41faaea6?w=600&q=80",
}

const DEFAULT_FALLBACK = "https://images.unsplash.com/photo-1542838132-92c53300491e?w=600&q=80"

export function CustomerProductTile({ product }: { product: CustomerDashboardProduct }) {
  const { addToCart } = useCart()
  const [imgError, setImgError] = useState(false)
  const [adding, setAdding] = useState(false)

  const src = imgError || !product.imageUrl ? FALLBACK_IMAGES[product.category] || DEFAULT_FALLBACK : product.imageUrl

  const handleAdd = async () => {
    if (adding || product.stock <= 0) return
    setAdding(true)
    try {
      await addToCart({
        id: String(product.id),
        name: product.name,
        price: product.price,
        unit: product.unit,
        image: src,
        imageUrl: src,
        farmer: product.farmer.name,
        category: product.category,
        description: product.description || "",
        stock: product.stock,
      })
      toast.success(`Added ${product.name} to cart`)
    } finally {
      setAdding(false)
    }
  }

  return (
    <article className="group flex min-w-0 flex-col overflow-hidden rounded-2xl border border-[#E5D7C4] bg-white shadow-xs transition-shadow hover:shadow-md">
      <Link href={`/marketplace/${product.id}`} className="relative aspect-[4/3] w-full overflow-hidden bg-[#F8F5F0]">
        <Image
          src={src}
          alt={product.name}
          fill
          unoptimized
          onError={() => setImgError(true)}
          sizes="(max-width: 768px) 100vw, 25vw"
          className="object-cover transition-transform duration-300 group-hover:scale-105"
        />
        <div className="absolute left-2 top-2 flex flex-wrap gap-1">
          {product.isOrganic && (
            <span className="inline-flex items-center gap-1 rounded-full bg-[#354024]/90 px-2 py-0.5 text-[10px] font-semibold text-[#E5D7C4]">
              <Leaf className="h-3 w-3 text-[#8FC14E]" />
              Organic
            </span>
          )}
          {product.stock > 0 && product.stock <= 5 && (
            <span className="rounded-full bg-amber-600/90 px-2 py-0.5 text-[10px] font-semibold text-white">
              Only {product.stock} left
            </span>
          )}
        </div>
      </Link>

      <div className="flex flex-1 flex-col justify-between p-4 space-y-3">
        <div className="space-y-1">
          <div className="flex items-start justify-between gap-2">
            <Link href={`/marketplace/${product.id}`} className="font-semibold text-[#1D2816] hover:text-[#6B8E23] line-clamp-1">
              {product.name}
            </Link>
            {product.reviewCount > 0 && (
              <span className="inline-flex shrink-0 items-center gap-0.5 text-xs font-medium text-amber-600">
                <Star className="h-3.5 w-3.5 fill-amber-500 text-amber-500" />
                {product.rating.toFixed(1)}
              </span>
            )}
          </div>
          <p className="text-xs text-[#5e6b54] line-clamp-1">{product.farmer.name}</p>
          <p className="flex items-center gap-1 text-[11px] text-[#5e6b54]">
            <MapPin className="h-3 w-3 shrink-0 text-[#6B8E23]" />
            <span className="truncate">
              {product.farmer.location}
              {product.distanceKm !== null ? ` · ${product.distanceKm} km` : ""}
            </span>
          </p>
        </div>

        <div className="flex items-center justify-between gap-2 pt-2 border-t border-[#F0EAE0]">
          <div>
            <p className="text-base font-bold text-[#354024]">₹{product.price}</p>
            <p className="text-[11px] text-[#5e6b54]">per {product.unit}</p>
          </div>
          <div className="flex items-center gap-1.5">
            <Link
              href={`/customer/compare?productId=${product.id}`}
              title="Compare prices from other farmers"
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#E5D7C4] text-[#354024] hover:bg-[#F8F5F0]"
            >
              <Scale className="h-3.5 w-3.5" />
            </Link>
            <Button
              type="button"
              size="sm"
              disabled={product.stock <= 0 || adding}
              onClick={handleAdd}
              className="h-8 gap-1 bg-[#6B8E23] hover:bg-[#57751c] text-white text-xs px-2.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Add
            </Button>
          </div>
        </div>
      </div>
    </article>
  )
}
