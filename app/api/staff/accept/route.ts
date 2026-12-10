// L'employée connectée accepte l'invitation : sa fiche collaboratrice est liée à son compte.
// Il faut que l'email du compte soit celui de l'invitation.
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, getRequestUser, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE

  const user = await getRequestUser(admin, request)
  if (!user || !user.email) return NextResponse.json({ error: 'Connectez-vous avec l’email invité.' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const token = typeof body.token === 'string' ? body.token : ''
  if (!/^[0-9a-f]{48}$/.test(token)) return NextResponse.json({ error: 'Lien invalide.' }, { status: 400 })

  const { data: inv } = await admin
    .from('staff_invitations')
    .select('id, establishment_id, staff_member_id, email, expires_at, accepted_at')
    .eq('token', token)
    .single()
  if (!inv || inv.accepted_at || new Date(inv.expires_at) < new Date()) {
    return NextResponse.json({ error: 'Invitation expirée ou déjà utilisée.' }, { status: 410 })
  }
  if (inv.email.toLowerCase() !== user.email.toLowerCase()) {
    return NextResponse.json({ error: 'Cette invitation est destinée à une autre adresse email.' }, { status: 403 })
  }

  const { error: linkError } = await admin
    .from('staff_members')
    .update({ user_id: user.id })
    .eq('id', inv.staff_member_id)
    .is('user_id', null)
  if (linkError) return NextResponse.json({ error: 'Acceptation impossible.' }, { status: 409 })

  await admin.from('staff_invitations').update({ accepted_at: new Date().toISOString() }).eq('id', inv.id)
  return NextResponse.json({ ok: true, establishmentId: inv.establishment_id })
}
