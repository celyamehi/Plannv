// La gérante autorise (ou retire) l'encaissement d'une employée.
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, getRequestUser, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE

  const user = await getRequestUser(admin, request)
  if (!user) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 })

  const body = await request.json().catch(() => ({}))
  const staffMemberId = typeof body.staffMemberId === 'string' ? body.staffMemberId : ''
  const allow = body.allow === true
  if (!staffMemberId) return NextResponse.json({ error: 'Collaboratrice invalide.' }, { status: 400 })

  const { data: staff } = await admin
    .from('staff_members')
    .select('id, user_id, establishments(owner_id)')
    .eq('id', staffMemberId)
    .single()
  const salon = Array.isArray(staff?.establishments) ? staff?.establishments[0] : staff?.establishments
  if (!staff || !salon || salon.owner_id !== user.id) {
    return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 })
  }
  if (!staff.user_id) {
    return NextResponse.json({ error: "Cette collaboratrice n'a pas encore de compte." }, { status: 409 })
  }

  const { error } = await admin.from('staff_members').update({ peut_encaisser: allow }).eq('id', staffMemberId)
  if (error) return NextResponse.json({ error: `Mise à jour impossible : ${error.message}` }, { status: 500 })

  return NextResponse.json({ ok: true, allow })
}
