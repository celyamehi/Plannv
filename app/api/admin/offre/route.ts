// Admin : changer la formule d'une professionnelle (solo ou gérante + 3 employées).
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, requireAdmin, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'

export const dynamic = 'force-dynamic'

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const auth = await requireAdmin(admin, request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  if (typeof body.userId !== 'string') return NextResponse.json({ error: 'userId manquant' }, { status: 400 })
  if (body.offre !== 'solo' && body.offre !== 'gerante' && body.offre !== 'equipe') {
    return NextResponse.json({ error: 'Offre inconnue' }, { status: 400 })
  }

  const { error } = await admin
    .from('profiles')
    .update({ offre: body.offre })
    .eq('id', body.userId)
    .eq('user_type', 'professional')
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
