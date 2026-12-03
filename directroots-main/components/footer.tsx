"use client"

import Link from "next/link"
import { Leaf } from "lucide-react"
import { useLanguage } from "@/lib/LanguageContext"

export function Footer() {
  const { t } = useLanguage()

  return (
    <footer className="border-t border-[#6B8E23] bg-[#354024] text-[#E5D7C4]">
      <div className="mx-auto max-w-7xl px-4 py-12 lg:px-8">
        <div className="grid gap-8 md:grid-cols-3">
          {/* Brand */}
          <div className="space-y-4">
            <Link href="/" className="flex items-center gap-2">
              <div className="flex h-10 w-10 items-center justify-center rounded-full bg-[#E5D7C4]">
                <Leaf className="h-5 w-5 text-[#354024]" />
              </div>
              <span className="text-xl font-bold text-[#E5D7C4]">{t("DirectRoots")}</span>
            </Link>
            <p className="text-sm text-[#E5D7C4]/70">
              {t("Connecting local farmers directly with your table. Fresh, sustainable, and community-driven.")}
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="mb-4 font-semibold text-[#E5D7C4]">{t("Quick Links")}</h3>
            <ul className="space-y-2 text-sm text-[#E5D7C4]/70">
              <li>
                <Link href="/marketplace" className="hover:text-white transition-colors">
                  {t("Browse Products")}
                </Link>
              </li>
              <li>
                <Link href="/register" className="hover:text-white transition-colors">
                  {t("Become a Seller")}
                </Link>
              </li>
              <li>
                <Link href="/orders" className="hover:text-white transition-colors">
                  {t("Track Orders")}
                </Link>
              </li>
              <li>
                <Link href="/#about" className="hover:text-white transition-colors">
                  {t("About Us")}
                </Link>
              </li>
            </ul>
          </div>

          {/* Support */}
          <div>
            <h3 className="mb-4 font-semibold text-[#E5D7C4]">{t("Support")}</h3>
            <ul className="space-y-2 text-sm text-[#E5D7C4]/70">
              <li>
                <Link href="/#about" className="hover:text-white transition-colors">
                  {t("Help Center")}
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-white transition-colors">
                  {t("Delivery Info")}
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-white transition-colors">
                  {t("Return Policy")}
                </Link>
              </li>
              <li>
                <Link href="/#features" className="hover:text-white transition-colors">
                  {t("FAQs")}
                </Link>
              </li>
            </ul>
          </div>

        </div>

        <div className="mt-12 border-t border-[#E5D7C4]/20 pt-8 text-center text-sm text-[#E5D7C4]/70">
          <p>© {new Date().getFullYear()} DirectRoots. {t("All rights reserved.")}</p>
        </div>
      </div>
    </footer>
  )
}
