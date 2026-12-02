"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"
import { ShoppingCart, Menu, X, Leaf, User, LogOut, Heart } from "lucide-react"
import { useState } from "react"
import { useSession, signOut } from "next-auth/react"
import { Button } from "@/components/ui/button"
import { useCart } from "@/lib/cart-context"
import { useLanguage } from "@/lib/LanguageContext"
import { cn } from "@/lib/utils"

export function Header() {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false)
  const [dropdownOpen, setDropdownOpen] = useState(false)
  const pathname = usePathname()
  const { items } = useCart()
  const { data: session } = useSession()
  const { language, setLanguage, t } = useLanguage()

  const cartItemCount = items.reduce((sum, item) => sum + item.quantity, 0)

  const navigation = [
    { name: t("Home"), href: "/" },
    { name: t("Marketplace"), href: "/marketplace" },
    { name: "Innovation Studio", href: "/innovation" },
    ...(session?.user?.role === "CUSTOMER"
      ? [{ name: t("Customer Hub"), href: "/customer/dashboard" }]
      : []),
    ...(session?.user?.role === "FARMER" || session?.user?.role === "ARTISAN"
      ? [{ name: session.user.role === "ARTISAN" ? t("Artisan Dashboard") : t("Farmer Dashboard"), href: "/farmer" }]
      : []),
    ...(session?.user?.role === "ADMIN"
      ? [{ name: "🛡️ Admin Dashboard", href: "/admin" }]
      : []),
    ...(!session
      ? [{ name: t("Orders"), href: "/orders" }]
      : []),
  ]

  return (
    <header className="sticky top-0 z-50 w-full border-b border-[#dce5d9] bg-white text-[#193b2b] shadow-sm">
      <nav className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 lg:px-8">
        {/* Logo */}
        <div className="flex items-center gap-2">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#eaf3e9]">
              <Leaf className="h-5 w-5 text-[#1e6a4b]" />
            </div>
            <span className="text-xl font-bold text-[#193b2b]">DirectRoots</span>
          </Link>
        </div>

        {/* Desktop navigation */}
        <div className="hidden lg:flex lg:items-center lg:gap-6 xl:gap-8">
          {navigation.map((item) => (
            <Link
              key={item.name}
              href={item.href}
              className={cn(
                "text-sm font-medium transition-colors hover:text-[#1e6a4b]",
                pathname === item.href ? "text-[#1e6a4b]" : "text-[#5e7064]"
              )}
            >
              {item.name}
            </Link>
          ))}
        </div>

        {/* Right side */}
        <div className="flex items-center gap-4">
          
          {/* Language Toggle for All Users */}
          <div className="hidden lg:flex items-center text-xs font-medium border border-[#dce5d9] rounded-md overflow-hidden">
            <button
              onClick={() => setLanguage("en")}
              className={cn(
                "px-2 py-1 transition-colors",
                language === "en" ? "bg-[#1e6a4b] text-white" : "text-[#5e7064] hover:bg-[#f2f6ef]"
              )}
            >
              EN
            </button>
            <button
              onClick={() => setLanguage("kn")}
              className={cn(
                "px-2 py-1 transition-colors",
                language === "kn" ? "bg-[#1e6a4b] text-white" : "text-[#5e7064] hover:bg-[#f2f6ef]"
              )}
            >
              ಕನ್ನಡ
            </button>
          </div>

          <Link href="/wishlist" className="relative text-[#1e6a4b]">
            <Button variant="ghost" size="icon" title="My Wishlist" className="relative hover:bg-[#f2f6ef] hover:text-[#1e6a4b]">
              <Heart className="h-5 w-5" />
            </Button>
          </Link>

          <Link href="/cart" className="relative text-[#1e6a4b]">
            <Button variant="ghost" size="icon" className="relative hover:bg-[#f2f6ef] hover:text-[#1e6a4b]">
              <ShoppingCart className="h-5 w-5" />
              {cartItemCount > 0 && (
                <span className="absolute -right-1 -top-1 flex h-5 w-5 items-center justify-center rounded-full bg-primary text-xs font-bold text-primary-foreground">
                  {cartItemCount}
                </span>
              )}
            </Button>
          </Link>

          {/* Auth section */}
          {session ? (
            <div className="relative hidden lg:block">
              <Button
                variant="ghost"
                className="flex items-center gap-2 hover:bg-[#f2f6ef] hover:text-[#1e6a4b]"
                onClick={() => setDropdownOpen(!dropdownOpen)}
              >
                <div className="flex h-8 w-8 items-center justify-center rounded-full bg-[#eaf3e9]">
                  <User className="h-4 w-4 text-[#1e6a4b]" />
                </div>
                <div className="text-left text-[#193b2b]">
                  <p className="text-sm font-medium leading-none">{session.user.name}</p>
                  <p className="text-xs text-[#718074] capitalize">
                    {session.user.role?.toLowerCase()}
                  </p>
                </div>
              </Button>

              {/* Strict Role-Specific Dropdown */}
              {dropdownOpen && (
                <div className="absolute right-0 mt-2 w-52 rounded-lg border border-[#6B8E23] bg-background text-foreground shadow-lg z-50">
                  <div className="p-2 space-y-0.5">
                    {/* CUSTOMER Role Dropdown */}
                    {session.user.role === "CUSTOMER" && (
                      <>
                        <Link
                          href="/customer/dashboard"
                          className="block rounded-md px-3 py-1.5 text-sm font-semibold text-[#1e6a4b] hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("Dashboard")}
                        </Link>
                        <Link
                          href="/customer/profile"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("My Profile")}
                        </Link>
                        <Link
                          href="/customer/orders"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("My Orders")}
                        </Link>
                        <Link
                          href="/customer/wishlist"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("My Wishlist")}
                        </Link>
                        <Link
                          href="/customer/addresses"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("My Addresses")}
                        </Link>
                        <Link
                          href="/customer/security"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("Settings")}
                        </Link>
                        <Link
                          href="/customer/become-farmer"
                          className="block rounded-md px-3 py-1.5 text-sm text-[#1e6a4b] font-medium hover:bg-[#eaf3e9]/60"
                          onClick={() => setDropdownOpen(false)}
                        >
                          🌱 {t("Become a Farmer")}
                        </Link>
                      </>
                    )}

                    {/* FARMER / ARTISAN Role Dropdown */}
                    {(session.user.role === "FARMER" || session.user.role === "ARTISAN") && (
                      <>
                        <Link
                          href="/farmer"
                          className="block rounded-md px-3 py-1.5 text-sm font-semibold text-[#1e6a4b] hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {session.user.role === "ARTISAN" ? t("Artisan Dashboard") : t("Farmer Dashboard")}
                        </Link>
                        <Link
                          href="/farmer/products"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("My Products")}
                        </Link>
                        <Link
                          href="/farmer/pricing"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("Fix Product Rate")}
                        </Link>
                        <Link
                          href="/farmer/orders"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("Orders")}
                        </Link>
                        <Link
                          href="/farmer/earnings"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("Earnings")}
                        </Link>
                        <Link
                          href="/profile"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          {t("My Profile")}
                        </Link>
                      </>
                    )}

                    {/* ADMIN Role Dropdown */}
                    {session.user.role === "ADMIN" && (
                      <>
                        <Link
                          href="/admin"
                          className="block rounded-md px-3 py-1.5 text-sm font-semibold text-emerald-600 hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          🛡️ Admin Dashboard
                        </Link>
                        <Link
                          href="/admin/orders"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          Admin Orders
                        </Link>
                        <Link
                          href="/admin/products"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          Admin Products
                        </Link>
                        <Link
                          href="/admin/users"
                          className="block rounded-md px-3 py-1.5 text-sm hover:bg-muted"
                          onClick={() => setDropdownOpen(false)}
                        >
                          Admin Users
                        </Link>
                      </>
                    )}

                    <div className="border-t border-border pt-1 mt-1">
                      <button
                        onClick={() => signOut({ callbackUrl: "/login" })}
                        className="flex w-full items-center gap-2 rounded-md px-3 py-1.5 text-sm text-destructive hover:bg-muted"
                      >
                        <LogOut className="h-4 w-4" />
                        {t("Logout")}
                      </button>
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <Link href="/login" className="hidden lg:block text-[#1e6a4b]">
              <Button variant="ghost" className="gap-2 hover:bg-[#f2f6ef] hover:text-[#1e6a4b]">
                <User className="h-4 w-4" />
                {t("Sign in")}
              </Button>
            </Link>
          )}

          {/* Mobile menu button */}
          <Button
            variant="ghost"
            size="icon"
            className="lg:hidden text-[#1e6a4b] hover:bg-[#f2f6ef] hover:text-[#1e6a4b]"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          >
            {mobileMenuOpen ? <X className="h-6 w-6" /> : <Menu className="h-6 w-6" />}
          </Button>
        </div>
      </nav>

      {/* Mobile menu */}
      {mobileMenuOpen && (
        <div className="border-t border-[#dce5d9] bg-white lg:hidden">
          <div className="space-y-1 px-4 py-4">
            {navigation.map((item) => (
              <Link
                key={item.name}
                href={item.href}
                className={cn(
                  "block rounded-lg px-3 py-2 text-base font-medium transition-colors",
                  pathname === item.href
                    ? "bg-[#eaf3e9] text-[#1e6a4b]"
                    : "text-[#5e7064] hover:bg-[#f2f6ef] hover:text-[#1e6a4b]"
                )}
                onClick={() => setMobileMenuOpen(false)}
              >
                {item.name}
              </Link>
            ))}

            {/* Mobile auth */}
            {session ? (
              <div className="border-t border-[#dce5d9] pt-3 mt-3 space-y-1">
                <div className="px-3 py-2 text-sm font-medium text-[#193b2b]">
                  {session.user.name}
                  <span className="ml-2 text-xs text-[#718074] capitalize">
                    ({session.user.role?.toLowerCase()})
                  </span>
                </div>

                {/* CUSTOMER Mobile Menu: Zero Farmer Links */}
                {session.user.role === "CUSTOMER" && (
                  <>
                    <Link
                      href="/customer/dashboard"
                      className="block rounded-lg px-3 py-2 text-base font-semibold text-[#1e6a4b] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {t("Dashboard")}
                    </Link>
                    <Link
                      href="/customer/profile"
                      className="block rounded-lg px-3 py-2 text-base font-medium text-[#5e7064] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {t("My Profile")}
                    </Link>
                    <Link
                      href="/customer/orders"
                      className="block rounded-lg px-3 py-2 text-base font-medium text-[#5e7064] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {t("My Orders")}
                    </Link>
                    <Link
                      href="/customer/wishlist"
                      className="block rounded-lg px-3 py-2 text-base font-medium text-[#5e7064] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {t("My Wishlist")}
                    </Link>
                    <Link
                      href="/customer/addresses"
                      className="block rounded-lg px-3 py-2 text-base font-medium text-[#5e7064] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {t("My Addresses")}
                    </Link>
                    <Link
                      href="/customer/security"
                      className="block rounded-lg px-3 py-2 text-base font-medium text-[#5e7064] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {t("Settings")}
                    </Link>
                    <Link
                      href="/customer/become-farmer"
                      className="block rounded-lg px-3 py-2 text-base font-semibold text-[#1e6a4b] hover:bg-[#eaf3e9]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      🌱 {t("Become a Farmer")}
                    </Link>
                  </>
                )}

                {/* FARMER / ARTISAN Mobile Menu */}
                {(session.user.role === "FARMER" || session.user.role === "ARTISAN") && (
                  <>
                    <Link
                      href="/farmer"
                      className="block rounded-lg px-3 py-2 text-base font-semibold text-[#1e6a4b] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {session.user.role === "ARTISAN" ? t("Artisan Dashboard") : t("Farmer Dashboard")}
                    </Link>
                    <Link
                      href="/farmer/products"
                      className="block rounded-lg px-3 py-2 text-base font-medium text-[#5e7064] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {t("My Products")}
                    </Link>
                    <Link
                      href="/farmer/orders"
                      className="block rounded-lg px-3 py-2 text-base font-medium text-[#5e7064] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {t("Orders")}
                    </Link>
                    <Link
                      href="/profile"
                      className="block rounded-lg px-3 py-2 text-base font-medium text-[#5e7064] hover:bg-[#f2f6ef]"
                      onClick={() => setMobileMenuOpen(false)}
                    >
                      {t("My Profile")}
                    </Link>
                  </>
                )}

                {/* ADMIN Mobile Menu */}
                {session.user.role === "ADMIN" && (
                  <Link
                    href="/admin"
                    className="block rounded-lg px-3 py-2 text-base font-semibold text-emerald-600 hover:bg-[#f2f6ef]"
                    onClick={() => setMobileMenuOpen(false)}
                  >
                    🛡️ Admin Dashboard
                  </Link>
                )}

                <button
                  onClick={() => signOut({ callbackUrl: "/login" })}
                  className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-base font-medium text-destructive hover:bg-rose-50"
                >
                  <LogOut className="h-4 w-4" />
                  {t("Logout")}
                </button>
              </div>
            ) : (
              <Link
                href="/login"
                className="block rounded-lg px-3 py-2 text-base font-medium text-[#5e7064] hover:bg-[#f2f6ef] hover:text-[#1e6a4b]"
                onClick={() => setMobileMenuOpen(false)}
              >
                {t("Sign in")}
              </Link>
            )}
          </div>
        </div>
      )}
    </header>
  )
}
