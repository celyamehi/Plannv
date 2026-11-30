// Suppression définitive du compte d'une cliente (droit à l'effacement, loi 18-07).
// - Vérifie l'identité avec le jeton de session envoyé par le navigateur.
// - Anonymise ses rendez-vous (le salon garde son historique et sa caisse, sans nom ni téléphone).
// - Supprime avis, favoris, profil puis le compte de connexion.
// Nécessite SUPABASE_SERVICE_ROLE_KEY dans les variables d'environnement (Vercel).
import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!url || !serviceKey) {
    return NextResponse.json(
      { error: 'Suppression indisponible pour le moment. Écrivez-nous à kalendodz@gmail.com.' },
      { status: 503 }
    )
  }

  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 })

  const admin = createClient(url, serviceKey, { auth: { autoRefreshToken: false, persistSession: false } })

  const { data: userData, error: userError } = await admin.auth.getUser(token)
  const user = userData?.user
  if (userError || !user) return NextResponse.json({ error: 'Session invalide, reconnectez-vous.' }, { status: 401 })

  const { data: profile } = await admin.from('profiles').select('user_type').eq('id', user.id).single()
  if (profile?.user_type === 'professional') {
    // Un salon a des rendez-vous, une équipe, une caisse : suppression accompagnée
    return NextResponse.json(
      { error: 'Pour supprimer un compte professionnel, écrivez-nous à kalendodz@gmail.com.' },
      { status: 400 }
    )
  }

  // 1. Anonymiser les rendez-vous (garde l'historique du salon)
  const { error: aptError } = await admin
    .from('appointments')
    .update({ client_id: null, guest_name: 'Cliente supprimée', guest_phone: null, client_notes: null })
    .eq('client_id', user.id)
  if (aptError) {
    console.error('Suppression compte - anonymisation RDV :', aptError.message)
    return NextResponse.json({ error: 'Impossible de supprimer le compte pour le moment.' }, { status: 500 })
  }

  // 2. Avis, favoris, profils (tables optionnelles : on ignore celles qui n'existent pas)
  for (const [table, column] of [
    ['reviews', 'client_id'],
    ['favorites', 'client_id'],
    ['clients', 'id'],
    ['profiles', 'id'],
  ] as const) {
    const { error } = await admin.from(table).delete().eq(column, user.id)
    if (error && !/does not exist|schema cache/i.test(error.message)) {
      console.error(`Suppression compte - ${table} :`, error.message)
    }
  }

  // 3. Compte de connexion
  const { error: deleteError } = await admin.auth.admin.deleteUser(user.id)
  if (deleteError) {
    console.error('Suppression compte - auth :', deleteError.message)
    return NextResponse.json({ error: 'Impossible de supprimer le compte pour le moment.' }, { status: 500 })
  }

  return NextResponse.json({ ok: true })
}
