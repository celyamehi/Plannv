// Suppression définitive d'un compte par un admin (salon compris). Les écritures passent par la clé service.
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, requireAdmin, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'

export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export async function DELETE(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE.clone()
  const auth = await requireAdmin(admin, request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const userId: string = typeof body.userId === 'string' ? body.userId : ''
  if (!UUID_RE.test(userId)) return NextResponse.json({ error: 'Compte invalide.' }, { status: 400 })

  const { data: target, error: targetError } = await admin.from('profiles').select('id, user_type, email, full_name').eq('id', userId).maybeSingle()
  if (targetError) return NextResponse.json({ error: 'Lecture du compte impossible.' }, { status: 500 })
  if (!target) return NextResponse.json({ error: 'Compte introuvable.' }, { status: 404 })
  if (target.user_type === 'admin' || userId === auth.userId) {
    return NextResponse.json({ error: 'Un compte admin ne peut pas être supprimé ici.' }, { status: 403 })
  }

  const fail = (step: string, message: string) => {
    console.error('Suppression de compte -', step, ':', message)
    return NextResponse.json({ error: `Suppression interrompue (${step}). Le compte n'est pas entièrement supprimé, réessayez.` }, { status: 500 })
  }

  // Salons du compte, du plus dépendant au moins dépendant
  const { data: salons, error: salonsError } = await admin.from('establishments').select('id, name').eq('owner_id', userId)
  if (salonsError) return fail('salons', salonsError.message)
  const ids = (salons || []).map((s) => s.id)
  if (ids.length > 0) {
    for (const table of ['transactions', 'reviews', 'appointments', 'client_blacklist', 'favorites', 'services', 'staff_members'] as const) {
      const { error } = await admin.from(table).delete().in('establishment_id', ids)
      if (error) return fail(table, error.message)
    }
    const { error } = await admin.from('establishments').delete().in('id', ids)
    if (error) return fail('salon', error.message)
  }

  // Rendez-vous pris ailleurs comme cliente : les autres salons gardent l'historique, sans nom ni téléphone
  const { error: aptError } = await admin
    .from('appointments')
    .update({ client_id: null, guest_name: 'Cliente supprimée', guest_phone: '', client_notes: null })
    .eq('client_id', userId)
  if (aptError) return fail('rendez-vous', aptError.message)

  for (const [table, column] of [['reviews', 'client_id'], ['favorites', 'client_id'], ['subscriptions', 'user_id']] as const) {
    const { error } = await admin.from(table).delete().eq(column, userId)
    if (error) return fail(table, error.message)
  }
  await admin.from('admin_logs').update({ target_user_id: null }).eq('target_user_id', userId)

  const { error: profileError } = await admin.from('profiles').delete().eq('id', userId)
  if (profileError) return fail('profil', profileError.message)
  const { error: deleteError } = await admin.auth.admin.deleteUser(userId)
  if (deleteError) return fail('connexion', deleteError.message)

  await admin.from('admin_logs').insert({
    admin_id: auth.userId,
    action: 'delete_user',
    target_user_id: null,
    target_type: 'user',
    details: { deleted_user_id: userId, user_email: target.email, user_name: target.full_name, salons: (salons || []).map((s) => s.name) },
  })
  return NextResponse.json({ ok: true })
}
