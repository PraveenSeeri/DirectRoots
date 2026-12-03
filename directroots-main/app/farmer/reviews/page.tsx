"use client"

import { useState, useMemo } from "react"
import useSWR from "swr"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { Star, MessageSquare, Loader2, ShieldCheck } from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"

type ReviewsPayload = {
  summary: {
    totalReviews: number
    averageRating: number
    distribution: Record<number, number>
    reviewedProductsCount: number
  }
  productStats: Array<{
    productId: number
    productName: string
    category: string
    reviewCount: number
    averageRating: number
  }>
  reviews: Array<{
    id: number
    rating: number
    comment: string | null
    createdAt: string
    reviewerName: string
    product: {
      id: number
      name: string
      category: string
      unit: string
      imageUrl: string | null
    }
  }>
}

const fetcher = (url: string) =>
  fetch(url).then((res) => {
    if (!res.ok) throw new Error("Failed to load reviews")
    return res.json()
  })

export default function FarmerReviewsPage() {
  const { t, locale } = useLanguage()
  const { data, isLoading } = useSWR<ReviewsPayload>("/api/farmer/reviews", fetcher)
  const [productFilter, setProductFilter] = useState("ALL")
  const [ratingFilter, setRatingFilter] = useState("ALL")

  const filteredReviews = useMemo(() => {
    const list = data?.reviews || []
    return list.filter((r) => {
      if (productFilter !== "ALL" && String(r.product.id) !== productFilter) return false
      if (ratingFilter !== "ALL" && String(r.rating) !== ratingFilter) return false
      return true
    })
  }, [data?.reviews, productFilter, ratingFilter])

  if (isLoading) {
    return (
      <div className="flex min-h-[60vh] items-center justify-center">
        <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
      </div>
    )
  }

  const summary = data?.summary || {
    totalReviews: 0,
    averageRating: 0,
    distribution: { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 },
    reviewedProductsCount: 0,
  }

  return (
    <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-[#354024] dark:text-foreground flex items-center gap-2">
          <Star className="h-6 w-6 text-amber-500 fill-amber-500" />
          {t("Customer Reviews & Ratings")} </h1>
        <p className="text-sm text-muted-foreground mt-1">
          {t("Verified purchase feedback from customers who received your delivered produce or crafts.")} </p>
      </div>

      {/* Summary & Distribution */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <Card className="border-[#E5D7C4] shadow-xs">
          <CardContent className="p-6 flex flex-col justify-center items-center text-center">
            <p className="text-xs font-semibold uppercase text-muted-foreground">{t("Overall Store Rating")}</p>
            <div className="mt-2 flex items-baseline gap-2">
              <span className="text-4xl font-extrabold text-[#354024]">
                {summary.totalReviews > 0 ? summary.averageRating.toFixed(2) : "—"}
              </span>
              <span className="text-sm text-muted-foreground">/ 5.0</span>
            </div>
            <div className="mt-2 flex items-center gap-1">
              {[1, 2, 3, 4, 5].map((star) => (
                <Star
                  key={star}
                  className={`h-4 w-4 ${
                    star <= Math.round(summary.averageRating)
                      ? "text-amber-500 fill-amber-500"
                      : "text-stone-300"
                  }`}
                />
              ))}
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              {summary.totalReviews} {t("review(s) across")} {summary.reviewedProductsCount} {t("product(s)")} </p>
          </CardContent>
        </Card>

        <Card className="border-[#E5D7C4] shadow-xs lg:col-span-2">
          <CardHeader className="pb-2">
            <CardTitle className="text-sm font-bold text-[#354024]">{t("Star Rating Breakdown")}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {[5, 4, 3, 2, 1].map((star) => {
              const count = summary.distribution[star] || 0
              const pct = summary.totalReviews > 0 ? Math.round((count / summary.totalReviews) * 100) : 0
              return (
                <div key={star} className="flex items-center gap-3 text-xs">
                  <span className="w-12 font-semibold text-[#354024]">{star}  {t("Star")}</span>
                  <div className="flex-1 h-2.5 rounded-full bg-[#E5D7C4]/40 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#6B8E23]"
                      style={{ width: `${pct}%` }}
                    />
                  </div>
                  <span className="w-16 text-right font-mono text-muted-foreground">
                    {count} ({pct}%)
                  </span>
                </div>
              )
            })}
          </CardContent>
        </Card>
      </div>

      {/* Reviews Feed */}
      <Card className="border-[#E5D7C4] shadow-xs">
        <CardHeader className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <CardTitle className="text-base font-bold text-[#354024]">{t("Verified Buyer Feedback")}</CardTitle>
            <CardDescription className="text-xs flex items-center gap-1 mt-0.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#6B8E23]" />
              {t("Reviews are strictly limited to customers with delivered orders.")} </CardDescription>
          </div>

          <div className="flex flex-wrap gap-2">
            <Select value={productFilter} onValueChange={setProductFilter}>
              <SelectTrigger className="h-9 w-48 text-xs">
                <SelectValue placeholder={t("Filter by product")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("All Products")}</SelectItem>
                {(data?.productStats || []).map((ps) => (
                  <SelectItem key={ps.productId} value={String(ps.productId)}>
                    {ps.productName} ({ps.reviewCount})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>

            <Select value={ratingFilter} onValueChange={setRatingFilter}>
              <SelectTrigger className="h-9 w-36 text-xs">
                <SelectValue placeholder={t("Rating")} />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="ALL">{t("All Ratings")}</SelectItem>
                <SelectItem value="5">{t("5 Stars")}</SelectItem>
                <SelectItem value="4">{t("4 Stars")}</SelectItem>
                <SelectItem value="3">{t("3 Stars")}</SelectItem>
                <SelectItem value="2">{t("2 Stars")}</SelectItem>
                <SelectItem value="1">{t("1 Star")}</SelectItem>
              </SelectContent>
            </Select>
          </div>
        </CardHeader>

        <CardContent>
          {filteredReviews.length === 0 ? (
            <div className="py-12 text-center border border-dashed border-[#E5D7C4] rounded-xl">
              <MessageSquare className="mx-auto h-9 w-9 text-muted-foreground/50 mb-2" />
              <p className="text-sm font-semibold text-[#354024]">{t("No reviews yet")}</p>
              <p className="text-xs text-muted-foreground mt-1">
                {t("Verified customers can leave product reviews once their order reaches Delivered status.")} </p>
            </div>
          ) : (
            <div className="space-y-3">
              {filteredReviews.map((rev) => (
                <div
                  key={rev.id}
                  className="rounded-xl border border-[#E5D7C4]/80 bg-white p-4 text-xs space-y-2"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <span className="font-bold text-sm text-[#354024]">{rev.reviewerName}</span>
                      <span className="rounded bg-[#E5D7C4]/50 px-2 py-0.5 text-[11px] font-medium text-[#354024]">
                        {rev.product.name}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star
                            key={s}
                            className={`h-3.5 w-3.5 ${
                              s <= rev.rating ? "text-amber-500 fill-amber-500" : "text-stone-300"
                            }`}
                          />
                        ))}
                      </span>
                      <span className="text-muted-foreground">
                        {new Date(rev.createdAt).toLocaleDateString(locale, {
                          day: "2-digit",
                          month: "short",
                          year: "numeric",
                        })}
                      </span>
                    </div>
                  </div>
                  {rev.comment && <p className="text-sm text-foreground">{rev.comment}</p>}
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  )
}
