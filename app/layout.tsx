import type { Metadata, Viewport } from 'next'
import { Inter } from 'next/font/google'
import './globals.css'
import { SITE_URL } from '@/lib/short-link'
import { DEFAULT_SHARE_IMAGE } from '@/lib/share-image'

const inter = Inter({ subsets: ['latin'] })

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: 'Kalendo - Réservation Beauté & Bien-être',
  description: 'Réservez vos rendez-vous beauté et bien-être en ligne avec Kalendo',
  openGraph: {
    type: 'website',
    siteName: 'Kalendo',
    locale: 'fr_DZ',
    images: [DEFAULT_SHARE_IMAGE],
  },
  twitter: { card: 'summary_large_image' },
  icons: {
    icon: '/fav.png',
    shortcut: '/fav.png',
    apple: '/icons/apple-touch-icon.png',
  },
  appleWebApp: { capable: true, title: 'Kalendo', statusBarStyle: 'default' },
}

export const viewport: Viewport = {
  themeColor: '#7a5640',
}

import AuthRedirectCatch from '@/components/auth/AuthRedirectCatch'
import AppToaster from '@/components/AppToaster'
import Audience from '@/components/Audience'
import CookieNotice from '@/components/legal/CookieNotice'
import GoogleTranslate from '@/components/i18n/GoogleTranslate'
import { EARLY_LANGUAGE_SCRIPT } from '@/lib/language'

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    // suppressHydrationWarning : dir et data-lang sont posés avant React quand la page est traduite
    <html lang="fr" className="font-sans" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: EARLY_LANGUAGE_SCRIPT }} />
        <link rel="icon" href="/fav.png" type="image/png" />
        <meta name="google-site-verification" content="94J3jUNLPsqn8uTDYkSkyD9YJwb9wOKFHWeEiPK83wo" />
      </head>
      <body className="font-sans antialiased min-h-screen text-gray-800 selection:bg-nude-200 selection:text-nude-900">
        <AuthRedirectCatch />
        {children}
        <CookieNotice />
        <AppToaster />
        <Audience />
        <GoogleTranslate />
      </body>
    </html>
  )
}
