"use client"

import CustomerDashboardPage from "../page"
import { useLanguage } from "@/lib/LanguageContext"

export default function CustomerDedicatedDashboardPage() {
  const { t } = useLanguage()
  return <CustomerDashboardPage />
}
