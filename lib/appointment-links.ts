// Liens utiles pour un rendez-vous : calendrier, itinéraire, heure lisible.

/** "10:45:00" -> "10:45" */
export function formatTime(time: string | null | undefined): string {
  return time ? time.slice(0, 5) : ''
}

/** Date + heure de début du rendez-vous (heure locale) */
export function appointmentStart(date: string, time: string | null | undefined): Date {
  const [y, m, d] = date.split('-').map(Number)
  const [hh, mm] = (time || '00:00').split(':').map(Number)
  return new Date(y, m - 1, d, hh || 0, mm || 0)
}

export function isAppointmentPast(date: string, time: string | null | undefined): boolean {
  return appointmentStart(date, time).getTime() < Date.now()
}

/** Lien « Ajouter à Google Agenda » (fuseau Algérie) */
export function googleCalendarLink(opts: {
  title: string
  date: string // YYYY-MM-DD
  startTime: string // HH:MM[:SS]
  endTime?: string | null
  durationMinutes?: number
  location?: string
  details?: string
}): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  const fmt = (d: Date) =>
    `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}T${pad(d.getHours())}${pad(d.getMinutes())}00`
  const start = appointmentStart(opts.date, opts.startTime)
  const end = opts.endTime
    ? appointmentStart(opts.date, opts.endTime)
    : new Date(start.getTime() + (opts.durationMinutes || 30) * 60000)
  const params = new URLSearchParams({
    action: 'TEMPLATE',
    text: opts.title,
    dates: `${fmt(start)}/${fmt(end)}`,
    ctz: 'Africa/Algiers',
  })
  if (opts.location) params.set('location', opts.location)
  if (opts.details) params.set('details', opts.details)
  return `https://calendar.google.com/calendar/render?${params.toString()}`
}

/** Lien itinéraire Google Maps (position GPS si connue, sinon adresse) */
export function directionsLink(opts: {
  latitude?: number | null
  longitude?: number | null
  address?: string | null
  city?: string | null
  name?: string | null
}): string | null {
  if (opts.latitude && opts.longitude) {
    return `https://www.google.com/maps/dir/?api=1&destination=${opts.latitude},${opts.longitude}`
  }
  const q = [opts.name, opts.address, opts.city, 'Algérie'].filter(Boolean).join(', ')
  return opts.address || opts.city ? `https://www.google.com/maps/dir/?api=1&destination=${encodeURIComponent(q)}` : null
}
