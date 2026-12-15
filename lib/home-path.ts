import type { SupabaseClient } from '@supabase/supabase-js'

/** Espace où envoyer un compte connecté. Renvoie null si la lecture échoue : on n'envoie alors nulle part au hasard. */
export async function homePath(db: SupabaseClient, userId: string): Promise<string | null> {
  const { data: profile, error } = await db.from('profiles').select('user_type').eq('id', userId).maybeSingle()
  if (error) return null
  if (!profile) return '/setup-profile'
  if (profile.user_type === 'admin') return '/admin'
  if (profile.user_type !== 'professional') return '/client/dashboard'

  const { data: salons, error: salonError } = await db.from('establishments').select('id').eq('owner_id', userId).limit(1)
  if (salonError) return null
  if (salons.length > 0) return '/professional/pro-dashboard'
  // Employée rattachée à un salon : son espace est le planning
  const { data: fiches, error: fichesError } = await db.rpc('mes_collaboratrices')
  if (!fichesError && Array.isArray(fiches) && fiches.length > 0) return '/professional/appointments'
  // Employée dont la fiche a été désactivée par la gérante : pas de création de salon
  const { data: liee, error: lieeError } = await db.rpc('suis_collaboratrice')
  if (!lieeError && liee === true) return '/professionals/acces-desactive'
  // Un compte pro sans salon n'a pas terminé son inscription
  return '/professionals/signup'
}

/** Page interne demandée avant la connexion, ou null si l'adresse n'est pas sûre ou renvoie en boucle */
export function safeRedirect(path: string | null | undefined): string | null {
  if (!path || !/^\/(?![/\\])/.test(path) || path.includes('\\')) return null
  if (/^\/(login|signup|dashboard)(\/|\?|$)/.test(path)) return null
  return path
}
