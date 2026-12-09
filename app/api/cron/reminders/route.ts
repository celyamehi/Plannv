// Rappels « rendez-vous demain » envoyés chaque jour, même si personne n'ouvre le site.
// Appelé par le workflow GitHub Actions (.github/workflows/rappels.yml) avec le secret CRON_SECRET.
// Pour chaque rendez-vous de demain : notification dans le compte de la cliente + email,
// et notification + récapitulatif par email pour le salon. Une seule fois par rendez-vous.
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, SERVICE_UNAVAILABLE, SITE_URL } from '@/lib/server/supabase-admin'
import { createNotification, tomorrowInAlgiers } from '@/lib/server/notifications'
import { sendEmail, emailLayout, escapeHtml } from '@/lib/email/send'

export const dynamic = 'force-dynamic'
export const maxDuration = 60

const one = (v: any) => (Array.isArray(v) ? v[0] : v)

export async function POST(request: NextRequest) {
  const secret = process.env.CRON_SECRET
  if (!secret) return NextResponse.json({ error: 'CRON_SECRET manquant.' }, { status: 503 })
  if (request.headers.get('authorization') !== `Bearer ${secret}`) {
    return NextResponse.json({ error: 'Non autorisé.' }, { status: 401 })
  }
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE

  const tomorrow = tomorrowInAlgiers()
  const { data: apts, error } = await admin
    .from('appointments')
    .select('id, start_time, client_id, guest_name, services(name), staff_members(first_name), establishments(name, owner_id)')
    .eq('appointment_date', tomorrow)
    .eq('status', 'confirmed')
  if (error) return NextResponse.json({ error: 'Lecture impossible.' }, { status: 500 })

  // Emails et noms des comptes concernés (clientes et propriétaires)
  const profileIds = new Set<string>()
  for (const a of apts ?? []) {
    const salon = one(a.establishments)
    if (a.client_id) profileIds.add(a.client_id)
    if (salon?.owner_id) profileIds.add(salon.owner_id)
  }
  const profiles = new Map<string, { email: string | null; full_name: string | null }>()
  if (profileIds.size > 0) {
    const { data } = await admin.from('profiles').select('id, email, full_name').in('id', [...profileIds])
    for (const p of data ?? []) profiles.set(p.id, { email: p.email, full_name: p.full_name })
  }

  let clientEmails = 0
  let salonEmails = 0
  const digests = new Map<string, { salonName: string; items: string[] }>()

  for (const a of apts ?? []) {
    const salon = one(a.establishments)
    const time = String(a.start_time).slice(0, 5)
    const service = one(a.services)?.name || 'Prestation'
    const staff = one(a.staff_members)?.first_name
    const salonName = salon?.name || 'votre salon'
    const clientName = (a.client_id && profiles.get(a.client_id)?.full_name) || a.guest_name || 'Une cliente'

    // Cliente (compte Kalendo uniquement : sans compte, pas d'email ni de notification possibles)
    if (a.client_id) {
      const newly = await createNotification(admin, {
        userId: a.client_id,
        kind: 'reminder',
        title: `Rendez-vous demain à ${time}`,
        body: `${service} chez ${salonName}`,
        link: '/client/appointments',
        appointmentId: a.id,
      })
      const email = profiles.get(a.client_id)?.email
      if (newly && email) {
        const r = await sendEmail({
          to: email,
          subject: `Rappel : rendez-vous demain à ${time} chez ${salonName}`,
          html: emailLayout(
            'Rappel de rendez-vous',
            `<p>Bonjour${profiles.get(a.client_id)?.full_name ? ` ${escapeHtml(profiles.get(a.client_id)!.full_name!)}` : ''},</p>
             <p>Votre rendez-vous est <strong>demain à ${escapeHtml(time)}</strong> chez <strong>${escapeHtml(salonName)}</strong> :</p>
             <p>${escapeHtml(service)}${staff ? ` avec ${escapeHtml(staff)}` : ''}</p>
             <p>Pour modifier ou annuler, rendez-vous dans votre espace.</p>`,
            { label: 'Voir mes rendez-vous', url: `${SITE_URL}/client/appointments` }
          ),
        })
        if (r.success) clientEmails++
      }
    }

    // Salon : notification par rendez-vous + un seul récapitulatif par email
    const ownerId = salon?.owner_id as string | undefined
    if (ownerId) {
      const newly = await createNotification(admin, {
        userId: ownerId,
        kind: 'reminder',
        title: `Demain ${time} : ${clientName}`,
        body: `${service}${staff ? ` avec ${staff}` : ''}`,
        link: '/professional/appointments',
        appointmentId: a.id,
      })
      if (newly) {
        const d = digests.get(ownerId) ?? { salonName, items: [] as string[] }
        d.items.push(`<li>${escapeHtml(time)} · ${escapeHtml(clientName)} · ${escapeHtml(service)}${staff ? ` avec ${escapeHtml(staff)}` : ''}</li>`)
        digests.set(ownerId, d)
      }
    }
  }

  for (const [ownerId, d] of digests) {
    const email = profiles.get(ownerId)?.email
    if (!email) continue
    const n = d.items.length
    const r = await sendEmail({
      to: email,
      subject: `Demain chez ${d.salonName} : ${n} rendez-vous`,
      html: emailLayout(
        'Rendez-vous de demain',
        `<p>Demain, vous avez <strong>${n} rendez-vous</strong> chez ${escapeHtml(d.salonName)} :</p>
         <ul>${d.items.join('')}</ul>`,
        { label: 'Ouvrir mon planning', url: `${SITE_URL}/professional/appointments` }
      ),
    })
    if (r.success) salonEmails++
  }

  return NextResponse.json({
    ok: true,
    date: tomorrow,
    appointments: apts?.length ?? 0,
    clientEmails,
    salonEmails,
  })
}
