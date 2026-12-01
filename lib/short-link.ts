// Lien court d'un salon : kalendo.space/<slug> (redirige vers /establishments/<slug>).
// Les noms déjà utilisés par des pages du site ne peuvent pas servir de lien court.
export const RESERVED_SLUGS = new Set([
  'account-suspended', 'actions', 'admin', 'api', 'auth', 'booking', 'cgu', 'client', 'confidentialite',
  'contact', 'cookies', 'establishments', 'faq', 'forgot-password', 'login', 'reset-password', 'mentions-legales', 'nouveau-compte', 'nos-offres', 'professional',
  'professionals', 'revendiquer', 'search', 'setup-profile', 'signup', 'salons', 'dashboard', 'favicon.ico',
  'robots.txt', 'sitemap.xml', 'manifest.webmanifest',
])

export const SITE_URL = 'https://www.kalendo.space'

export function salonUrl(slug: string): string {
  return RESERVED_SLUGS.has(slug) ? `${SITE_URL}/establishments/${slug}` : `${SITE_URL}/${slug}`
}
