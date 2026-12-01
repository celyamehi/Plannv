// Ce que la personne voulait faire avant de partir chez Google (inscription ou connexion, cliente ou salon).
// Gardé dans un cookie court : Supabase peut perdre les paramètres de l'adresse de retour.
export const OAUTH_COOKIE = 'kalendo_oauth'

export interface OAuthIntent {
  type: 'client' | 'professional'
  mode: 'login' | 'signup'
  terms: boolean
  redirectedFrom: string
}

export function saveOAuthIntent(intent: OAuthIntent) {
  const secure = window.location.protocol === 'https:' ? '; secure' : ''
  document.cookie = `${OAUTH_COOKIE}=${encodeURIComponent(JSON.stringify(intent))}; path=/; max-age=600; samesite=lax${secure}`
}

export function parseOAuthIntent(raw: string | undefined): OAuthIntent | null {
  if (!raw) return null
  try {
    const v = JSON.parse(raw.startsWith('%') ? decodeURIComponent(raw) : raw)
    return {
      type: v.type === 'professional' ? 'professional' : 'client',
      mode: v.mode === 'signup' ? 'signup' : 'login',
      terms: v.terms === true,
      redirectedFrom: typeof v.redirectedFrom === 'string' ? v.redirectedFrom : '',
    }
  } catch {
    return null
  }
}

/** Compte créé à l'instant par Google (et non une personne déjà inscrite) */
export function isBrandNew(createdAt: string, now = Date.now()): boolean {
  return now - new Date(createdAt).getTime() < 2 * 60 * 1000
}

/** Page d'arrivée après Google */
export function oauthDestination(o: {
  userType: string
  hasSalon: boolean
  brandNew: boolean
  termsAccepted: boolean
  intent: OAuthIntent
  redirect: string | null
}): string {
  if (o.userType === 'admin') return '/admin'
  if (o.userType === 'professional') return o.hasSalon ? '/professional/pro-dashboard' : '/professionals/signup'
  // Profil « client » : la base en crée un pour chaque nouveau compte, ce n'est pas un choix de la personne
  if (o.intent.type === 'professional') return '/professionals/signup'
  if (o.brandNew && !o.termsAccepted) return '/nouveau-compte'
  return o.redirect || '/client/dashboard'
}
