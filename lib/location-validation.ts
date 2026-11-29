// Vérifie l'adresse d'un salon avant enregistrement.
// Objectif : une vraie commune (pas une rue, pas vide) et une position sur la carte,
// sinon le salon n'apparaît ni dans la recherche par ville ni sur la carte.
import algerianCities from '@/data/algerian-cities.json'

function norm(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '')
}

const ALL_COMMUNES = new Set(algerianCities.flatMap((w) => [w.wilaya, ...w.communes]).map(norm))

/** true si le texte ressemble à une rue / un quartier plutôt qu'à une commune */
export function looksLikeStreet(city: string): boolean {
  return /\d|\b(rue|cite|cité|bd|boulevard|avenue|av|lot|lotissement|route|chemin|impasse|quartier|n°|residence|résidence|immeuble|bloc|batiment|bâtiment)\b/i.test(city)
}

export function isKnownCommune(city: string): boolean {
  return ALL_COMMUNES.has(norm(city))
}

export function validateSalonLocation(
  loc: { address?: string | null; city?: string | null; latitude?: number | string | null; longitude?: number | string | null },
  options: { requireMapPosition?: boolean } = {}
): string | null {
  const city = (loc.city || '').trim()
  const address = (loc.address || '').trim()

  if (!city) return 'Choisissez la commune du salon.'
  if (!isKnownCommune(city) && looksLikeStreet(city)) {
    return `« ${city} » ressemble à une adresse, pas à une commune. Mettez la rue dans « Adresse précise » et choisissez la commune dans la liste.`
  }
  if (!address) return "Indiquez l'adresse précise du salon (rue, quartier…)."
  if (address.toLowerCase() === city.toLowerCase()) return "L'adresse précise doit indiquer la rue ou le quartier, pas seulement la commune."

  if (options.requireMapPosition !== false) {
    const lat = Number(loc.latitude)
    const lng = Number(loc.longitude)
    const inAlgeria = lat > 18 && lat < 38 && lng > -9 && lng < 12.5
    if (!loc.latitude || !loc.longitude || !Number.isFinite(lat) || !Number.isFinite(lng)) {
      return 'Placez le salon sur la carte (recherche d\'adresse, bouton GPS ou clic sur la carte) pour que les clientes le trouvent.'
    }
    if (!inAlgeria) return 'La position sur la carte est hors d\'Algérie : vérifiez-la.'
  }
  return null
}
