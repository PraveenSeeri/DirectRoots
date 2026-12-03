import type { Metadata } from 'next'
import { Geist, Geist_Mono, Noto_Sans_Kannada } from 'next/font/google'
import { Analytics } from '@vercel/analytics/next'
import './globals.css'
import { Header } from '@/components/header'
import { Footer } from '@/components/footer'
import { Providers } from './providers'      // ← import this
import { FarmerVoiceNav } from '@/components/farmer-voice-nav'
import { AppChromeGuard } from '@/components/app-chrome-guard'

const geist = Geist({ subsets: ["latin"] })
const geistMono = Geist_Mono({ subsets: ["latin"] })
const notoKannada = Noto_Sans_Kannada({ subsets: ["kannada"], weight: ["400", "500", "600", "700"], variable: "--font-kannada" })

export const metadata: Metadata = {
  title: 'DirectRoots 2.1 — Direct-from-Farm & Artisan Marketplace',
  description: 'A direct-to-consumer hyperlocal agricultural marketplace connecting smallholder farmers, local artisans and buyers with AI-powered voice navigation, transparent farmer pricing and dynamic route optimization.',
  generator: 'v0.app',
  icons: {
    icon: [
      { url: '/icon-light-32x32.png', media: '(prefers-color-scheme: light)' },
      { url: '/icon-dark-32x32.png', media: '(prefers-color-scheme: dark)' },
      { url: '/icon.svg', type: 'image/svg+xml' },
    ],
    apple: '/apple-icon.png',
  },
}

export default function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  return (
    <html lang="en" className="bg-background">
      <body className={`${geist.className} ${geistMono.className} ${notoKannada.variable} font-sans antialiased`} style={{ fontFamily: 'var(--font-sans, sans-serif), var(--font-kannada), sans-serif' }}>
        <Providers>
          <AppChromeGuard header={<Header />} footer={<Footer />}>
            {children}
          </AppChromeGuard>
          <FarmerVoiceNav />
        </Providers>
        {process.env.NODE_ENV === 'production' && <Analytics />}
      </body>
    </html>
  )
}