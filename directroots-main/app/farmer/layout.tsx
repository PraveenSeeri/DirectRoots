"use client"

import React from "react"
import { FarmerShell } from "@/components/farmer-shell"
import { useLanguage } from "@/lib/LanguageContext"

export default function FarmerLayout({ children }: { children: React.ReactNode }) {
  const { t } = useLanguage()
  return <FarmerShell>{children}</FarmerShell>
}
