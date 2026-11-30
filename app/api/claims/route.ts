// Public : envoyer une demande de revendication (GET ?token= pour lire un lien de finalisation).
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, SERVICE_UNAVAILABLE, SITE_URL } from '@/lib/server/supabase-admin'
import { normalizePhone } from '@/lib/phone'
import { sendEmail, emailLayout, escapeHtml } from '@/lib/email/send'

export const dynamic = 'force-dynamic'

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE

  const body = await request.json().catch(() => ({}))
  const firstName = String(body.firstName || '').trim().slice(0, 80)
  const lastName = String(body.lastName || '').trim().slice(0, 80)
  const email = String(body.email || '').trim().toLowerCase().slice(0, 160)
  const phone = normalizePhone(body.phone)

  if (!firstName || !lastName) return NextResponse.json({ error: 'Indiquez votre nom et votre prénom.' }, { status: 400 })
  if (!EMAIL_RE.test(email)) return NextResponse.json({ error: 'Adresse email invalide.' }, { status: 400 })
  if (!phone) return NextResponse.json({ error: 'Numéro de téléphone invalide (ex : 0551 23 45 67).' }, { status: 400 })

  const { data: salon } = await admin
    .from('establishments')
    .select('id, name, city, is_claimed')
    .eq('id', body.establishmentId)
    .single()
  if (!salon) return NextResponse.json({ error: 'Salon introuvable.' }, { status: 404 })
  if (salon.is_claimed) return NextResponse.json({ error: 'Ce salon a déjà été revendiqué.' }, { status: 409 })

  // Limiter les abus : pas plus de 5 demandes en attente par salon, une seule par email
  const { data: pending } = await admin
    .from('establishment_claims')
    .select('id, email')
    .eq('establishment_id', salon.id)
    .eq('status', 'pending')
  if ((pending || []).some((p) => p.email === email)) {
    return NextResponse.json({ ok: true, alreadySent: true })
  }
  if ((pending || []).length >= 5) {
    return NextResponse.json({ error: 'Trop de demandes pour ce salon. Écrivez-nous à kalendodz@gmail.com.' }, { status: 429 })
  }

  const { error } = await admin.from('establishment_claims').insert({
    establishment_id: salon.id,
    kind: 'request',
    status: 'pending',
    first_name: firstName,
    last_name: lastName,
    email,
    phone,
  })
  if (error) return NextResponse.json({ error: 'Envoi impossible pour le moment.' }, { status: 500 })

  // Prévenir l'équipe Kalendo (non bloquant)
  sendEmail({
    to: process.env.ADMIN_NOTIFICATION_EMAIL || 'kalendodz@gmail.com',
    subject: `Nouvelle revendication : ${salon.name}`,
    html: emailLayout(
      'Nouvelle demande de revendication',
      `<p><strong>${escapeHtml(salon.name)}</strong> (${escapeHtml(salon.city || '')})</p>
       <p>${escapeHtml(firstName)} ${escapeHtml(lastName)}<br>${escapeHtml(email)}<br>${escapeHtml(phone)}</p>
       <p>Vérifiez par téléphone que cette personne gère bien le salon, puis validez la demande.</p>`,
      { label: 'Ouvrir la gestion des salons', url: `${SITE_URL}/admin/salons` }
    ),
  }).catch(() => {})

  return NextResponse.json({ ok: true })
}

export async function GET(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const token = request.nextUrl.searchParams.get('token') || ''
  if (!/^[0-9a-f-]{36}$/i.test(token)) return NextResponse.json({ valid: false, reason: 'Lien invalide.' })

  const { data: claim } = await admin
    .from('establishment_claims')
    .select('status, token_expires_at, first_name, last_name, email, phone, establishments(name, slug, city, is_claimed)')
    .eq('token', token)
    .maybeSingle()
  const salon: any = Array.isArray(claim?.establishments) ? claim?.establishments[0] : claim?.establishments
  if (!claim || !salon) return NextResponse.json({ valid: false, reason: 'Lien invalide.' })
  if (claim.status === 'completed' || salon.is_claimed) return NextResponse.json({ valid: false, reason: 'Ce salon a déjà été récupéré.' })
  if (claim.status !== 'approved') return NextResponse.json({ valid: false, reason: "Ce lien n'est pas actif." })
  if (claim.token_expires_at && new Date(claim.token_expires_at) < new Date()) {
    return NextResponse.json({ valid: false, reason: 'Ce lien a expiré. Demandez-en un nouveau à kalendodz@gmail.com.' })
  }
  return NextResponse.json({
    valid: true,
    salon: { name: salon.name, slug: salon.slug, city: salon.city },
    prefill: { firstName: claim.first_name, lastName: claim.last_name, email: claim.email, phone: claim.phone },
  })
}
