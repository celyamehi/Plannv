import type { MetadataRoute } from 'next'
import { SEO_CATEGORIES, slugify } from '@/lib/seo'
import { publicClient, placesWithCounts } from '@/lib/server/salons-by-category'
import type { ListingSalon } from '@/components/seo/SalonListingPage'

export const revalidate = 3600

const SITE = 'https://www.kalendo.space'

// Sitemap généré automatiquement : pages fixes, chaque salon, chaque catégorie et chaque « catégorie + ville » non vide
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const now = new Date()
  const staticPages = ['', '/search', '/nos-offres', '/faq', '/contact', '/professionals/signup', '/cgu', '/confidentialite', '/cookies', '/mentions-legales'].map(
    (p) => ({ url: `${SITE}${p}`, lastModified: now, changeFrequency: 'weekly' as const, priority: p === '' ? 1 : 0.5 })
  )

  const { data } = await publicClient().from('establishments').select('*').eq('is_active', true).limit(5000)
  const salons = (data || []) as (ListingSalon & { category: string; updated_at?: string })[]

  const salonPages = salons.map((s) => ({
    url: `${SITE}/establishments/${s.slug}`,
    lastModified: s.updated_at ? new Date(s.updated_at) : now,
    changeFrequency: 'weekly' as const,
    priority: 0.8,
  }))

  const categoryPages = SEO_CATEGORIES.flatMap((c) => {
    const inCat = salons.filter((s) => (c.db as readonly string[]).includes(s.category))
    return [
      { url: `${SITE}/salons/${c.slug}`, lastModified: now, changeFrequency: 'daily' as const, priority: 0.7 },
      ...placesWithCounts(inCat).map((p) => ({
        url: `${SITE}/salons/${c.slug}/${slugify(p.name)}`,
        lastModified: now,
        changeFrequency: 'daily' as const,
        priority: 0.7,
      })),
    ]
  })

  return [...staticPages, ...categoryPages, ...salonPages]
}
