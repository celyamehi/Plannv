// Règles de réservation vérifiées côté serveur (fonctions pures)

/** Statuts qui occupent un créneau */
export const BUSY_STATUSES = ['pending', 'confirmed', 'partial_paid', 'paid']

export interface Interval {
  start: number // minutes depuis minuit
  end: number
}

export function toMinutes(time: string): number {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

export function toTime(minutes: number): string {
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}:00`
}

export function overlaps(a: Interval, b: Interval): boolean {
  return a.start < b.end && a.end > b.start
}

export function isValidDate(d: unknown): d is string {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false
  const t = new Date(`${d}T00:00:00Z`)
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === d
}

export function isValidTime(t: unknown): t is string {
  return typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t)
}

/** Date et heure en Algérie (UTC+1 toute l'année) */
export function algeriaNow(now: Date = new Date()): { date: string; minutes: number } {
  const local = new Date(now.getTime() + 60 * 60 * 1000)
  return { date: local.toISOString().slice(0, 10), minutes: local.getUTCHours() * 60 + local.getUTCMinutes() }
}

/** Le créneau est-il à venir, et dans les 6 prochains mois ? */
export function isBookableMoment(date: string, startMinutes: number, now: Date = new Date()): boolean {
  const current = algeriaNow(now)
  if (date < current.date || (date === current.date && startMinutes < current.minutes)) return false
  const limit = new Date(now.getTime() + 183 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10)
  return date <= limit
}

export function weekday(date: string): number {
  return new Date(`${date}T00:00:00Z`).getUTCDay()
}

/** Le créneau tient entièrement dans une plage d'ouverture */
export function fitsOpening(slot: Interval, openings: { start_time: string; end_time: string }[]): boolean {
  return openings.some((o) => slot.start >= toMinutes(o.start_time) && slot.end <= toMinutes(o.end_time))
}
