// Page publique (rendue côté serveur, lisible par Google) : liste de salons d'une catégorie, dans une ville ou en Algérie.
import Link from 'next/link'
import { MapPin } from 'lucide-react'
import MainHeader from '@/components/layout/MainHeader'
import SiteFooter from '@/components/layout/SiteFooter'
import { SEO_CATEGORIES, slugify, type SeoCategory } from '@/lib/seo'
import { getDisplayRating } from '@/lib/rating'

export interface ListingSalon {
  id: string
  name: string
  slug: string
  city: string | null
  address: string | null
  cover_image_url: string | null
  gallery: string[] | null
  average_rating: number | null
  total_reviews: number | null
  is_claimed?: boolean | null
}

export default function SalonListingPage({
  category,
  place,
  salons,
  otherPlaces,
}: {
  category: SeoCategory
  place?: string
  salons: ListingSalon[]
  otherPlaces: { slug: string; name: string; count: number }[]
}) {
  const title = place ? `${category.plural} à ${place}` : `${category.plural} en Algérie`
  return (
    <div className="min-h-screen bg-gray-50">
      <MainHeader />
      <main className="pt-24 pb-16 container mx-auto px-4 max-w-6xl">
        <nav aria-label="Fil d'Ariane" className="text-sm text-gray-500 mb-3">
          <Link href="/" className="hover:underline">Accueil</Link> ›{' '}
          {place ? (
            <>
              <Link href={`/salons/${category.slug}`} className="hover:underline">{category.plural}</Link> › {place}
            </>
          ) : (
            category.plural
          )}
        </nav>

        <h1 className="text-3xl md:text-4xl font-bold text-gray-900 mb-2">{title}</h1>
        <p className="text-gray-600 max-w-3xl mb-8">
          {salons.length > 0
            ? `${salons.length} établissement${salons.length > 1 ? 's' : ''} ${place ? `à ${place}` : 'en Algérie'} sur Kalendo. Comparez les prestations et les prix, puis réservez en ligne, gratuitement, 24h/24. Vous payez sur place.`
            : `Aucun établissement de cette catégorie ${place ? `à ${place}` : ''} n'est encore inscrit sur Kalendo. Vous gérez un salon ? Inscrivez-le gratuitement.`}
        </p>

        {salons.length > 0 ? (
          <ul className="grid sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {salons.map((s) => {
              const photo = s.cover_image_url || (Array.isArray(s.gallery) ? s.gallery[0] : null)
              const rating = getDisplayRating(s.average_rating, s.total_reviews)
              return (
                <li key={s.id}>
                  <Link href={`/establishments/${s.slug}`} className="block bg-white rounded-2xl border border-gray-200 overflow-hidden hover:border-nude-300 hover:shadow-md transition">
                    <div className="h-40 bg-nude-100 flex items-center justify-center text-4xl font-bold text-nude-300">
                      {photo ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={photo} alt={s.name} className="w-full h-full object-cover" loading="lazy" />
                      ) : (
                        s.name.charAt(0)
                      )}
                    </div>
                    <div className="p-4">
                      <h2 translate="no" className="font-bold text-gray-900">{s.name}</h2>
                      <p className="text-sm text-gray-500 flex items-center gap-1 mt-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0" />
                        <span className="truncate">{[s.address, s.city].filter(Boolean).join(', ')}</span>
                      </p>
                      <p className="text-xs mt-2 text-gray-600">
                        {s.is_claimed === false ? 'Réservation bientôt disponible' : rating.isNew ? 'Nouveau sur Kalendo' : `${rating.label} / 5 · ${rating.count} avis`}
                      </p>
                    </div>
                  </Link>
                </li>
              )
            })}
          </ul>
        ) : (
          <Link href="/professionals/signup" className="inline-block bg-nude-700 text-white font-semibold px-5 py-3 rounded-xl">
            Inscrire mon salon
          </Link>
        )}

        {otherPlaces.length > 0 && (
          <section className="mt-12">
            <h2 className="text-lg font-bold text-gray-900 mb-3">{category.plural} dans d&apos;autres villes</h2>
            <div className="flex flex-wrap gap-2">
              {otherPlaces.map((p) => (
                <Link key={p.slug} href={`/salons/${category.slug}/${p.slug}`} className="text-sm px-3 py-1.5 rounded-full bg-white border border-gray-200 hover:border-nude-300">
                  {p.name} ({p.count})
                </Link>
              ))}
            </div>
          </section>
        )}

        <section className="mt-10">
          <h2 className="text-lg font-bold text-gray-900 mb-3">Autres catégories{place ? ` à ${place}` : ''}</h2>
          <div className="flex flex-wrap gap-2">
            {SEO_CATEGORIES.filter((c) => c.slug !== category.slug).map((c) => (
              <Link
                key={c.slug}
                href={place ? `/salons/${c.slug}/${slugify(place)}` : `/salons/${c.slug}`}
                className="text-sm px-3 py-1.5 rounded-full bg-white border border-gray-200 hover:border-nude-300"
              >
                {c.plural}
              </Link>
            ))}
          </div>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
