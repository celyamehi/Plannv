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
    const { data: refused } = await admin.from('establishment_claims').select('user_id').eq('id', body.claimId).maybeSingle()
    const { error } = await admin
      .from('establishment_claims')
      .update({ status: 'rejected', reviewed_by: auth.userId, reviewed_at: now.toISOString() })
      .eq('id', body.claimId)
    if (error) return NextResponse.json({ error: error.message }, { status: 500 })
    if (refused?.user_id) await removePendingAccount(admin, refused.user_id, auth.userId)
    return NextResponse.json({ ok: true })
  }

  if (action === 'approve') {
    const { data: pending } = await admin
      .from('establishment_claims')
      .select('id, user_id, status, email, first_name, establishment_id')
      .eq('id', body.claimId)
      .maybeSingle()
    const offre = body.offre === 'gerante' || body.offre === 'equipe' ? body.offre : 'solo'
    if (pending?.status === 'pending' && pending.user_id) return activateForAccount(admin, pending, auth.userId, offre)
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

/** Nouveau parcours : la gérante a déjà son compte. On lui rattache le salon, on l'active et l'essai démarre. */
async function activateForAccount(admin: any, claim: any, adminId: string, offre: 'solo' | 'gerante' | 'equipe') {
  const now = new Date()
  const userId = claim.user_id as string

  const { data: owned } = await admin.from('establishments').select('id').eq('owner_id', userId).limit(1)
  if (owned && owned.length > 0) return NextResponse.json({ error: 'Ce compte gère déjà un salon.' }, { status: 409 })

  // Essai de 30 jours à partir de la validation (sans écraser un abonnement existant)
  const { data: profile } = await admin.from('profiles').select('id, user_type, subscription_status').eq('id', userId).maybeSingle()
  const trialEnds = new Date(now.getTime() + 30 * 86400000).toISOString()
  const fields: Record<string, unknown> = {
    ...(profile?.user_type === 'admin' ? {} : { user_type: 'professional' }),
    offre,
    ...(!profile?.subscription_status || profile.subscription_status === 'pending'
      ? { subscription_status: 'trial', trial_ends_at: trialEnds, subscription_ends_at: trialEnds }
      : {}),
  }
  const profileRes = profile
    ? await admin.from('profiles').update(fields).eq('id', userId)
    : await admin.from('profiles').insert({ id: userId, email: claim.email, ...fields })
  if (profileRes.error) return NextResponse.json({ error: 'Profil : ' + profileRes.error.message }, { status: 500 })

  const { data: salon, error: estError } = await admin
    .from('establishments')
    .update({ owner_id: userId, is_claimed: true, claimed_at: now.toISOString(), is_active: true })
    .eq('id', claim.establishment_id)
    .eq('is_claimed', false)
    .select('name, slug')
    .maybeSingle()
  if (estError || !salon) return NextResponse.json({ error: estError?.message || 'Ce salon a déjà une gérante.' }, { status: 409 })

  await admin
    .from('establishment_claims')
    .update({ status: 'completed', reviewed_by: adminId, reviewed_at: now.toISOString(), completed_by: userId, completed_at: now.toISOString() })
    .eq('id', claim.id)
  await admin
    .from('establishment_claims')
    .update({ status: 'expired' })
    .eq('establishment_id', claim.establishment_id)
    .in('status', ['pending', 'approved'])

  let emailSent = false
  if (claim.email) {
    const res = await sendEmail({
      to: claim.email,
      subject: `${salon.name} est activé sur Kalendo`,
      html: emailLayout(
        'Votre salon est activé',
        `<p>Bonjour${claim.first_name ? ' ' + escapeHtml(claim.first_name) : ''},</p>
         <p>Nous avons vérifié votre demande : <strong>${escapeHtml(salon.name)}</strong> est maintenant à vous sur Kalendo.</p>
         <p>Ajoutez vos prestations et vos horaires pour recevoir des réservations en ligne, 24h/24. Vos 30 jours d'essai gratuit commencent aujourd'hui.</p>`,
        { label: 'Ouvrir mon espace', url: `${SITE_URL}/professional/pro-dashboard` }
      ),
    })
    emailSent = res.success
  }
  return NextResponse.json({ ok: true, activated: true, emailSent, salonName: salon.name })
}

/**
 * Demande refusée : si le compte n'a jamais été activé et ne gère aucun salon, on le supprime aussi.
 * Ne bloque jamais le refus : en cas d'échec, le compte reste et on le note dans les logs.
 */
async function removePendingAccount(admin: any, userId: string, adminId: string) {
  try {
    const { data: profile } = await admin.from('profiles').select('id, user_type, subscription_status, email').eq('id', userId).maybeSingle()
    if (!profile || profile.user_type !== 'professional' || profile.subscription_status !== 'pending') return
    const { data: owned } = await admin.from('establishments').select('id').eq('owner_id', userId).limit(1)
    if (owned && owned.length > 0) return

    const { error: profileError } = await admin.from('profiles').delete().eq('id', userId)
    if (profileError) return console.error('Refus : suppression du profil impossible :', profileError.message)
    const { error: authError } = await admin.auth.admin.deleteUser(userId)
    if (authError) return console.error('Refus : suppression de la connexion impossible :', authError.message)

    await admin.from('admin_logs').insert({
      admin_id: adminId,
      action: 'delete_user',
      target_user_id: null,
      target_type: 'user',
      details: { deleted_user_id: userId, user_email: profile.email, reason: 'demande_refusee' },
    })
  } catch (e: any) {
    console.error('Refus : suppression du compte en erreur :', e?.message)
  }
}
