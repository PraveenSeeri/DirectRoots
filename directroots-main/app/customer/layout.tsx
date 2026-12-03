"use client"

import React from "react"
import { CustomerShell } from "@/components/customer-shell"
import { useLanguage } from "@/lib/LanguageContext"

export default function CustomerLayout({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage()
  return <CustomerShell>{children}</CustomerShell>
}
