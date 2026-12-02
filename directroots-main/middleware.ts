import { NextResponse } from "next/server"
import type { NextRequest } from "next/server"
import { getToken } from "next-auth/jwt"
import { getAuthSecret } from "@/lib/auth-secret"

export async function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl
  const token = await getToken({ req, secret: getAuthSecret() })
  const role = typeof token?.role === "string" ? token.role : undefined

  const redirectToLogin = () => {
    const loginUrl = new URL("/login", req.url)
    loginUrl.searchParams.set("callbackUrl", `${pathname}${search}`)
    return NextResponse.redirect(loginUrl)
  }

  // 1. Strictly customer-only workspace (/customer and /customer/*)
  if (pathname === "/customer" || pathname.startsWith("/customer/")) {
    if (!token) return redirectToLogin()
    if (role === "FARMER" || role === "ARTISAN") {
      return NextResponse.redirect(new URL("/farmer", req.url))
    }
    if (role === "ADMIN") {
      return NextResponse.redirect(new URL("/admin", req.url))
    }
    if (role !== "CUSTOMER") {
      return redirectToLogin()
    }
    return NextResponse.next()
  }

  // 2. Farmer / Artisan workspace (/farmer and /farmer/*)
  // Strictly blocks CUSTOMER role from viewing seller screens
  if (pathname === "/farmer" || pathname.startsWith("/farmer/")) {
    if (!token) return redirectToLogin()
    if (role === "CUSTOMER") {
      const redirectUrl = new URL("/customer/dashboard", req.url)
      redirectUrl.searchParams.set("denied", "farmer-access-restricted")
      return NextResponse.redirect(redirectUrl)
    }
    if (role !== "FARMER" && role !== "ARTISAN" && role !== "ADMIN") {
      return redirectToLogin()
    }
    return NextResponse.next()
  }

  // 3. Admin workspace (/admin and /admin/*)
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (!token) return redirectToLogin()
    if (role !== "ADMIN") {
      const fallback = role === "FARMER" || role === "ARTISAN" ? "/farmer" : "/customer/dashboard"
      return NextResponse.redirect(new URL(fallback, req.url))
    }
    return NextResponse.next()
  }

  return NextResponse.next()
}

export const config = {
  matcher: ["/customer/:path*", "/farmer/:path*", "/admin/:path*"],
}
