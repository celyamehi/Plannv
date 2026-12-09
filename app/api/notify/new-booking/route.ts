// Prévient la gérante par email quand une cliente réserve en ligne.
// Appelé par la page de réservation juste après la création du / des rendez-vous.
// Protection : seulement des RDV confirmés créés il y a moins de 10 minutes.
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, SITE_URL } from '@/lib/server/supabase-admin'
import { sendEmail, emailLayout, escapeHtml } from '@/lib/email/send'
import { createNotification } from '@/lib/server/notifications'

export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f-]{36}$/i

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return NextResponse.json({ ok: false, skipped: 'service key missing' })

  const body = await request.json().catch(() => ({}))
  const ids: string[] = (Array.isArray(body.appointmentIds) ? body.appointmentIds : [body.appointmentId])
    .filter((x: unknown): x is string => typeof x === 'string' && UUID_RE.test(x))
    .slice(0, 10)
  if (ids.length === 0) return NextResponse.json({ error: 'Rendez-vous manquant.' }, { status: 400 })

  const since = new Date(Date.now() - 10 * 60 * 1000).toISOString()
  const { data: apts } = await admin
    .from('appointments')
    .select('id, appointment_date, start_time, status, total_price, guest_name, client_id, client_notes, created_at, establishment_id, services(name), staff_members(first_name)')
    .in('id', ids)
    .eq('status', 'confirmed')
    .gte('created_at', since)
    .order('start_time', { ascending: true })
  if (!apts || apts.length === 0) return NextResponse.json({ ok: true, sent: false })

  const { data: salon } = await admin
    .from('establishments')
    .select('name, owner_id')
    .eq('id', apts[0].establishment_id)
    .single()
  if (!salon?.owner_id) return NextResponse.json({ ok: true, sent: false })
  // Notification dans l'application (cloche), même si l'email ne part pas
  const first = apts[0]
  let bellName = first.guest_name || 'Une cliente'
  if (first.client_id) {
    const { data: c } = await admin.from('profiles').select('full_name').eq('id', first.client_id).single()
    if (c?.full_name) bellName = c.full_name
  }
  const bellDate = new Date(first.appointment_date + 'T00:00:00').toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })
  await createNotification(admin, {
    userId: salon.owner_id,
    kind: 'new_booking',
    title: `Nouvelle réservation : ${bellName}`,
    body: `${bellDate} à ${String(first.start_time).slice(0, 5)}`,
    link: '/professional/appointments',
    appointmentId: first.id,
  })

  const { data: owner } = await admin.from('profiles').select('email, full_name').eq('id', salon.owner_id).single()
  if (!owner?.email) return NextResponse.json({ ok: true, sent: false })

  // Nom de la cliente
  let clientName = apts[0].guest_name || 'Une cliente'
  if (apts[0].client_id) {
    const { data: c } = await admin.from('profiles').select('full_name').eq('id', apts[0].client_id).single()
    if (c?.full_name) clientName = c.full_name
  }

  const one = (v: any) => (Array.isArray(v) ? v[0] : v)
  const dateLabel = new Date(apts[0].appointment_date + 'T00:00:00').toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const lines = apts
    .map((a) => {
      const service = one(a.services)?.name || 'Prestation'
      const staff = one(a.staff_members)?.first_name
      return `<li>${escapeHtml(String(a.start_time).slice(0, 5))} · ${escapeHtml(service)}${staff ? ` avec ${escapeHtml(staff)}` : ''}${a.total_price ? ` · ${Math.round(Number(a.total_price))} DA` : ''}</li>`
    })
    .join('')
  const notes = apts.find((a) => a.client_notes)?.client_notes

  const res = await sendEmail({
    to: owner.email,
    subject: `Nouvelle réservation : ${clientName}, ${dateLabel}`,
    html: emailLayout(
      'Nouvelle réservation',
      `<p><strong>${escapeHtml(clientName)}</strong> a réservé chez ${escapeHtml(salon.name)} le <strong>${escapeHtml(dateLabel)}</strong> :</p>
       <ul>${lines}</ul>
       ${notes ? `<p>Note de la cliente : « ${escapeHtml(notes)} »</p>` : ''}
       <p>Le rendez-vous est réservé dans votre planning. Appelez la cliente la veille pour le confirmer. En cas d'empêchement, annulez-le depuis votre espace et prévenez la cliente.</p>`,
      { label: 'Voir le rendez-vous', url: `${SITE_URL}/professional/pro-dashboard` }
    ),
  })
  return NextResponse.json({ ok: true, sent: res.success })
}
