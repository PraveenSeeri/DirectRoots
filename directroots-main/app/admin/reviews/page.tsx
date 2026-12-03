"use client"

// app/admin/reviews/page.tsx
"use client"

import { useState } from "react"
import useSWR, { mutate } from "swr"
import Image from "next/image"
import Link from "next/link"
import {
  MessageSquare,
  AlertTriangle,
  CheckCircle2,
  Archive,
  Star,
  Loader2,
  EyeOff,
  Clock,
  ShieldAlert,
  ChevronDown,
  ChevronUp,
} from "lucide-react"
import { Card, CardContent } from "@/components/ui/card"
import { Button } from "@/components/ui/button"
import { toast } from "sonner"
import { cn } from "@/lib/utils"
import { useLanguage } from "@/lib/LanguageContext"

const fetcher = (url: string) => fetch(url).then((r) => r.json())

interface AdminReport {
  id: number
  reporterName: string
  reporterEmail: string
  reason: string
  status: "PENDING" | "DISMISSED" | "RESOLVED"
  createdAt: string
}

interface AdminReportedReview {
  id: number
  productId: number
  productName: string
  productImage: string | null
  category: string
  reviewerId: number | null
  reviewerName: string
  reviewerEmail: string
  rating: number
  comment: string | null
  isArchived: boolean
  createdAt: string
  updatedAt: string
  pendingReportsCount: number
  totalReportsCount: number
  reportsSummary: {
    pending: number
    dismissed: number
    resolved: number
  }
  reports: AdminReport[]
}

const statusBadgeClasses: Record<string, string> = {
  PENDING: "bg-amber-100 text-amber-800 border-amber-300",
  DISMISSED: "bg-gray-100 text-gray-700 border-gray-300",
  RESOLVED: "bg-emerald-100 text-emerald-800 border-emerald-300",
}

