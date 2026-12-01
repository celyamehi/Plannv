// Heures déjà prises d'un collaborateur, un jour donné. Ne renvoie que des heures : ni nom, ni téléphone.
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'
import { BUSY_STATUSES, isValidDate } from '@/lib/booking-rules'
import { withRateLimit, RATE_LIMITS } from '@/lib/rate-limiter'

export const dynamic = 'force-dynamic'

const UUID_RE = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i
const limiter = withRateLimit(RATE_LIMITS.search.limit, RATE_LIMITS.search.window)

export async function GET(request: NextRequest) {
  const limited = await limiter(request)
  if (limited) return limited

  const staff = request.nextUrl.searchParams.get('staff') || ''
  const date = request.nextUrl.searchParams.get('date')
  if (!UUID_RE.test(staff) || !isValidDate(date)) return NextResponse.json({ error: 'Demande invalide.' }, { status: 400 })

  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE.clone()

  const { data, error } = await admin
    .from('appointments')
    .select('start_time, end_time')
    .eq('staff_member_id', staff)
    .eq('appointment_date', date)
    .in('status', BUSY_STATUSES)
  if (error) {
    console.error('Créneaux occupés :', error.message)
    return NextResponse.json({ error: 'Créneaux indisponibles.' }, { status: 500 })
  }
  const busy = (data || []).map(({ start_time, end_time }) => ({ start_time, end_time }))
  return NextResponse.json({ busy }, { headers: { 'Cache-Control': 'no-store' } })
}
