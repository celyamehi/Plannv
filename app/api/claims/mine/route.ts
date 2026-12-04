// La demande de salon du compte connecté (en attente de vérification, ou refusée).
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, getRequestUser, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const user = await getRequestUser(admin, request)
  if (!user) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 })

  const { data } = await admin
    .from('establishment_claims')
    .select('status, phone, created_at, establishments(name, slug, city)')
    .eq('user_id', user.id)
    .in('status', ['pending', 'rejected', 'completed'])
    .order('created_at', { ascending: false })
    .limit(1)
    .maybeSingle()
  if (!data) return NextResponse.json({ claim: null })
  const salon: any = Array.isArray(data.establishments) ? data.establishments[0] : data.establishments
  return NextResponse.json({ claim: { status: data.status, phone: data.phone, createdAt: data.created_at, salon } })
}
