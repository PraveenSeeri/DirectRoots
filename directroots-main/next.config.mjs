/** @type {import('next').NextConfig} */
const nextConfig = {
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          { key: "X-XSS-Protection", value: "1; mode=block" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
        ],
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
