// Crée le rappel « rendez-vous demain » dans le compte de la cliente connectée.
// Appelé par l'application à l'ouverture : pas besoin de tâche planifiée. Idempotent.
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, getRequestUser, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'
import { createNotification, tomorrowInAlgiers } from '@/lib/server/notifications'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE

  const user = await getRequestUser(admin, request)
  if (!user) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 })

  const { data: apts, error } = await admin
    .from('appointments')
    .select('id, start_time, services(name), establishments(name)')
    .eq('client_id', user.id)
    .eq('appointment_date', tomorrowInAlgiers())
    .eq('status', 'confirmed')
  if (error) return NextResponse.json({ error: 'Lecture impossible.' }, { status: 500 })

  const one = (v: any) => (Array.isArray(v) ? v[0] : v)
  let created = 0
  for (const a of apts ?? []) {
    const time = String(a.start_time).slice(0, 5)
    const salon = one(a.establishments)?.name
    const service = one(a.services)?.name
    const ok = await createNotification(admin, {
      userId: user.id,
      kind: 'reminder',
      title: `Rendez-vous demain à ${time}`,
      body: [service, salon && `chez ${salon}`].filter(Boolean).join(' '),
      link: '/client/appointments',
      appointmentId: a.id,
    })
    if (ok) created++
  }
  return NextResponse.json({ ok: true, checked: apts?.length ?? 0, created })
}
