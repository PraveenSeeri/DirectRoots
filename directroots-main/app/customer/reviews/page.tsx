"use client"

import { useState } from "react"
import Link from "next/link"
import useSWR from "swr"
import { Star, Trash2, Edit3, Loader2, AlertCircle, MessageSquare } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "sonner"
import { useLanguage } from "@/lib/LanguageContext"

interface ReviewsPayload {
  reviews: Array<{
    id: number
    productId: number
    orderId: number | null
    rating: number
    comment: string | null
    createdAt: string
    updatedAt: string
    product: {
      id: number
      name: string
      category: string
      price: number
      unit: string
      farmerName: string
    }
  }>
  eligibleProducts: Array<{
    productId: number
    orderId: number
    deliveredAt: string
    name: string
    category: string
    farmerName: string
  }>
}

const fetcher = (url: string) =>
  fetch(url).then((r) => {
    if (!r.ok) throw new Error("Failed to load reviews")
    return r.json()
  })

export default function CustomerReviewsPage() {
  const { t, locale } = useLanguage()
  const { data, error, isLoading, mutate } = useSWR<ReviewsPayload>("/api/customer/reviews", fetcher)
  const [newReviewTarget, setNewReviewTarget] = useState<ReviewsPayload["eligibleProducts"][number] | null>(null)
  const [editTarget, setEditTarget] = useState<ReviewsPayload["reviews"][number] | null>(null)
  const [rating, setRating] = useState(5)
  const [comment, setComment] = useState("")
  const [submitting, setSubmitting] = useState(false)

  const submitNewReview = async () => {
    if (!newReviewTarget || submitting) return
    setSubmitting(true)
    try {
      const res = await fetch(`/api/products/${newReviewTarget.productId}/reviews`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ rating, comment }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not submit review.")
      toast.success(t("Verified review published."))
      setNewReviewTarget(null)
      setComment("")
      setRating(5)
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to publish review.")
    } finally {
      setSubmitting(false)
    }
  }

  const submitEditReview = async () => {
    if (!editTarget || submitting) return
    setSubmitting(true)
    try {
      const res = await fetch("/api/customer/reviews", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reviewId: editTarget.id, rating, comment }),
      })
      const payload = await res.json()
      if (!res.ok) throw new Error(payload.error || "Could not update review.")
      toast.success(t("Review updated."))
      setEditTarget(null)
      await mutate()
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Failed to update review.")
    } finally {
      setSubmitting(false)
    }
  }

  const deleteReview = async (reviewId: number) => {
    try {
      const res = await fetch(`/api/customer/reviews?id=${reviewId}`, { method: "DELETE" })
      if (!res.ok) throw new Error("Delete failed")
      toast.success(t("Review deleted."))
      await mutate()
    } catch {
      toast.error(t("Could not delete review."))
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-[#5e6b54]">
        <Loader2 className="h-5 w-5 animate-spin text-[#6B8E23]" />
        {t("Loading your reviews...")} </div>
    )
  }

  if (error || !data) {
    return (
      <Card className="border-rose-200 bg-white">
        <CardContent className="p-8 text-center space-y-3">
          <AlertCircle className="mx-auto h-8 w-8 text-rose-500" />
          <p className="font-semibold text-[#1D2816]">{t("Failed to load reviews")}</p>
          <Button onClick={() => mutate()} variant="outline">{t("Retry")}</Button>
        </CardContent>
      </Card>
    )
  }

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-bold text-[#1D2816]">{t("My Reviews & Ratings")}</h1>
        <p className="text-sm text-[#5e6b54]">
          {t("Only verified delivered purchases can be reviewed (one review per customer per product).")} </p>
      </div>

      {/* Eligible to Review */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#1D2816]">{t("Ready for Your Review (")}{data.eligibleProducts.length})</h2>
        {data.eligibleProducts.length === 0 ? (
          <Card className="border-dashed border-[#d7c6b0] bg-white">
            <CardContent className="p-6 text-sm text-[#5e6b54]">
              {t("Delivered items awaiting your feedback will appear here automatically after order delivery.")} </CardContent>
          </Card>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.eligibleProducts.map((item) => (
              <Card key={item.productId} className="border-[#E5D7C4] bg-white">
                <CardContent className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <Link
                      href={`/marketplace/${item.productId}`}
                      className="font-bold text-[#1D2816] hover:text-[#6B8E23] truncate block"
                    >
                      {item.name}
                    </Link>
                    <p className="text-xs text-[#5e6b54]">
                      {item.farmerName}  {t("· Order #")}{item.orderId}
                    </p>
                  </div>
                  <Button
                    size="sm"
                    onClick={() => {
                      setRating(5)
                      setComment("")
                      setNewReviewTarget(item)
                    }}
                    className="gap-1 bg-[#6B8E23] hover:bg-[#57751c] text-white shrink-0"
                  >
                    <Star className="h-3.5 w-3.5" />  {t("Rate")} </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Submitted Reviews */}
      <section className="space-y-3">
        <h2 className="text-lg font-bold text-[#1D2816]">{t("Your Published Reviews (")}{data.reviews.length})</h2>
        {data.reviews.length === 0 ? (
          <Card className="border-dashed border-[#d7c6b0] bg-white">
            <CardContent className="p-8 text-center space-y-2">
              <MessageSquare className="mx-auto h-8 w-8 text-[#6B8E23]" />
              <p className="text-sm text-[#5e6b54]">{t("You haven't submitted any product reviews yet.")}</p>
            </CardContent>
          </Card>
        ) : (
          <div className="space-y-3">
            {data.reviews.map((rev) => (
              <Card key={rev.id} className="border-[#E5D7C4] bg-white">
                <CardContent className="p-5 flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <Link
                        href={`/marketplace/${rev.productId}`}
                        className="font-bold text-[#1D2816] hover:text-[#6B8E23]"
                      >
                        {rev.product.name}
                      </Link>
                      <span className="inline-flex items-center gap-0.5 text-amber-500">
                        {[1, 2, 3, 4, 5].map((s) => (
                          <Star key={s} className={`h-3.5 w-3.5 ${s <= rev.rating ? "fill-amber-500" : "text-gray-300"}`} />
                        ))}
                      </span>
                    </div>
                    <p className="text-xs text-[#5e6b54]">
                      {rev.product.farmerName}  {t("· Updated")} {new Date(rev.updatedAt).toLocaleDateString(locale)}
                    </p>
                    {rev.comment && <p className="text-sm text-[#1D2816] pt-1">{rev.comment}</p>}
                  </div>
                  <div className="flex gap-2 shrink-0">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => {
                        setRating(rev.rating)
                        setComment(rev.comment || "")
                        setEditTarget(rev)
                      }}
                      className="gap-1 border-[#E5D7C4]"
                    >
                      <Edit3 className="h-3.5 w-3.5" />  {t("Edit")} </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => deleteReview(rev.id)}
                      className="gap-1 border-rose-200 text-rose-700 hover:bg-rose-50"
                    >
                      <Trash2 className="h-3.5 w-3.5" />  {t("Delete")} </Button>
                  </div>
                </CardContent>
              </Card>
            ))}
          </div>
        )}
      </section>

      {/* Review Modal (Create or Edit) */}
      <Dialog
        open={Boolean(newReviewTarget || editTarget)}
        onOpenChange={(open) => {
          if (!open) {
            setNewReviewTarget(null)
            setEditTarget(null)
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {editTarget ? `Edit Review — ${editTarget.product.name}` : `Review ${newReviewTarget?.name}`}
            </DialogTitle>
            <DialogDescription>{t("Share honest feedback about freshness, packaging, and farm quality.")}</DialogDescription>
          </DialogHeader>

          <div className="space-y-4 py-2">
            <div className="space-y-1.5">
              <p className="text-xs font-semibold text-[#354024]">{t("Star Rating")}</p>
              <div className="flex gap-2">
                {[1, 2, 3, 4, 5].map((star) => (
                  <button
                    key={star}
                    type="button"
                    aria-label={`Rate ${star} stars`}
                    onClick={() => setRating(star)}
                    className="p-1"
                  >
                    <Star
                      className={`h-7 w-7 transition-colors ${
                        star <= rating ? "fill-amber-500 text-amber-500" : "text-gray-300"
                      }`}
                    />
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="review-comment" className="text-xs font-semibold text-[#354024]">
                {t("Review Comment (optional)")} </label>
              <Textarea
                id="review-comment"
                rows={3}
                maxLength={1000}
                value={comment}
                onChange={(e) => setComment(e.target.value)}
                placeholder={t("How was the quality and delivery experience?")}
              />
            </div>
          </div>

          <DialogFooter>
            <Button
              variant="outline"
              onClick={() => {
                setNewReviewTarget(null)
                setEditTarget(null)
              }}
            >
              {t("Cancel")} </Button>
            <Button
              disabled={submitting}
              onClick={editTarget ? submitEditReview : submitNewReview}
              className="gap-2 bg-[#6B8E23] hover:bg-[#57751c] text-white"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              {editTarget ? t("Save Changes") : t("Publish Review")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  )
}
