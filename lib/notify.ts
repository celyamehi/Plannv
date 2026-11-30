// Prévenir la gérante d'une nouvelle demande (n'attend pas la réponse, ne bloque jamais la réservation)
export function notifyNewBooking(appointmentIds: (string | undefined | null)[]) {
  const ids = appointmentIds.filter(Boolean)
  if (ids.length === 0) return
  try {
    fetch('/api/notify/new-booking', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appointmentIds: ids }),
      keepalive: true,
    }).catch(() => {})
  } catch {
    /* rien */
  }
}
