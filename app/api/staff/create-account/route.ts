// La gérante crée directement le compte de son employée (email + mot de passe) : pas d'invitation à accepter.
// Réservé aux offres « gérante + employées » (3 max) et « équipe » (9 max).
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, getRequestUser, SERVICE_UNAVAILABLE, SITE_URL } from '@/lib/server/supabase-admin'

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
  const password = typeof body.password === 'string' ? body.password : ''
  if (!staffMemberId || !EMAIL_RE.test(email)) {
    return NextResponse.json({ error: 'Collaboratrice ou email invalide.' }, { status: 400 })
  }
  if (password.length < 8) {
    return NextResponse.json({ error: 'Le mot de passe doit contenir au moins 8 caractères.' }, { status: 400 })
  }

  // La fiche doit appartenir à un salon dont l'utilisatrice est la propriétaire
  const { data: staff } = await admin
    .from('staff_members')
    .select('id, first_name, establishment_id, user_id, establishments(owner_id)')
    .eq('id', staffMemberId)
    .single()
  const salon = Array.isArray(staff?.establishments) ? staff?.establishments[0] : staff?.establishments
  if (!staff || !salon || salon.owner_id !== user.id) {
    return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 })
  }
  if (staff.user_id) {
    return NextResponse.json({ error: 'Cette collaboratrice a déjà un compte.' }, { status: 409 })
  }

  // Offre : l'offre solo n'a pas d'employées
  const { data: owner } = await admin.from('profiles').select('offre').eq('id', user.id).single()
  const maxEmployees = owner?.offre ? MAX_EMPLOYEES[owner.offre] : undefined
  if (!maxEmployees) {
    return NextResponse.json(
      { error: "L'offre solo ne permet pas d'ajouter d'employée. Passez à l'offre gérante ou équipe." },
      { status: 403 }
    )
  }

  // Limite : comptes employées liés + invitations en attente, toutes fiches confondues
  const { count: linked } = await admin
    .from('staff_members')
    .select('id', { count: 'exact', head: true })
    .eq('establishment_id', staff.establishment_id)
    .not('user_id', 'is', null)
    .eq('is_active', true) // une employée désactivée libère sa place
    .neq('user_id', user.id)
  const { count: pending } = await admin
    .from('staff_invitations')
    .select('id', { count: 'exact', head: true })
    .eq('establishment_id', staff.establishment_id)
    .is('accepted_at', null)
    .gt('expires_at', new Date().toISOString())
  if ((linked ?? 0) + (pending ?? 0) >= maxEmployees) {
    return NextResponse.json({ error: `Limite de ${maxEmployees} employées atteinte.` }, { status: 409 })
  }

  // Création du compte, déjà confirmé : l'employée peut se connecter tout de suite
  const { data: created, error: createError } = await admin.auth.admin.createUser({
    email,
    password,
    email_confirm: true,
    user_metadata: { full_name: staff.first_name || '' },
  })
  if (createError || !created?.user) {
    const taken = /already|registered|exists/i.test(createError?.message || '')
    return NextResponse.json(
      { error: taken ? 'Cette adresse email a déjà un compte Kalendo.' : `Création du compte impossible : ${createError?.message || 'erreur inconnue'}` },
      { status: taken ? 409 : 500 }
    )
  }
  const employeeId = created.user.id

  // Profil professionnel (sans salon) : l'espace pro lui est ouvert, limité à ses pages.
  // Un profil peut déjà être créé automatiquement à la création du compte : on le met à jour.
  const { error: profileError } = await admin.from('profiles').upsert(
    {
      id: employeeId,
      email,
      full_name: staff.first_name || null,
      user_type: 'professional',
    },
    { onConflict: 'id' }
  )
  if (profileError) {
    await admin.auth.admin.deleteUser(employeeId)
    return NextResponse.json({ error: `Création du profil impossible : ${profileError.message}` }, { status: 500 })
  }

  // Liaison de la fiche à ce compte
  const { error: linkError } = await admin
    .from('staff_members')
    .update({ user_id: employeeId })
    .eq('id', staff.id)
    .is('user_id', null)
  if (linkError) {
    await admin.from('profiles').delete().eq('id', employeeId)
    await admin.auth.admin.deleteUser(employeeId)
    return NextResponse.json({ error: 'Liaison impossible, réessayez.' }, { status: 500 })
  }

  // Lien de connexion à donner à l'employée (les identifiants ne sont jamais dans l'URL)
  return NextResponse.json({ ok: true, email, link: `${SITE_URL}/login?type=professional` })
}
