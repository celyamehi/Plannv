import { supabase } from '@/lib/supabase/client'
import { notifyChange, notifyNewBooking } from '@/lib/notify'

// Écriture des rendez-vous d'une réservation. Les règles de créneaux (chevauchement, horaires, durée)
// restent dans la base (trigger protect_appointment_slot) : ce module ne fait que les envoyer.

/** Une prestation à réserver : le service et la collaboratrice choisie pour lui */
export interface BookingPrestation {
  service: { id: string; name: string; duration: number; price: number }
  staff: { id: string; first_name: string; last_name: string }
}

/** Tout ce qu'il faut pour écrire une réservation */
export interface BookingDraft {
  establishmentId: string
  userId: string
  prestations: BookingPrestation[]
  date: Date
  time: string // HH:MM, début de la première prestation
  notes: string
  clientPhone: string | null
}

const pad = (n: number) => n.toString().padStart(2, '0')

/** « HH:MM » → minutes depuis minuit */
const toMinutes = (time: string) => {
  const [h, m] = time.split(':').map(Number)
  return h * 60 + m
}

/** Minutes depuis minuit → « HH:MM:00 » (format de la base) */
const toDbTime = (totalMinutes: number) => `${pad(Math.floor(totalMinutes / 60) % 24)}:${pad(totalMinutes % 60)}:00`

/** Date locale au format YYYY-MM-DD */
function localDateString(date: Date): string {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.toISOString().split('T')[0]
}

/**
 * Crée un rendez-vous par prestation, enchaînés à partir de l'heure choisie, dans l'ordre de la liste.
 * Si une prestation est refusée, les précédentes sont annulées. Prévient le salon.
 */
export async function insertBookingAppointments(draft: BookingDraft): Promise<{ id: string }[]> {
  const appointmentDate = localDateString(draft.date)
  let cursor = toMinutes(draft.time)
  const created: { id: string }[] = []

  for (const { service, staff } of draft.prestations) {
    const end = cursor + service.duration
    const { data, error } = await supabase
      .from('appointments')
      .insert({
        establishment_id: draft.establishmentId,
        client_id: draft.userId,
        guest_phone: draft.clientPhone,
        staff_member_id: staff.id,
        service_id: service.id,
        appointment_date: appointmentDate,
        start_time: toDbTime(cursor),
        end_time: toDbTime(end),
        client_notes: draft.notes,
        total_price: service.price || 0,
        status: 'confirmed',
      })
      .select()
      .single()

    if (error) {
      // Une prestation refusée : ne pas garder les précédentes à moitié réservées
      if (created.length > 0) {
        await supabase.from('appointments').update({ status: 'cancelled' }).in('id', created.map((c) => c.id))
      }
      throw error
    }
    created.push(data)
    cursor = end
  }

  notifyNewBooking(created.map((c) => c.id))
  return created
}

/** Modifie un rendez-vous existant (une seule prestation) et prévient le salon */
export async function updateBookingAppointment(appointmentId: string, draft: BookingDraft): Promise<{ id: string }> {
  const { service, staff } = draft.prestations[0]
  const start = toMinutes(draft.time)
  const { data, error } = await supabase
    .from('appointments')
    .update({
      establishment_id: draft.establishmentId,
      client_id: draft.userId,
      guest_phone: draft.clientPhone,
      staff_member_id: staff.id,
      service_id: service.id,
      appointment_date: localDateString(draft.date),
      start_time: toDbTime(start),
      end_time: toDbTime(start + service.duration),
      client_notes: draft.notes,
      total_price: service.price || 0,
    })
    .eq('id', appointmentId)
    .select()
    .single()

  if (error) throw error
  void notifyChange(appointmentId)
  return data
}
