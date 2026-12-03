"use client"

import Link from 'next/link'
import { Sprout, Home, ShoppingBag } from 'lucide-react'
import { useLanguage } from '@/lib/LanguageContext'

export default function NotFound() {
  const { t } = useLanguage()
  return (
    <div className="min-h-[65vh] flex items-center justify-center px-4 py-16">
      <div className="max-w-md w-full bg-card rounded-2xl border border-border p-8 text-center shadow-lg">
        <div className="w-14 h-14 bg-emerald-100 dark:bg-emerald-950/40 text-emerald-600 rounded-full flex items-center justify-center mx-auto mb-5">
          <Sprout className="w-7 h-7" />
        </div>
        <h1 className="text-4xl font-extrabold tracking-tight mb-2">404</h1>
        <h2 className="text-lg font-semibold mb-2">{t("Page Not Found")}</h2>
        <p className="text-sm text-muted-foreground mb-6">
          {t("The produce or page you are looking for does not exist or has been moved to another location.")}
        </p>
        <div className="flex flex-col sm:flex-row gap-3 justify-center">
          <Link
            href="/marketplace"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-primary text-primary-foreground font-medium text-sm hover:opacity-90 transition-opacity"
          >
            <ShoppingBag className="w-4 h-4" /> {t("Browse Marketplace")}
          </Link>
          <Link
            href="/"
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl border border-border font-medium text-sm hover:bg-muted transition-colors"
          >
            <Home className="w-4 h-4" /> {t("Return Home")}
          </Link>
        </div>
      </div>
    </div>
  )
}
