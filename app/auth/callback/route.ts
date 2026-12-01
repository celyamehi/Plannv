import { termsAcceptanceMetadata } from '@/lib/legal'
import { createRouteHandlerClient } from '@supabase/auth-helpers-nextjs'
import { cookies } from 'next/headers'
import { NextResponse } from 'next/server'
import type { NextRequest } from 'next/server'
import { sendWelcomeEmail } from '@/lib/email/welcome'
import { safeRedirect } from '@/lib/home-path'
import { OAUTH_COOKIE, isBrandNew, oauthDestination, parseOAuthIntent, type OAuthIntent } from '@/lib/oauth-intent'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  const params = new URL(request.url).searchParams
  const code = params.get('code')

  if (code) {
    const supabase = createRouteHandlerClient({ cookies })
    const { data, error } = await supabase.auth.exchangeCodeForSession(code)

    if (error) {
      console.error('Retour Google - échange du code :', error.message)
      return NextResponse.redirect(new URL('/login?error=google', request.url))
    }

    if (data?.user) {
      const user = data.user
      const meta = user.user_metadata || {}

      // Intention : le cookie d'abord, sinon les paramètres de l'adresse
      const intent: OAuthIntent = parseOAuthIntent(request.cookies.get(OAUTH_COOKIE)?.value) || {
        type: params.get('type') === 'professional' ? 'professional' : 'client',
        mode: params.get('terms') === '1' ? 'signup' : 'login',
        terms: params.get('terms') === '1',
        redirectedFrom: params.get('redirectedFrom') || '',
      }

      // Inscription Google : enregistrer l'acceptation des CGU (une seule fois)
      const acceptsNow = intent.mode === 'signup' && intent.terms
      if (acceptsNow && !meta.terms_accepted_at) {
        const { error: termsError } = await supabase.auth.updateUser({ data: termsAcceptanceMetadata() })
        if (termsError) console.error('Retour Google - acceptation CGU non enregistrée :', termsError.message)
      }

      const { data: profile } = await supabase.from('profiles').select('user_type, full_name').eq('id', user.id).maybeSingle()
      const brandNew = isBrandNew(user.created_at)
      const fullName = meta.full_name || meta.name || user.email?.split('@')[0] || 'Utilisateur'
      let userType: string = profile?.user_type || 'client'

      if (!profile) {
        const { error: insertError } = await supabase
          .from('profiles')
          .insert({ id: user.id, email: user.email, full_name: fullName, phone: meta.phone || '', user_type: 'client' })
        if (insertError) console.error('Retour Google - profil non créé :', insertError.message)
        userType = 'client'
      }

      let hasSalon = false
      if (userType === 'professional') {
        const { data: salons, error: salonError } = await supabase.from('establishments').select('id').eq('owner_id', user.id).limit(1)
        // Une erreur de lecture ne veut pas dire « pas de salon »
        hasSalon = !!salonError || (salons || []).length > 0
      }

      const destination = oauthDestination({
        userType,
        hasSalon,
        brandNew,
        termsAccepted: acceptsNow || !!meta.terms_accepted_at,
        intent,
        redirect: safeRedirect(intent.redirectedFrom),
      })

      // Bienvenue aux nouvelles clientes (les salons la reçoivent à la fin de leur inscription)
      if (brandNew && acceptsNow && intent.type === 'client' && user.email) {
        sendWelcomeEmail({ to: user.email, fullName, userType: 'client' }).catch((e) => console.warn('Email de bienvenue :', e?.message))
      }

      cookies().set(OAUTH_COOKIE, '', { path: '/', expires: new Date(0) })
      return NextResponse.redirect(new URL(destination, request.url))
    }
  }

  // Si pas de code en paramètre GET, vérifier si le token est dans le hash (#access_token) côté client
  const fallbackHtml = `<!DOCTYPE html>
<html>
  <head>
    <meta charset="utf-8">
    <title>Authentification en cours...</title>
  </head>
  <body style="font-family: system-ui, -apple-system, sans-serif; display: flex; align-items: center; justify-content: center; height: 100vh; margin: 0; background: #fafafa;">
    <div style="text-align: center;">
      <p style="font-size: 16px; color: #444;">Connexion en cours avec Google...</p>
    </div>
    <script>
      if (window.location.hash && window.location.hash.includes('access_token')) {
        window.location.href = '/client/dashboard' + window.location.hash;
      } else {
        window.location.href = '/login';
      }
    </script>
  </body>
</html>`

  return new NextResponse(fallbackHtml, {
    headers: { 'Content-Type': 'text/html; charset=utf-8' }
  })
}
