import { supabase } from '@/lib/supabase/client'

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

// Prévenir le salon d'une annulation ou d'un déplacement (ne bloque jamais la cliente)
export async function notifyChange(appointmentId: string) {
  try {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return
    await fetch('/api/notify/change', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session.access_token}` },
      body: JSON.stringify({ appointmentId }),
      keepalive: true,
    })
  } catch {
    /* rien */
  }
}
