// Mot de passe oublié : envoie un lien personnel à usage unique.
// Réponse identique que le compte existe ou non, pour ne pas révéler qui est inscrit.
import { createHash } from 'crypto'
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, SERVICE_UNAVAILABLE, SITE_URL } from '@/lib/server/supabase-admin'
import { sendEmail, emailLayout } from '@/lib/email/send'
import { checkRateLimit } from '@/lib/rate-limiter'

export const dynamic = 'force-dynamic'

const MIN_DURATION = 2500 // même durée de réponse dans tous les cas

// Jamais l'en-tête Host : un lien de mot de passe ne doit pas dépendre du visiteur
function siteUrl() {
  return process.env.VERCEL_ENV === 'preview' && process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : SITE_URL
}

async function sendLink(admin: NonNullable<ReturnType<typeof getServiceClient>>, email: string) {
  const { data, error } = await admin.auth.admin.generateLink({ type: 'recovery', email })
  const token = data?.properties?.hashed_token
  if (error || !token) return // compte inconnu
  const res = await sendEmail({
    to: email,
    subject: 'Votre nouveau mot de passe Kalendo',
    html: emailLayout(
      'Choisir un nouveau mot de passe',
      `<p>Vous avez demandé à changer votre mot de passe Kalendo. Ce lien est personnel, à usage unique et de courte durée.</p>
       <p>Si vous n'êtes pas à l'origine de cette demande, ignorez cet email : votre mot de passe ne change pas.</p>`,
      // Après « # » : le jeton n'est pas envoyé aux serveurs ni aux journaux
      { label: 'Choisir mon mot de passe', url: `${siteUrl()}/reset-password#jeton=${encodeURIComponent(token)}` }
    ),
  })
  if (!res.success) console.error('Mot de passe oublié, email non envoyé :', res.error)
}

export async function POST(request: NextRequest) {
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip') || 'unknown'
  if (!checkRateLimit(`forgot-ip:${ip}`, 5, 15 * 60 * 1000).allowed) {
    return NextResponse.json({ error: 'Trop de demandes. Réessayez dans 15 minutes.' }, { status: 429 })
  }

  const body = await request.json().catch(() => null)
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : ''
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return NextResponse.json({ error: 'Indiquez une adresse email valide.' }, { status: 400 })
  }

  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE.clone()

  const key = createHash('sha256').update(email).digest('hex')
  const wait = new Promise((resolve) => setTimeout(resolve, MIN_DURATION))
  // 3 emails par heure au maximum pour une même adresse, sans le dire
  if (checkRateLimit(`forgot-email:${key}`, 3, 60 * 60 * 1000).allowed) {
    await sendLink(admin, email).catch((err) => console.error('Mot de passe oublié :', err))
  }
  await wait
  return NextResponse.json({ ok: true })
}
