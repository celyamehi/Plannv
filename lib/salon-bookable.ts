import type { SupabaseClient } from '@supabase/supabase-js'

/** Le salon prend-il des réservations en ligne (abonnement en cours) ? En cas de doute, la base tranche à la réservation. */
export async function isSalonBookable(db: SupabaseClient, salonId: string): Promise<boolean> {
  const { data, error } = await db.rpc('salon_bookable', { p_salon: salonId })
  return error ? true : data === true
}
