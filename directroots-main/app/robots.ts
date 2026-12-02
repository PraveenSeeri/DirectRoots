// app/robots.ts
// DirectRoots 2.1 — Production Robots Configuration
import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const baseUrl = process.env.NEXTAUTH_URL || 'https://directroots.vercel.app'

  return {
    rules: [
      {
        userAgent: '*',
        allow: [
          '/',
          '/marketplace',
          '/producers/',
          '/surplus-rescue',
          '/community-orders',
          '/login',
          '/register',
        ],
        disallow: [
          '/admin/',
          '/farmer/',
          '/orders/',
          '/cart/',
          '/profile/',
          '/wishlist/',
          '/api/',
        ],
      },
    ],
    sitemap: `${baseUrl}/sitemap.xml`,
  }
}
