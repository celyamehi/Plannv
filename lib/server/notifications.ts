// Création des notifications (côté serveur uniquement, avec la clé service).
import type { SupabaseClient } from '@supabase/supabase-js'

interface NewNotification {
  userId: string
  kind: 'new_booking' | 'reminder'
  title: string
  body?: string | null
  link?: string | null
  appointmentId: string
}

/** Crée la notification ; renvoie true seulement si elle est nouvelle (pour n'envoyer l'email qu'une fois). */
export async function createNotification(admin: SupabaseClient, n: NewNotification): Promise<boolean> {
  const { data, error } = await admin
    .from('user_notifications')
    .upsert(
      {
        user_id: n.userId,
        kind: n.kind,
        title: n.title,
        body: n.body ?? null,
        link: n.link ?? null,
        appointment_id: n.appointmentId,
      },
      { onConflict: 'user_id,kind,appointment_id', ignoreDuplicates: true }
    )
    .select('id')
  return !error && (data?.length ?? 0) > 0
}

/** Date de demain au fuseau d'Alger, au format YYYY-MM-DD */
export function tomorrowInAlgiers(): string {
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Africa/Algiers' }).format(new Date())
  const d = new Date(`${today}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}
