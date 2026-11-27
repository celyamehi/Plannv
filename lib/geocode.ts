// Recherche d'adresses en Algérie (données OpenStreetMap, gratuites, sans clé API)
// - Autocomplétion : Photon (komoot)
// - Adresse d'un point GPS : Photon (reverse)
import algerianCities from '@/data/algerian-cities.json'

export interface GeoResult {
  label: string // texte affiché dans la liste
  address: string // rue / quartier
  city: string // commune
  wilaya: string // wilaya de la liste officielle (ou '')
  postalCode: string
  latitude: number
  longitude: number
}

// Rectangle englobant l'Algérie (ouest, sud, est, nord)
const ALGERIA_BBOX = '-8.7,18.9,12.0,37.2'

function stripAccents(s: string) {
  return s.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z]/g, '')
}

/** Retrouve la wilaya et la commune officielles à partir des noms renvoyés par la carte */
export function matchWilayaCommune(stateName: string, cityName: string, extra: string[] = []) {
  const state = stripAccents(stateName.replace(/^wilaya( de| d'| d’)?/i, ''))
  const candidates = [cityName, ...extra].filter(Boolean).map(stripAccents)

  let wilaya = algerianCities.find(w => state && (state.includes(stripAccents(w.wilaya)) || stripAccents(w.wilaya).includes(state)))
  if (!wilaya) {
    // pas de wilaya reconnue : chercher la commune dans toutes les wilayas
    wilaya = algerianCities.find(w => w.communes.some(c => candidates.includes(stripAccents(c))))
  }
  if (!wilaya) return { wilaya: '', commune: cityName }
  const commune = wilaya.communes.find(c => candidates.includes(stripAccents(c)))
  return { wilaya: wilaya.wilaya, commune: commune || cityName || wilaya.communes[0] }
}

export async function searchAddress(query: string, signal?: AbortSignal): Promise<GeoResult[]> {
  const q = query.trim()
  if (q.length < 3) return []
  const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(q)}&lang=fr&limit=7&bbox=${ALGERIA_BBOX}`
  const res = await fetch(url, { signal })
  if (!res.ok) return []
  const data = await res.json()

  return (data.features || [])
    .filter((f: any) => !f.properties?.countrycode || f.properties.countrycode === 'DZ')
    .map((f: any): GeoResult => {
      const p = f.properties || {}
      const [lng, lat] = f.geometry.coordinates
      const street = [p.housenumber, p.street].filter(Boolean).join(' ')
      const cityName = p.city || p.town || p.village || p.county || p.district || ''
      const { wilaya, commune } = matchWilayaCommune(p.state || '', cityName, [p.district, p.county, p.name])
      const address = p.name && p.name !== cityName ? [p.name, street].filter(Boolean).join(', ') : street || p.district || ''
      const label = [p.name, street, p.district, cityName, wilaya || p.state].filter(Boolean)
        .filter((v: string, i: number, arr: string[]) => arr.indexOf(v) === i)
        .join(', ')
      return { label, address, city: commune, wilaya, postalCode: p.postcode || '', latitude: lat, longitude: lng }
    })
}

export async function reverseGeocode(lat: number, lng: number): Promise<Omit<GeoResult, 'label'> | null> {
  const url = `https://photon.komoot.io/reverse?lat=${lat}&lon=${lng}&lang=fr&limit=1`
  const res = await fetch(url)
  if (!res.ok) return null
  const data = await res.json()
  const p = data.features?.[0]?.properties
  if (!p) return null
  const cityName = p.city || p.town || p.village || p.county || p.district || ''
  const street = [p.housenumber, p.street].filter(Boolean).join(' ')
  const { wilaya, commune } = matchWilayaCommune(p.state || '', cityName, [p.district, p.county])
  return {
    address: street || p.name || p.district || '',
    city: commune,
    wilaya,
    postalCode: p.postcode || '',
    latitude: lat,
    longitude: lng,
  }
}
