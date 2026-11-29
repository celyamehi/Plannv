import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import SalonListingPage from '@/components/seo/SalonListingPage'
import { findCategory } from '@/lib/seo'
import { salonsOfCategory, placesWithCounts } from '@/lib/server/salons-by-category'

export const revalidate = 3600

export function generateMetadata({ params }: { params: { categorie: string } }): Metadata {
  const c = findCategory(params.categorie)
  if (!c) return { title: 'Page introuvable | Kalendo' }
  return {
    title: `${c.plural} en Algérie : réservez en ligne | Kalendo`,
    description: `Trouvez et réservez en ligne votre ${c.label.toLowerCase()} partout en Algérie. Gratuit, 24h/24, paiement sur place.`,
    alternates: { canonical: `/salons/${c.slug}` },
  }
}

export default async function CategoryPage({ params }: { params: { categorie: string } }) {
  const category = findCategory(params.categorie)
  if (!category) notFound()
  const salons = await salonsOfCategory(category)
  return <SalonListingPage category={category} salons={salons} otherPlaces={placesWithCounts(salons)} />
}