export default function AdminReviewsModerationPage() {
  const { t } = useLanguage()
  const { data: reviews, isLoading } = useSWR<AdminReportedReview[]>(
    "/api/admin/reviews",
    fetcher
  )
  const [filter, setFilter] = useState<string>("ALL")
  const [processingId, setProcessingId] = useState<number | null>(null)
  const [expandedReports, setExpandedReports] = useState<Record<number, boolean>>({})

  const toggleExpand = (id: number) => {
    setExpandedReports((prev) => ({ ...prev, [id]: !prev[id] }))
  }

  const handleModeration = async (reviewId: number, action: "DISMISS" | "ARCHIVE") => {
    setProcessingId(reviewId)
    try {
      const res = await fetch(`/api/admin/reviews/${reviewId}`, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action }),
      })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error || "Failed to process moderation action")

      toast.success(data.message)
      mutate("/api/admin/reviews")
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Moderation action failed"
      toast.error(msg)
    } finally {
      setProcessingId(null)
    }
  }

  const reviewList = Array.isArray(reviews) ? reviews : []

  const pendingTotal = reviewList.reduce((sum, r) => sum + r.pendingReportsCount, 0)
  const archivedTotal = reviewList.filter((r) => r.isArchived).length
  const totalReported = reviewList.length

  const filteredReviews = reviewList.filter((r) => {
    if (filter === "PENDING") return r.pendingReportsCount > 0
    if (filter === "RESOLVED") return r.isArchived || r.reportsSummary.resolved > 0
    if (filter === "DISMISSED") return r.reportsSummary.dismissed > 0 && r.pendingReportsCount === 0
    return true
  })

  return (
    <div className="p-8 max-w-7xl mx-auto space-y-8">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight flex items-center gap-2">
            <ShieldAlert className="h-6 w-6 text-[#6B8E23]" />
            {t("Customer Reviews Moderation")} </h1>
          <p className="text-sm text-gray-500 mt-1">
            {t("Review reported customer comments, resolve community guideline violations, and preserve marketplace authenticity.")} </p>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Card className="border-amber-200 bg-amber-50/50">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <AlertTriangle className="h-6 w-6" />
            </div>
            <div>
              <p className="text-2xl font-bold text-amber-900">{pendingTotal}</p>
              <p className="text-xs font-medium text-amber-700">{t("Pending User Reports")}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-gray-200">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-gray-100 text-gray-700">
              <MessageSquare className="h-6 w-6" />
            </div>
            <div>
              <p className="text-2xl font-bold text-gray-900">{totalReported}</p>
              <p className="text-xs font-medium text-gray-500">{t("Total Flagged Reviews")}</p>
            </div>
          </CardContent>
        </Card>

        <Card className="border-red-200 bg-red-50/40">
          <CardContent className="p-4 flex items-center gap-4">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-red-100 text-red-700">
              <EyeOff className="h-6 w-6" />
            </div>
            <div>
              <p className="text-2xl font-bold text-red-900">{archivedTotal}</p>
              <p className="text-xs font-medium text-red-700">{t("Archived / Hidden Reviews")}</p>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filter Tabs */}
      <div className="flex items-center gap-2 border-b border-gray-200 pb-2">
        {["ALL", "PENDING", "RESOLVED", "DISMISSED"].map((statusKey) => (
          <button
            key={statusKey}
            onClick={() => setFilter(statusKey)}
            className={cn(
              "rounded-lg px-3.5 py-1.5 text-xs font-medium transition-colors",
              filter === statusKey
                ? "bg-[#6B8E23] text-white shadow-sm"
                : "text-gray-600 hover:bg-gray-100"
            )}
          >
            {t(statusKey === "ALL" ? "All Reviews" : statusKey.charAt(0) + statusKey.slice(1).toLowerCase())}
          </button>
        ))}
      </div>

      {/* Moderation Feed */}
      {isLoading ? (
        <div className="flex min-h-[300px] items-center justify-center">
          <div className="flex flex-col items-center gap-2">
            <Loader2 className="h-8 w-8 animate-spin text-[#6B8E23]" />
            <p className="text-xs text-gray-500">{t("Loading flagged reviews...")}</p>
          </div>
        </div>
      ) : filteredReviews.length === 0 ? (
        <div className="flex min-h-[250px] flex-col items-center justify-center rounded-xl border border-dashed border-gray-300 bg-white p-8 text-center">
          <CheckCircle2 className="h-10 w-10 text-emerald-500 mb-2" />
          <h3 className="text-base font-semibold text-gray-900">{t("All Clear! No Flagged Reviews")}</h3>
          <p className="text-xs text-gray-500 max-w-sm mt-1">
            {t("There are no customer reviews currently flagged under this filter. All community moderation queues are up to date.")} </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReviews.map((r) => {
            const isBusy = processingId === r.id
            const isExpanded = Boolean(expandedReports[r.id])

            return (
              <Card
                key={r.id}
                className={cn(
                  "border bg-white transition-all shadow-sm",
                  r.isArchived
                    ? "border-gray-200 opacity-75 bg-gray-50/50"
                    : r.pendingReportsCount > 0
                    ? "border-amber-300 ring-1 ring-amber-200"
                    : "border-gray-200"
                )}
              >
                <CardContent className="p-6 space-y-4">
                  {/* Top Bar: Product info + Status badge */}
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-gray-100 pb-3">
                    <div className="flex items-center gap-3">
                      {r.productImage && (
                        <div className="relative h-10 w-10 overflow-hidden rounded-md border border-gray-200 bg-gray-50 shrink-0">
                          <Image
                            src={r.productImage}
                            alt={r.productName}
                            fill
                            sizes="40px"
                            className="object-cover"
                          />
                        </div>
                      )}
                      <div>
                        <Link
                          href={`/marketplace/${r.productId}`}
                          target="_blank"
                          className="font-semibold text-sm text-gray-900 hover:text-[#6B8E23] transition-colors"
                        >
                          {r.productName}
                        </Link>
                        <p className="text-xs text-gray-500">{r.category}</p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2">
                      {r.isArchived ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800 border border-red-200">
                          <EyeOff className="h-3 w-3" />
                           {t("Archived (Hidden)")} </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-800 border border-emerald-200">
                          <CheckCircle2 className="h-3 w-3" />
                           {t("Published")} </span>
                      )}

                      {r.pendingReportsCount > 0 && (
                        <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800 border border-amber-300">
                          <AlertTriangle className="h-3 w-3" />
                          {r.pendingReportsCount} {r.pendingReportsCount === 1 ? t("Pending Report") : t("Pending Reports")}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Review Content */}
                  <div className="bg-[#fafbf8] rounded-lg p-4 border border-[#e5eadf]">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-sm text-gray-900">{r.reviewerName}</span>
                        <span className="text-xs text-gray-400">({r.reviewerEmail})</span>
                      </div>
                      <div className="flex items-center gap-1">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star
                            key={star}
                            className={cn(
                              "h-4 w-4",
                              r.rating >= star ? "fill-amber-400 text-amber-400" : "text-gray-200"
                            )}
                          />
                        ))}
                      </div>
                    </div>

                    <p className="text-sm text-gray-800 whitespace-pre-line leading-relaxed">
                      {r.comment || <em className="text-gray-400">{t("No written comment provided.")}</em>}
                    </p>

                    <p className="mt-2 text-[11px] text-gray-400">
                       {t("Reviewed on")} {new Date(r.createdAt).toLocaleString()}
                    </p>
                  </div>

                  {/* Reports Accordion */}
                  <div className="border border-gray-200 rounded-lg overflow-hidden">
                    <button
                      type="button"
                      onClick={() => toggleExpand(r.id)}
                      className="w-full flex items-center justify-between px-4 py-2.5 bg-gray-50 hover:bg-gray-100 transition-colors text-left"
                    >
                      <div className="flex items-center gap-2 text-xs font-semibold text-gray-700">
                        <AlertTriangle className="h-3.5 w-3.5 text-amber-600" />
                        <span>{t("User Reports (")}{r.totalReportsCount})</span>
                      </div>
                      {isExpanded ? (
                        <ChevronUp className="h-4 w-4 text-gray-400" />
                      ) : (
                        <ChevronDown className="h-4 w-4 text-gray-400" />
                      )}
                    </button>

                    {isExpanded && (
                      <div className="p-4 space-y-3 bg-white divide-y divide-gray-100">
                        {r.reports.map((rep) => (
                          <div key={rep.id} className="pt-3 first:pt-0">
                            <div className="flex items-center justify-between gap-2 mb-1">
                              <span className="text-xs font-medium text-gray-900">
                                {rep.reporterName} <span className="text-gray-400 font-normal">({rep.reporterEmail})</span>
                              </span>
                              <span
                                className={cn(
                                  "rounded px-2 py-0.5 text-[10px] font-semibold border",
                                  statusBadgeClasses[rep.status]
                                )}
                              >
                                {rep.status}
                              </span>
                            </div>
                            <p className="text-xs text-gray-600 italic">&ldquo;{rep.reason}&rdquo;</p>
                            <p className="text-[10px] text-gray-400 mt-1 flex items-center gap-1">
                              <Clock className="h-3 w-3" />
                              {new Date(rep.createdAt).toLocaleString()}
                            </p>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {/* Moderation Action Buttons */}
                  <div className="flex items-center justify-end gap-3 pt-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleModeration(r.id, "DISMISS")}
                      disabled={isBusy || r.pendingReportsCount === 0}
                      className="border-gray-300 text-gray-700 hover:bg-gray-100 gap-1.5"
                    >
                      {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                      <CheckCircle2 className="h-4 w-4 text-emerald-600" />
                       {t("Dismiss Reports")} </Button>

                    {!r.isArchived && (
                      <Button
                        size="sm"
                        variant="destructive"
                        onClick={() => handleModeration(r.id, "ARCHIVE")}
                        disabled={isBusy}
                        className="gap-1.5"
                      >
                        {isBusy && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                        <Archive className="h-4 w-4" />
                         {t("Archive & Hide Review")} </Button>
                    )}
                  </div>
                </CardContent>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
