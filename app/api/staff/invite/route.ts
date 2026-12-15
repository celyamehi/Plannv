// La gérante invite une employée par email. Le lien est renvoyé pour qu'elle puisse aussi le copier.
// Réservé aux offres « gérante + employées » (3 max) et « équipe » (9 max), comptes liés ou invitations en attente.
import { randomBytes } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, getRequestUser, SERVICE_UNAVAILABLE, SITE_URL } from '@/lib/server/supabase-admin'
import { sendEmail, emailLayout, escapeHtml } from '@/lib/email/send'

export const dynamic = 'force-dynamic'

const MAX_EMPLOYEES: Record<string, number> = { gerante: 3, equipe: 9 }
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE

  const user = await getRequestUser(admin, request)
  if (!user) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const staffMemberId = typeof body.staffMemberId === 'string' ? body.staffMemberId : ''
  const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (!staffMemberId || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'Collaboratrice ou email invalide.' }, { status: 400 })
  }

  // La fiche doit appartenir à un salon dont l'utilisatrice est la propriétaire
  const { data: staff } = await admin
    .from('staff_members')
    .select('id, first_name, establishment_id, user_id, establishments(name, owner_id)')
    .eq('id', staffMemberId)
    .single()
  const salon = Array.isArray(staff?.establishments) ? staff?.establishments[0] : staff?.establishments
  if (!staff || !salon || salon.owner_id !== user.id) {
    return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 })
  }

  // Offre : l'offre solo n'a pas d'employées invitées
  const { data: owner } = await admin.from('profiles').select('offre').eq('id', user.id).single()
  const maxEmployees = owner?.offre ? MAX_EMPLOYEES[owner.offre] : undefined
  if (!maxEmployees) {
    return NextResponse.json(
      { error: "L'offre solo ne permet pas d'inviter d'employée. Passez à l'offre gérante ou équipe." },
      { status: 403 }
    )
  }

  // Limite : comptes liés + invitations en attente, toutes fiches confondues
  const { count: linked } = await admin
    .from('staff_members')
    .select('id', { count: 'exact', head: true })
    .eq('establishment_id', staff.establishment_id)
    .not('user_id', 'is', null)
    .eq('is_active', true) // une employée désactivée libère sa place
    .neq('user_id', user.id) // la propriétaire ne compte pas dans les employées
  const { count: pending } = await admin
    .from('staff_invitations')
    .select('id', { count: 'exact', head: true })
    .eq('establishment_id', staff.establishment_id)
    .is('accepted_at', null)
    .gt('expires_at', new Date().toISOString())
  if ((linked ?? 0) + (pending ?? 0) >= maxEmployees) {
    return NextResponse.json({ error: `Limite de ${maxEmployees} employées atteinte.` }, { status: 409 })
  }
  if (staff.user_id) {
    return NextResponse.json({ error: 'Cette collaboratrice a déjà un compte.' }, { status: 409 })
  }

  const token = randomBytes(24).toString('hex')
  const { error } = await admin.from('staff_invitations').insert({
    establishment_id: staff.establishment_id,
    staff_member_id: staff.id,
    email,
    token,
  })
  if (error) return NextResponse.json({ error: "Invitation impossible, réessayez." }, { status: 500 })

  const link = `${SITE_URL}/invitation/${token}`
  const sent = await sendEmail({
    to: email,
    subject: `${salon.name} vous invite à rejoindre son planning sur Kalendo`,
    html: emailLayout(
      'Invitation',
      `<p>Bonjour${staff.first_name ? ` ${escapeHtml(staff.first_name)}` : ''},</p>
       <p><strong>${escapeHtml(salon.name)}</strong> vous invite à gérer votre planning, vos rappels et votre caisse sur Kalendo.</p>
       <p>Le lien est valable 7 jours. Créez votre compte avec cette adresse email pour l'accepter.</p>`,
      { label: "Accepter l'invitation", url: link }
    ),
  })

  return NextResponse.json({ ok: true, link, emailSent: sent.success })
}
