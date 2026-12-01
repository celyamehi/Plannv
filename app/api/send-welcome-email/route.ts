// Email de bienvenue : envoyé uniquement à l'adresse du compte connecté.
import { NextRequest, NextResponse } from 'next/server'
import { sendWelcomeEmail } from '@/lib/email/welcome'
import { getRequestUser, getServiceClient, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'
import { checkRateLimit } from '@/lib/rate-limiter'
import { escapeHtml } from '@/lib/email/send'

export const dynamic = 'force-dynamic'

export async function POST(req: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE.clone()
  const user = await getRequestUser(admin, req)
  if (!user?.email) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 })
  if (!checkRateLimit(`welcome:${user.id}`, 2, 24 * 60 * 60 * 1000).allowed) return NextResponse.json({ ok: true, skipped: true })

  const body = await req.json().catch(() => ({}))
  const type = body.userType === 'professional_completed' || body.userType === 'professional' ? body.userType : 'client'
  const clean = (v: unknown) => escapeHtml(String(v || '').trim().slice(0, 80))
  try {
    const result = await sendWelcomeEmail({
      to: user.email,
      fullName: clean(body.fullName),
      userType: type,
      establishmentName: body.establishmentName ? clean(body.establishmentName) : undefined,
    })
    return NextResponse.json(result)
  } catch (error: any) {
    console.error('Email de bienvenue :', error?.message)
    return NextResponse.json({ error: 'Envoi impossible.' }, { status: 500 })
  }
}
