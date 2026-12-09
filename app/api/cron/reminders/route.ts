// Rappels « rendez-vous demain » pour les clientes, envoyés chaque jour même si elles n'ouvrent pas le site.
// Appelé par le workflow GitHub Actions (.github/workflows/rappels.yml) avec le secret CRON_SECRET.
// Pour chaque rendez-vous confirmé de demain d'une cliente qui a un compte : notification dans son compte
// + email. Une seule fois par rendez-vous. Le salon, lui, est prévenu à chaque réservation (pas ici).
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
    .select('id, start_time, client_id, services(name), staff_members(first_name), establishments(name)')
    .eq('appointment_date', tomorrow)
    .eq('status', 'confirmed')
    .not('client_id', 'is', null)
  if (error) return NextResponse.json({ error: 'Lecture impossible.' }, { status: 500 })

  // Nom et email des clientes concernées
  const clientIds = [...new Set((apts ?? []).map((a) => a.client_id as string))]
  const profiles = new Map<string, { email: string | null; full_name: string | null }>()
  if (clientIds.length > 0) {
    const { data } = await admin.from('profiles').select('id, email, full_name').in('id', clientIds)
    for (const p of data ?? []) profiles.set(p.id, { email: p.email, full_name: p.full_name })
  }

  let clientEmails = 0

  for (const a of apts ?? []) {
    const salon = one(a.establishments)
    const time = String(a.start_time).slice(0, 5)
    const service = one(a.services)?.name || 'Prestation'
    const staff = one(a.staff_members)?.first_name
    const salonName = salon?.name || 'votre salon'
    const profile = profiles.get(a.client_id as string)

    const newly = await createNotification(admin, {
      userId: a.client_id as string,
      kind: 'reminder',
      title: `Rendez-vous demain à ${time}`,
      body: `${service} chez ${salonName}`,
      link: '/client/appointments',
      appointmentId: a.id,
    })
    if (newly && profile?.email) {
      const r = await sendEmail({
        to: profile.email,
        subject: `Rappel : rendez-vous demain à ${time} chez ${salonName}`,
        html: emailLayout(
          'Rappel de rendez-vous',
          `<p>Bonjour${profile.full_name ? ` ${escapeHtml(profile.full_name)}` : ''},</p>
           <p>Votre rendez-vous est <strong>demain à ${escapeHtml(time)}</strong> chez <strong>${escapeHtml(salonName)}</strong> :</p>
           <p>${escapeHtml(service)}${staff ? ` avec ${escapeHtml(staff)}` : ''}</p>
           <p>Pour modifier ou annuler, rendez-vous dans votre espace.</p>`,
          { label: 'Voir mes rendez-vous', url: `${SITE_URL}/client/appointments` }
        ),
      })
      if (r.success) clientEmails++
    }
  }

  return NextResponse.json({
    ok: true,
    date: tomorrow,
    appointments: apts?.length ?? 0,
    clientEmails,
  })
}
