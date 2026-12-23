import type { Metadata, Viewport } from 'next'
import { Geist, Geist_Mono } from 'next/font/google'
import { ClerkProvider } from '@clerk/nextjs'
import { Analytics } from '@vercel/analytics/next'
import { SpeedInsights } from '@vercel/speed-insights/next'
import './globals.css'
import { ThemeProvider } from '@/components/theme-provider'
import { VaultProviderWrapper } from '@/components/vault-provider-wrapper'
import { isClerkConfigured } from '@/lib/accounts'
import { caedoraClerkAppearance } from '@/components/account/clerk-appearance'

const geistSans = Geist({
  variable: '--font-geist-sans',
  subsets: ['latin'],
})

const geistMono = Geist_Mono({
  variable: '--font-geist-mono',
  subsets: ['latin'],
})

export const viewport: Viewport = { interactiveWidget: 'resizes-content' }

export const metadata: Metadata = {
  metadataBase: new URL('https://caedora.app'),
  title: 'Caedora - Open knowledge, entirely yours',
  description:
    'A private, AI-ready workspace for Open Knowledge Format vaults stored on your own device or GitHub repository.',
  alternates: {
    canonical: 'https://caedora.app',
  },
  appleWebApp: {
    capable: true,
    title: 'Caedora',
    statusBarStyle: 'default',
  },
  openGraph: {
    title: 'Caedora',
    description: 'Open Knowledge Format vaults. Private by design.',
    type: 'website',
    url: 'https://caedora.app',
    siteName: 'Caedora',
    locale: 'en_GB',
  },
  twitter: { card: 'summary_large_image' },
}

export default function RootLayout({
  children,
  modal,
}: Readonly<{
  children: React.ReactNode
  modal: React.ReactNode
}>) {
  const app = (
    <ThemeProvider
      attribute="class"
      defaultTheme="system"
      enableSystem
      disableTransitionOnChange
    >
      <VaultProviderWrapper>
        {children}
        {modal}
      </VaultProviderWrapper>
    </ThemeProvider>
  )

  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        {/* Marks the desktop app before the first paint, so it never flashes the product page. */}
        <script dangerouslySetInnerHTML={{ __html: "if(window.caedoraDesktop)document.documentElement.dataset.desktop=''" }} />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} antialiased`}>
        {isClerkConfigured() ? (
          <ClerkProvider appearance={caedoraClerkAppearance}>{app}</ClerkProvider>
        ) : (
          app
        )}
        <Analytics />
        <SpeedInsights />
      </body>
    </html>
  )
}
