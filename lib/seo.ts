// Pages « catégorie + ville » pour Google : /salons/barbier/oran
import algerianCities from '@/data/algerian-cities.json'

export const SEO_CATEGORIES = [
  { slug: 'institut-de-beaute', key: 'institut', label: 'Institut de beauté', plural: 'Instituts de beauté', db: ['institut', 'esthetique', 'Institut de beauté', 'Institut de beaute', 'institut de beauté'] },
  { slug: 'coiffeur', key: 'coiffeur', label: 'Coiffeur', plural: 'Coiffeurs', db: ['coiffeur', 'coiffure', 'Coiffeur'] },
  { slug: 'manucure', key: 'manucure', label: 'Manucure et pédicure', plural: 'Ongleries et manucures', db: ['manucure', 'onglerie', 'ongles', 'Manucure & Pédicure', 'Manucure'] },
  { slug: 'spa', key: 'spa', label: 'Spa', plural: 'Spas et hammams', db: ['spa', 'massage', 'Spa', 'hammam', 'Hammam'] },
  { slug: 'barbier', key: 'barbier', label: 'Barbier', plural: 'Barbiers', db: ['barbier', 'barber', 'Barbier'] },
  { slug: 'medecine-esthetique', key: 'medecine_esthetique', label: 'Médecine esthétique', plural: 'Cabinets de médecine esthétique', db: ['medecine_esthetique', 'medecine', 'Médecine esthétique', 'Medecine esthetique', 'esthetique_medicale'] },
] as const

export type SeoCategory = (typeof SEO_CATEGORIES)[number]

export function slugify(s: string): string {
  return s
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function findCategory(slug: string): SeoCategory | undefined {
  return SEO_CATEGORIES.find((c) => c.slug === slug)
}

/** Nom officiel (avec accents) d'une commune ou wilaya à partir de son slug */
const PLACE_BY_SLUG = new Map<string, string>()
for (const w of algerianCities) {
  PLACE_BY_SLUG.set(slugify(w.wilaya), w.wilaya)
  for (const c of w.communes) if (!PLACE_BY_SLUG.has(slugify(c))) PLACE_BY_SLUG.set(slugify(c), c)
}
export function placeFromSlug(slug: string): string | undefined {
  return PLACE_BY_SLUG.get(slug)
}

/** Wilaya d'une commune (pour regrouper les salons d'une wilaya) */
export function wilayaOf(place: string): string | undefined {
  const s = slugify(place)
  const w = algerianCities.find((x) => slugify(x.wilaya) === s || x.communes.some((c) => slugify(c) === s))
  return w?.wilaya
}

/** Le salon est-il dans cette ville (commune exacte) ou cette wilaya ? */
export function salonInPlace(salonCity: string | null | undefined, placeSlug: string): boolean {
  if (!salonCity) return false
  const s = slugify(salonCity)
  if (s === placeSlug) return true
  const wilaya = wilayaOf(salonCity)
  return !!wilaya && slugify(wilaya) === placeSlug
}

/** « à Alger », « à Béjaïa » */
export function inPlace(place: string) {
  return `à ${place}`
}
