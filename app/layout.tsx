import type React from "react"
import type { Metadata, Viewport } from "next"
import { Cormorant_Garamond, Manrope } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
import { ServiceWorkerRegistration } from "@/components/pwa/service-worker-registration"
import { LocaleProvider } from "@/components/providers/locale-provider"
import { Toaster } from "@/components/ui/toaster"
import { getRequestLocale } from "@/lib/i18n/server"
import "./globals.css"

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-body",
  display: "swap",
})

const cormorant = Cormorant_Garamond({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700"],
  variable: "--font-editorial",
  display: "swap",
})

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Lets the fixed mobile nav extend into the iOS home-indicator area via env(safe-area-inset-bottom).
  viewportFit: "cover",
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#fafafa" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0b18" },
  ],
}

export const metadata: Metadata = {
  title: "Order Asset Manager",
  description: "Order linking and image asset curation workspace",
  generator: "v0.app",
  applicationName: "Order Asset Manager",
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Order Assets",
  },
  formatDetection: {
    telephone: false,
  },
  icons: {
    icon: [
      {
        url: "/icon-light-32x32.png",
        media: "(prefers-color-scheme: light)",
      },
      {
        url: "/icon-dark-32x32.png",
        media: "(prefers-color-scheme: dark)",
      },
      {
        url: "/icon.svg",
        type: "image/svg+xml",
      },
    ],
    apple: "/apple-icon.png",
  },
}

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode
}>) {
  const locale = await getRequestLocale()

  return (
    <html lang={locale}>
      <body className={`${manrope.variable} ${cormorant.variable} font-sans antialiased`}>
        <LocaleProvider initialLocale={locale}>
          {children}
          <Toaster />
          <ServiceWorkerRegistration />
          <Analytics />
        </LocaleProvider>
      </body>
    </html>
  )
}
