// Prévient le salon quand une cliente annule ou déplace son rendez-vous.
import { NextRequest, NextResponse } from 'next/server'
import { getRequestUser, getServiceClient, SERVICE_UNAVAILABLE, SITE_URL } from '@/lib/server/supabase-admin'
import { sendEmail, emailLayout, escapeHtml } from '@/lib/email/send'
import { checkRateLimit } from '@/lib/rate-limiter'

export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE.clone()
  const user = await getRequestUser(admin, request)
  if (!user) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 })
  if (!checkRateLimit(`notify-change:${user.id}`, 10, 60 * 60 * 1000).allowed) return NextResponse.json({ ok: true, sent: false })

  const body = await request.json().catch(() => ({}))
  if (typeof body.appointmentId !== 'string' || !UUID_RE.test(body.appointmentId)) {
    return NextResponse.json({ error: 'Rendez-vous invalide.' }, { status: 400 })
  }
  const { data: apt } = await admin
    .from('appointments')
    .select('status, client_id, appointment_date, start_time, establishment_id, services(name)')
    .eq('id', body.appointmentId)
    .maybeSingle()
  if (!apt || apt.client_id !== user.id || !['confirmed', 'cancelled'].includes(apt.status)) {
    return NextResponse.json({ error: 'Rendez-vous introuvable.' }, { status: 404 })
  }

  const { data: salon } = await admin.from('establishments').select('name, owner_id').eq('id', apt.establishment_id).single()
  if (!salon?.owner_id) return NextResponse.json({ ok: true, sent: false })
  const [{ data: owner }, { data: client }] = await Promise.all([
    admin.from('profiles').select('email').eq('id', salon.owner_id).single(),
    admin.from('profiles').select('full_name').eq('id', user.id).single(),
  ])
  if (!owner?.email) return NextResponse.json({ ok: true, sent: false })

  const name = client?.full_name || 'Une cliente'
  const service: any = Array.isArray(apt.services) ? apt.services[0] : apt.services
  const when = `${new Date(apt.appointment_date + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })} à ${String(apt.start_time).slice(0, 5)}`
  const cancelled = apt.status === 'cancelled'
  const title = cancelled ? 'Rendez-vous annulé' : 'Rendez-vous déplacé'
  const res = await sendEmail({
    to: owner.email,
    subject: `${title} : ${name}`,
    html: emailLayout(
      title,
      cancelled
        ? `<p><strong>${escapeHtml(name)}</strong> a annulé son rendez-vous du <strong>${escapeHtml(when)}</strong> (${escapeHtml(service?.name || 'prestation')}). Le créneau est de nouveau libre.</p>`
        : `<p><strong>${escapeHtml(name)}</strong> a déplacé son rendez-vous (${escapeHtml(service?.name || 'prestation')}) au <strong>${escapeHtml(when)}</strong>.</p>`,
      { label: 'Voir mon planning', url: `${SITE_URL}/professional/appointments` }
    ),
  })
  return NextResponse.json({ ok: true, sent: res.success })
}
