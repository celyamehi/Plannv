// Finalisation : rattacher le salon préinscrit au compte de la gérante.
// Accepte soit un utilisateur connecté (Authorization: Bearer), soit un compte tout juste créé (userId),
// dont l'email doit correspondre à celui de la demande.
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, getRequestUser, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'
import { normalizePhone } from '@/lib/phone'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const body = await request.json().catch(() => ({}))
  const token = String(body.token || '')
  if (!/^[0-9a-f-]{36}$/i.test(token)) return NextResponse.json({ error: 'Lien invalide.' }, { status: 400 })

  const { data: claim } = await admin
    .from('establishment_claims')
    .select('id, status, token_expires_at, email, establishment_id, establishments(id, slug, is_claimed)')
    .eq('token', token)
    .maybeSingle()
  const salon: any = Array.isArray(claim?.establishments) ? claim?.establishments[0] : claim?.establishments
  if (!claim || !salon || claim.status !== 'approved' || salon.is_claimed) {
    return NextResponse.json({ error: "Ce lien n'est plus valable." }, { status: 400 })
  }
  if (claim.token_expires_at && new Date(claim.token_expires_at) < new Date()) {
    return NextResponse.json({ error: 'Ce lien a expiré.' }, { status: 400 })
  }

  // Qui récupère le salon ?
  let user = await getRequestUser(admin, request)
  if (!user && body.userId) {
    const { data } = await admin.auth.admin.getUserById(String(body.userId))
    const candidate = data?.user
    const fresh = candidate && Date.now() - new Date(candidate.created_at).getTime() < 60 * 60 * 1000
    const sameEmail = !claim.email || candidate?.email?.toLowerCase() === claim.email.toLowerCase()
    if (candidate && fresh && sameEmail) user = candidate
  }
  if (!user) return NextResponse.json({ error: 'Connectez-vous ou créez votre compte pour continuer.' }, { status: 401 })

  // Un compte = un salon
  const { data: owned } = await admin.from('establishments').select('id').eq('owner_id', user.id).limit(1)
  if (owned && owned.length > 0) {
    return NextResponse.json({ error: 'Ce compte gère déjà un salon. Utilisez une autre adresse email.' }, { status: 409 })
  }

  // Profil pro + 30 jours d'essai (sans écraser un abonnement existant)
  const { data: profile } = await admin
    .from('profiles')
    .select('id, subscription_status')
    .eq('id', user.id)
    .maybeSingle()
  const trialEnds = new Date(Date.now() + 30 * 86400000).toISOString()
  const fullName = String(body.fullName || user.user_metadata?.full_name || '').trim() || null
  const phone = normalizePhone(body.phone || user.user_metadata?.phone)
  const profileFields: Record<string, unknown> = {
    user_type: 'professional',
    ...(fullName ? { full_name: fullName } : {}),
    ...(phone ? { phone } : {}),
    ...(!profile?.subscription_status || profile.subscription_status === 'pending'
      ? { subscription_status: 'trial', trial_ends_at: trialEnds, subscription_ends_at: trialEnds }
      : {}),
  }
  const profileRes = profile
    ? await admin.from('profiles').update(profileFields).eq('id', user.id)
    : await admin.from('profiles').insert({ id: user.id, email: user.email, ...profileFields })
  if (profileRes.error) return NextResponse.json({ error: 'Profil : ' + profileRes.error.message }, { status: 500 })

  // Rattacher le salon (seulement s'il est toujours libre)
  const { data: updated, error: estError } = await admin
    .from('establishments')
    .update({ owner_id: user.id, is_claimed: true, claimed_at: new Date().toISOString() })
    .eq('id', salon.id)
    .eq('is_claimed', false)
    .select('slug')
    .maybeSingle()
  if (estError || !updated) return NextResponse.json({ error: 'Ce salon vient déjà d\'être récupéré.' }, { status: 409 })

  await admin
    .from('establishment_claims')
    .update({ status: 'completed', completed_by: user.id, completed_at: new Date().toISOString() })
    .eq('id', claim.id)
  // Les autres demandes pour ce salon n'ont plus lieu d'être
  await admin
    .from('establishment_claims')
    .update({ status: 'expired' })
    .eq('establishment_id', salon.id)
    .in('status', ['pending', 'approved'])

  return NextResponse.json({ ok: true, slug: updated.slug })
}
