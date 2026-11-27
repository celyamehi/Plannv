// Promotions sur les prestations
// Une prestation est en promo si promo_price est renseigné, inférieur au prix normal,
// et que la date de fin (promo_ends_at, optionnelle) n'est pas dépassée.

export interface PromoFields {
  price: number | string | null | undefined
  promo_price?: number | string | null
  promo_ends_at?: string | null // 'YYYY-MM-DD'
}

function todayISO(): string {
  const d = new Date()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${d.getFullYear()}-${m}-${day}`
}

export function isPromoActive(s: PromoFields): boolean {
  const price = Number(s.price) || 0
  const promo = s.promo_price == null || s.promo_price === '' ? NaN : Number(s.promo_price)
  if (!Number.isFinite(promo) || promo < 0 || promo >= price) return false
  if (s.promo_ends_at && s.promo_ends_at.slice(0, 10) < todayISO()) return false
  return true
}

/** Prix réellement payé (promo si active, sinon prix normal) */
export function effectivePrice(s: PromoFields): number {
  return isPromoActive(s) ? Number(s.promo_price) : Number(s.price) || 0
}

/** Réduction en % arrondie (ex : 40 pour -40 %) ; 0 si pas de promo */
export function discountPercent(s: PromoFields): number {
  if (!isPromoActive(s)) return 0
  const price = Number(s.price)
  return Math.round(((price - Number(s.promo_price)) / price) * 100)
}

/** Plus grosse réduction parmi une liste de prestations (pour la bannière « Jusqu'à -X % ») */
export function maxDiscount(services: PromoFields[]): number {
  return services.reduce((max, s) => Math.max(max, discountPercent(s)), 0)
}

export function formatDA(value: number): string {
  return `${new Intl.NumberFormat('fr-FR').format(Math.round(value))} DA`
}
