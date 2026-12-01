import { slugify } from '@/lib/seo'
import { RESERVED_SLUGS } from '@/lib/short-link'

/** Lien du salon : accents remplacés, jamais un nom réservé. n > 0 ajoute un suffixe (nom déjà pris). */
export function salonSlug(name: string, city: string, n = 0): string {
  let base = slugify(name)
  // Nom sans lettre latine (ex : en arabe) ou réservé au site
  if (base.length < 2 || RESERVED_SLUGS.has(base)) base = ['salon', base, slugify(city)].filter(Boolean).join('-')
  base = base.slice(0, 60).replace(/-+$/, '')
  if (n === 0) return base
  const withCity = slugify(city) ? `${base}-${slugify(city)}` : base
  return n === 1 && withCity !== base ? withCity : `${base}-${n + 1}`
}
