// Réservation sans compte : nom + téléphone.
// Tout est revérifié ici (salon, prestations, prix, horaires, créneau libre, liste noire) :
// rien de ce qu'envoie le navigateur n'est pris tel quel.
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'
import { normalizePhone } from '@/lib/phone'
import { effectivePrice } from '@/lib/promo'
import { checkRateLimit, RATE_LIMITS } from '@/lib/rate-limiter'
import {
  BUSY_STATUSES, Interval, fitsOpening, isBookableMoment, isValidDate, isValidTime, overlaps, toMinutes, toTime, weekday,
} from '@/lib/booking-rules'

export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const MAX_REQUESTS_PER_PHONE = 3 // réservations sans compte par numéro et par 24 h
const GUEST_NOTE = '[Réservé en ligne sans compte, numéro non vérifié]'

const fail = (error: string, status = 400) => NextResponse.json({ error }, { status })
const TAKEN = "Ce créneau n'est plus disponible. Choisissez une autre heure."

export async function POST(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
  if (!checkRateLimit(`guest-booking:${ip}`, RATE_LIMITS.appointments.limit, RATE_LIMITS.appointments.window).allowed) {
    return fail('Trop de demandes. Réessayez dans une minute.', 429)
  }

  const body = await request.json().catch(() => null)
  if (!body || typeof body !== 'object') return fail('Demande invalide.')
  if (body.website) return fail('Demande invalide.') // champ piège, invisible pour une personne

  const name = typeof body.name === 'string' ? body.name.trim().replace(/\s+/g, ' ') : ''
  const phone = normalizePhone(typeof body.phone === 'string' ? body.phone : null)
  const notes = typeof body.notes === 'string' ? body.notes.trim().slice(0, 500) : ''
  if (name.length < 2 || name.length > 80) return fail('Indiquez votre nom.')
  if (!phone) return fail('Indiquez un numéro de téléphone valide (ex : 0551 23 45 67).')
  if (body.acceptTerms !== true) return fail("Merci d'accepter les conditions et la politique de confidentialité.")
  if (!isValidDate(body.date) || !isValidTime(body.time)) return fail('Date ou heure invalide.')

  const items: { serviceId: string; staffId: string }[] = Array.isArray(body.items) ? body.items : []
  const validId = (x: unknown) => typeof x === 'string' && UUID_RE.test(x)
  if (!validId(body.establishmentId) || items.length < 1 || items.length > 5 || !items.every((i) => validId(i?.serviceId) && validId(i?.staffId))) {
    return fail('Demande invalide.')
  }
  const date: string = body.date
  if (!isBookableMoment(date, toMinutes(body.time))) return fail('Cette date ne peut pas être réservée.')

  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE.clone()

  const staffIds = Array.from(new Set(items.map((i) => i.staffId)))
  const serviceIds = Array.from(new Set(items.map((i) => i.serviceId)))
  const since = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString()

  const [salonRes, servicesRes, staffRes, slotsRes, offRes, busyRes, recentRes, blackRes] = await Promise.all([
    admin.from('establishments').select('id, owner_id, is_active, is_claimed').eq('id', body.establishmentId).maybeSingle(),
    admin.from('services').select('*').in('id', serviceIds).eq('establishment_id', body.establishmentId).eq('is_active', true),
    admin.from('staff_members').select('id, specialties').in('id', staffIds).eq('establishment_id', body.establishmentId).eq('is_active', true),
    admin.from('availability_slots').select('staff_member_id, start_time, end_time').in('staff_member_id', staffIds).eq('is_active', true).eq('day_of_week', weekday(date)),
    admin.from('time_off').select('staff_member_id').in('staff_member_id', staffIds).lte('start_date', date).gte('end_date', date),
    admin.from('appointments').select('staff_member_id, start_time, end_time').in('staff_member_id', staffIds).eq('appointment_date', date).in('status', BUSY_STATUSES),
    admin.from('appointments').select('created_at').eq('guest_phone', phone).is('client_id', null).gte('created_at', since).like('client_notes', `${GUEST_NOTE}%`),
    admin.from('client_blacklist').select('client_id, phone').eq('establishment_id', body.establishmentId),
  ])

  // Liste noire : si la table n'existe pas encore (migration 04), il n'y a personne à bloquer
  const blacklistMissing = !!blackRes.error && ['42P01', 'PGRST205'].includes(blackRes.error.code)
  const failed = [salonRes, servicesRes, staffRes, slotsRes, offRes, busyRes, recentRes].find((r) => r.error)
  if (failed || (blackRes.error && !blacklistMissing)) {
    console.error('Réservation sans compte :', (failed || blackRes).error?.message)
    return fail('Réservation impossible pour le moment. Réessayez plus tard.', 500)
  }

  const salon = salonRes.data
  if (!salon || !salon.owner_id || salon.is_active === false || salon.is_claimed === false) {
    return fail("Ce salon ne prend pas de réservation en ligne.", 404)
  }
  // Une réservation de plusieurs prestations compte une seule fois (même instant de création)
  if (new Set((recentRes.data || []).map((a) => a.created_at)).size >= MAX_REQUESTS_PER_PHONE) {
    return fail('Vous avez déjà plusieurs réservations récentes avec ce numéro. Contactez le salon directement.', 429)
  }

  // Cliente bloquée par le salon (par numéro, ou par le numéro de son compte)
  const blocked = blackRes.data || []
  let isBlocked = blocked.some((b) => normalizePhone(b.phone) === phone)
  const blockedAccounts = blocked.map((b) => b.client_id).filter(Boolean)
  if (!isBlocked && blockedAccounts.length > 0) {
    const { data: profs, error } = await admin.from('profiles').select('phone').in('id', blockedAccounts)
    if (error) return fail('Réservation impossible pour le moment. Réessayez plus tard.', 500)
    isBlocked = (profs || []).some((p) => normalizePhone(p.phone) === phone)
  }
  if (isBlocked) return fail("Ce salon n'accepte pas de réservation en ligne pour ce numéro. Contactez-le directement.", 403)

  // Chaque prestation à la suite de la précédente
  const rows: Record<string, unknown>[] = []
  const taken: { staff: string; slot: Interval }[] = (busyRes.data || []).map((a) => ({
    staff: a.staff_member_id,
    slot: { start: toMinutes(a.start_time), end: a.end_time ? toMinutes(a.end_time) : toMinutes(a.start_time) + 30 },
  }))
  let cursor = toMinutes(body.time)
  for (const item of items) {
    const service = (servicesRes.data || []).find((s) => s.id === item.serviceId)
    const member = (staffRes.data || []).find((s) => s.id === item.staffId)
    const duration = Number(service?.duration)
    const skills: string[] = Array.isArray(member?.specialties) ? member!.specialties : member?.specialties ? [member.specialties] : []
    if (!service || !member || !skills.includes(service.id) || !(duration > 0)) {
      return fail("Cette prestation n'est plus proposée. Rechargez la page.", 409)
    }
    const slot = { start: cursor, end: cursor + duration }
    const openings = (slotsRes.data || []).filter((o) => o.staff_member_id === member.id)
    const onLeave = (offRes.data || []).some((o) => o.staff_member_id === member.id)
    if (onLeave || !fitsOpening(slot, openings) || taken.some((t) => t.staff === member.id && overlaps(slot, t.slot))) {
      return fail(TAKEN, 409)
    }
    taken.push({ staff: member.id, slot })
    rows.push({
      establishment_id: salon.id,
      client_id: null,
      guest_name: name,
      guest_phone: phone,
      staff_member_id: member.id,
      service_id: service.id,
      appointment_date: date,
      start_time: toTime(slot.start),
      end_time: toTime(slot.end),
      client_notes: notes ? `${GUEST_NOTE} ${notes}` : GUEST_NOTE,
      total_price: effectivePrice(service),
      status: 'confirmed', // pas de validation par le salon
    })
    cursor = slot.end
  }

  // Un seul insert : toutes les prestations sont créées, ou aucune
  const { data: created, error: insertError } = await admin.from('appointments').insert(rows).select('id')
  if (insertError) {
    console.error('Réservation sans compte :', insertError.message)
    return fail('Réservation impossible pour le moment. Réessayez plus tard.', 500)
  }
  return NextResponse.json({ ok: true, ids: (created || []).map((c) => c.id) })
}
