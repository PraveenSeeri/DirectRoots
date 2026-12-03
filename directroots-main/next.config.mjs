const isHttpsDeployment =
  process.env.VERCEL === "1" || process.env.ENABLE_HSTS === "true"

const cspReportOnlyDirectives = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline' https://checkout.razorpay.com https://va.vercel-scripts.com",
  "style-src 'self' 'unsafe-inline' https://unpkg.com",
  "img-src 'self' data: blob: https://images.unsplash.com https://res.cloudinary.com https://upload.wikimedia.org https://thumb.wikimedia.org https://unpkg.com https://api.qrserver.com https://*.tile.openstreetmap.org",
  "font-src 'self' data:",
  "connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com https://generativelanguage.googleapis.com https://nominatim.openstreetmap.org https://router.project-osrm.org https://api.open-meteo.com https://api.cloudinary.com https://vitals.vercel-insights.com",
  "frame-src 'self' https://api.razorpay.com https://checkout.razorpay.com",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'self'",
  "frame-ancestors 'self'",
].join("; ")

/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    const securityHeaders = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "X-XSS-Protection", value: "1; mode=block" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(self), geolocation=(self)" },
      { key: "Content-Security-Policy-Report-Only", value: cspReportOnlyDirectives },
    ]

    if (isHttpsDeployment) {
      securityHeaders.push({
        key: "Strict-Transport-Security",
        value: "max-age=31536000; includeSubDomains",
      })
    }

    return [
      {
        source: "/:path*",
        headers: securityHeaders,
      },
    ]
  },
  images: {
    remotePatterns: [
      // Unsplash (existing seed/demo images)
      { protocol: "https", hostname: "images.unsplash.com" },
      // Cloudinary (uploaded product/profile images)
      { protocol: "https", hostname: "res.cloudinary.com" },
      // Wikimedia Commons (verified authentic botanical/product photography)
      { protocol: "https", hostname: "upload.wikimedia.org" },
      { protocol: "https", hostname: "thumb.wikimedia.org" },
      // Unpkg (Leaflet marker icons)
      { protocol: "https", hostname: "unpkg.com" },
      // QR Code server
      { protocol: "https", hostname: "api.qrserver.com" },
    ],
  },
}

export default nextConfig
