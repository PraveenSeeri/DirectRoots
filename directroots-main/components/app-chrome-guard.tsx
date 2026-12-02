"use client"

import React from "react"
import { usePathname } from "next/navigation"
import { useSession } from "next-auth/react"

interface AppChromeGuardProps {
  header: React.ReactNode
  footer: React.ReactNode
  children: React.ReactNode
}

export function AppChromeGuard({ header, footer, children }: AppChromeGuardProps) {
  const pathname = usePathname()
  const { data: session, status } = useSession()

  const isFarmerRoute = pathname === "/farmer" || pathname?.startsWith("/farmer/")
  const isCustomerRoute = pathname === "/customer" || pathname?.startsWith("/customer/")
  const isSeller =
    session?.user?.role === "FARMER" ||
    session?.user?.role === "ARTISAN" ||
    session?.user?.role === "ADMIN"

  // Inside /farmer* (for sellers) or /customer* (for authenticated customer hub),
  // render the role-dedicated workspace shell without duplicate public header/footer.
  const hideCustomerChrome =
    (isFarmerRoute && (status === "loading" || (status === "authenticated" && isSeller))) ||
    (isCustomerRoute && (status === "loading" || (status === "authenticated" && session?.user?.role === "CUSTOMER")))

  return (
    <div className="flex min-h-screen flex-col">
      {!hideCustomerChrome && header}
      <main className="flex-1">{children}</main>
      {!hideCustomerChrome && footer}
    </div>
  )
}
