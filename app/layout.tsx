import type React from "react"
import type { Metadata } from "next"
import { Cormorant_Garamond, Manrope } from "next/font/google"
import { Analytics } from "@vercel/analytics/next"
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

export const metadata: Metadata = {
  title: "Order Asset Manager",
  description: "Order linking and image asset curation workspace",
  generator: "v0.app",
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
          <Analytics />
        </LocaleProvider>
      </body>
    </html>
  )
}
