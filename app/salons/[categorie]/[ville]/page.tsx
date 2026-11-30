import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import SalonListingPage from '@/components/seo/SalonListingPage'
import { findCategory, placeFromSlug, salonInPlace } from '@/lib/seo'
import { salonsOfCategory, placesWithCounts } from '@/lib/server/salons-by-category'

export const revalidate = 3600

type Params = { params: { categorie: string; ville: string } }

export async function generateMetadata({ params }: Params): Promise<Metadata> {
  const c = findCategory(params.categorie)
  const place = placeFromSlug(params.ville)
  if (!c || !place) return { title: 'Page introuvable | Kalendo' }
  // Page sans salon : pas d'indexation Google (contenu vide)
  const count = (await salonsOfCategory(c)).filter((s) => salonInPlace(s.city, params.ville)).length
  return {
    robots: { index: count > 0, follow: true },
    title: `${c.label} à ${place} : réservez en ligne | Kalendo`,
    description: `${c.plural} à ${place} : comparez les prestations et les prix, réservez en ligne gratuitement, 24h/24. Paiement sur place.`,
    alternates: { canonical: `/salons/${c.slug}/${params.ville}` },
  }
}

export default async function CategoryCityPage({ params }: Params) {
  const category = findCategory(params.categorie)
  const place = placeFromSlug(params.ville)
  if (!category || !place) notFound()
  const all = await salonsOfCategory(category)
  const salons = all.filter((s) => salonInPlace(s.city, params.ville))
  const otherPlaces = placesWithCounts(all).filter((p) => p.slug !== params.ville)
  return <SalonListingPage category={category} place={place} salons={salons} otherPlaces={otherPlaces} />
}
