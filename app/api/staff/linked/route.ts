// Fiches collaboratrices de mon salon qui ont déjà un compte (id seulement : la colonne user_id n'est pas lisible côté navigateur).
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, getRequestUser, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE

  const user = await getRequestUser(admin, request)
  if (!user) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 })

  const establishmentId = request.nextUrl.searchParams.get('establishmentId') || ''
  const { data: salon } = await admin.from('establishments').select('owner_id').eq('id', establishmentId).maybeSingle()
  if (!salon || salon.owner_id !== user.id) {
    return NextResponse.json({ error: 'Accès refusé.' }, { status: 403 })
  }

  const { data: fiches } = await admin
    .from('staff_members')
    .select('id, peut_encaisser')
    .eq('establishment_id', establishmentId)
    .not('user_id', 'is', null)

  return NextResponse.json({
    ids: (fiches || []).map((f) => f.id),
    encaisse: (fiches || []).filter((f) => f.peut_encaisser).map((f) => f.id),
  })
}
