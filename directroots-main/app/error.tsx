'use client'

import { useEffect } from 'react'
import Link from 'next/link'
import { AlertCircle, RefreshCw, Home } from 'lucide-react'
import { useLanguage } from "@/lib/LanguageContext"

export default function GlobalErrorBoundary({
  error,
  reset,
}: {
  error: Error & { digest?: string }
  reset: () => void
}) {
  const { t } = useLanguage()
  useEffect(() => {
    // Structured error logging
    console.error('[DirectRoots Global Error Boundary]', error)
  }, [error])

  return (
    <div className="min-h-[60vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-card rounded-2xl border border-border p-8 text-center shadow-lg">
        <div className="w-14 h-14 bg-red-100 dark:bg-red-950/40 text-red-600 rounded-full flex items-center justify-center mx-auto mb-5">
          <AlertCircle className="w-7 h-7" />
        </div>
        <h2 className="text-xl font-bold tracking-tight mb-2">{t("Something went wrong")}</h2>
        <p className="text-sm text-muted-foreground mb-6">
          {t("An unexpected error occurred while processing your request. Please try refreshing or return to the marketplace.")} </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <button
            onClick={() => reset()}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:opacity-90 transition-opacity"
          >
            <RefreshCw className="w-4 h-4" /> {t("Try again")} </button>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border font-medium text-sm hover:bg-muted transition-colors"
          >
            <Home className="w-4 h-4" /> {t("Return home")} </Link>
        </div>
      </div>
    </div>
  )
}
