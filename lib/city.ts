import { isKnownCommune, looksLikeStreet } from '@/lib/location-validation'

/** Commune affichable d'un salon, ou null si elle manque ou contient une rue (anciennes fiches) */
export function displayCity(city: string | null | undefined): string | null {
  const c = (city || '').trim()
  if (!c || (!isKnownCommune(c) && looksLikeStreet(c))) return null
  return c
}

/** « adresse, commune » sans morceau vide */
export function displayAddress(s: { address?: string | null; city?: string | null }): string {
  return [s.address, s.city].map((x) => (x || '').trim()).filter(Boolean).join(', ')
}
