/**
 * Période d'un nouvel abonnement. Un renouvellement payé avant la fin commence à la fin de la période en cours :
 * les jours restants ne sont jamais perdus. Un essai repart d'aujourd'hui, sans raccourcir une fin plus lointaine.
 */
export function nextPeriod(
  o: { days: number; isTrial: boolean; currentStatus?: string | null; currentEnd?: string | null },
  now: Date = new Date()
): { startsAt: Date; endsAt: Date } {
  const current = o.currentEnd ? new Date(o.currentEnd) : null
  const running = !!current && current > now && ['trial', 'active', 'suspended'].includes(o.currentStatus || '')
  const startsAt = running && !o.isTrial ? current! : now
  let endsAt = new Date(startsAt.getTime() + o.days * 24 * 60 * 60 * 1000)
  if (o.isTrial && running && current! > endsAt) endsAt = current!
  return { startsAt, endsAt }
}
