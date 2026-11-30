import { COUNTRIES } from '@/components/ui/PhoneInputWithCountry'

/**
 * Valide et normalise un numéro de téléphone.
 * - Algérie : mobile 05/06/07 + 8 chiffres, fixe 02/03/04 + 7 chiffres
 *   (saisi en 0XXXXXXXXX, +213XXXXXXXXX ou 00213XXXXXXXXX)
 * - Autres pays : uniquement les indicatifs connus de l'app, 7 à 12 chiffres.
 * Retourne le numéro au format international (+213551234567) ou null s'il est invalide.
 */
export function normalizePhone(raw: string | null | undefined): string | null {
  if (!raw) return null
  let v = raw.trim().replace(/[\s.\-()/]/g, '')
  if (v.startsWith('00')) v = '+' + v.slice(2)
  if (/^0\d+$/.test(v)) v = '+213' + v.slice(1)
  if (!/^\+\d+$/.test(v)) return null

  if (v.startsWith('+213')) {
    const local = v.slice(4)
    const isMobile = /^[5-7]\d{8}$/.test(local)
    const isLandline = /^[2-4]\d{7}$/.test(local)
    return isMobile || isLandline ? v : null
  }

  const country = COUNTRIES.filter(c => c.code !== 'DZ')
    .sort((a, b) => b.dialCode.length - a.dialCode.length)
    .find(c => v.startsWith(c.dialCode))
  if (!country) return null
  const local = v.slice(country.dialCode.length)
  return /^\d{7,12}$/.test(local) ? v : null
}

/** Affichage lisible : +213 551 23 45 67 */
export function formatPhoneForDisplay(phone: string): string {
  const m = phone.match(/^\+213(\d)(\d{2})(\d{2})(\d{2})(\d{2})$/)
  if (m) return `0${m[1]}${m[2]} ${m[3]} ${m[4]} ${m[5]}`
  return phone
}
