// Salon préinscrit : la gérante crée son compte puis envoie sa demande (POST).
// Le salon lui est rattaché et activé seulement après la vérification par Kalendo.
// GET ?token= : lien de finalisation de l'ancien parcours (invitations).
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, getRequestUser, SERVICE_UNAVAILABLE, SITE_URL } from '@/lib/server/supabase-admin'
import { normalizePhone } from '@/lib/phone'
import { sendEmail, emailLayout, escapeHtml } from '@/lib/email/send'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE

  const body = await request.json().catch(() => ({}))

  // Qui demande ? Un compte connecté, ou un compte créé à l'instant (confirmation d'email en attente)
  let user = await getRequestUser(admin, request)
  if (!user && body.userId) {
    const { data } = await admin.auth.admin.getUserById(String(body.userId))
    const candidate = data?.user
    if (candidate && Date.now() - new Date(candidate.created_at).getTime() < 60 * 60 * 1000) user = candidate
  }
  if (!user || !user.email) return NextResponse.json({ error: 'Créez votre compte ou connectez-vous pour continuer.' }, { status: 401 })

  const fullName = String(body.fullName || user.user_metadata?.full_name || '').trim().slice(0, 160)
  const phone = normalizePhone(body.phone || user.user_metadata?.phone)
  if (!fullName) return NextResponse.json({ error: 'Indiquez votre nom complet.' }, { status: 400 })
  if (!phone) return NextResponse.json({ error: 'Numéro de téléphone invalide (ex : 0551 23 45 67).' }, { status: 400 })

  const { data: salon } = await admin
    .from('establishments')
    .select('id, name, city, is_claimed')
    .eq('id', body.establishmentId)
    .maybeSingle()
  if (!salon) return NextResponse.json({ error: 'Salon introuvable.' }, { status: 404 })
  if (salon.is_claimed) return NextResponse.json({ error: 'Ce salon a déjà une gérante sur Kalendo.' }, { status: 409 })

  // Un compte = un salon
  const { data: owned } = await admin.from('establishments').select('id').eq('owner_id', user.id).limit(1)
  if (owned && owned.length > 0) {
    return NextResponse.json({ error: 'Ce compte gère déjà un salon. Utilisez une autre adresse email.' }, { status: 409 })
  }

  const { data: mine } = await admin
    .from('establishment_claims')
    .select('id, establishment_id')
    .eq('user_id', user.id)
    .eq('status', 'pending')
    .maybeSingle()
  if (mine) {
    if (mine.establishment_id === salon.id) return NextResponse.json({ ok: true, alreadySent: true })
    return NextResponse.json({ error: 'Vous avez déjà une demande en cours pour un autre salon.' }, { status: 409 })
  }

  const [firstName, ...rest] = fullName.split(/\s+/)
  const { error } = await admin.from('establishment_claims').insert({
    establishment_id: salon.id,
    kind: 'request',
    status: 'pending',
    user_id: user.id,
    first_name: firstName,
    last_name: rest.join(' ') || null,
    email: user.email.toLowerCase(),
    phone,
  })
  if (error) {
    if (error.code === '23505') {
      return NextResponse.json(
        { error: 'Une autre personne a déjà demandé ce salon. Si vous en êtes la gérante, écrivez-nous à kalendodz@gmail.com.' },
        { status: 409 }
      )
    }
    return NextResponse.json({ error: 'Envoi impossible pour le moment.' }, { status: 500 })
  }

  // Compte pro, sans essai : l'essai de 30 jours démarre à la validation
  const { data: profile } = await admin.from('profiles').select('id, user_type').eq('id', user.id).maybeSingle()
  const fields = { full_name: fullName, phone, ...(profile?.user_type === 'admin' ? {} : { user_type: 'professional' }) }
  if (profile) await admin.from('profiles').update(fields).eq('id', user.id)
  else await admin.from('profiles').insert({ id: user.id, email: user.email, ...fields })

  // Prévenir l'équipe Kalendo (non bloquant)
  sendEmail({
    to: process.env.ADMIN_NOTIFICATION_EMAIL || 'kalendodz@gmail.com',
    subject: `Salon à valider : ${salon.name}`,
    html: emailLayout(
      'Une gérante a continué son inscription',
      `<p><strong>${escapeHtml(salon.name)}</strong> (${escapeHtml(salon.city || '')})</p>
       <p>${escapeHtml(fullName)}<br>${escapeHtml(user.email)}<br>${escapeHtml(phone)}</p>
       <p>Appelez-la pour vérifier qu'elle gère bien le salon, puis validez : son salon sera activé.</p>`,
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
