// Admin : valider / refuser une demande de revendication, ou créer un lien d'invitation.
import { NextRequest, NextResponse } from 'next/server'
import { randomUUID } from 'crypto'
import { getServiceClient, requireAdmin, SERVICE_UNAVAILABLE, SITE_URL } from '@/lib/server/supabase-admin'
import { sendEmail, emailLayout, escapeHtml } from '@/lib/email/send'

export const dynamic = 'force-dynamic'

const LINK_DAYS = 14

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const auth = await requireAdmin(admin, request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const action = body.action as 'approve' | 'reject' | 'invite'
  const now = new Date()
  const expires = new Date(now.getTime() + LINK_DAYS * 86400000).toISOString()

  if (action === 'reject') {
    const { error } = await admin
      .from('establishment_claims')
      .update({ status: 'rejected', reviewed_by: auth.userId, reviewed_at: now.toISOString() })
      .eq('id', body.claimId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    return NextResponse.json({ ok: true })
  }

  let claim: any
  if (action === 'approve') {
    const { data, error } = await admin
      .from('establishment_claims')
      .update({ status: 'approved', token: randomUUID(), token_expires_at: expires, reviewed_by: auth.userId, reviewed_at: now.toISOString() })
      .eq('id', body.claimId)
      .eq('status', 'pending')
      .select('*, establishments(name, is_claimed)')
      .single()
    if (error || !data) return NextResponse.json({ error: error?.message || 'Demande introuvable ou déjà traitée.' }, { status: 400 })
    claim = data
  } else if (action === 'invite') {
    const { data: salon } = await admin.from('establishments').select('id, name, is_claimed').eq('id', body.establishmentId).single()
    if (!salon || salon.is_claimed) return NextResponse.json({ error: 'Salon introuvable ou déjà revendiqué.' }, { status: 400 })
    const { data, error } = await admin
      .from('establishment_claims')
      .insert({
        establishment_id: salon.id,
        kind: 'invite',
        status: 'approved',
        email: body.email || null,
        phone: body.phone || null,
        token: randomUUID(),
        token_expires_at: expires,
        reviewed_by: auth.userId,
        reviewed_at: now.toISOString(),
      })
      .select('*, establishments(name, is_claimed)')
      .single()
    if (error || !data) return NextResponse.json({ error: error?.message || 'Création impossible.' }, { status: 500 })
    claim = data
  } else {
    return NextResponse.json({ error: 'Action inconnue.' }, { status: 400 })
  }

  const salonName = claim.establishments?.name || 'votre salon'
  const link = `${SITE_URL}/revendiquer/finaliser?token=${claim.token}`
  let emailSent = false
  if (claim.email) {
    const res = await sendEmail({
      to: claim.email,
      subject: `Finalisez l'inscription de ${salonName} sur Kalendo`,
      html: emailLayout(
        `${escapeHtml(salonName)} vous attend sur Kalendo`,
        `<p>Bonjour${claim.first_name ? ' ' + escapeHtml(claim.first_name) : ''},</p>
         <p>La fiche de <strong>${escapeHtml(salonName)}</strong> est prête. Créez votre accès en 2 minutes pour la récupérer, ajouter vos prestations et recevoir des réservations en ligne, 24h/24.</p>
         <p>30 jours d'essai gratuit, sans engagement. Ce lien est personnel et valable ${LINK_DAYS} jours.</p>`,
        { label: 'Finaliser mon inscription', url: link }
      ),
    })
    emailSent = res.success
  }
  return NextResponse.json({ ok: true, link, emailSent, salonName })
}
