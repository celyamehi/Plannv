// Outils serveur uniquement (routes API) : client Supabase avec la clé service + vérifications d'accès.
import { createClient, SupabaseClient } from '@supabase/supabase-js'
import { NextRequest, NextResponse } from 'next/server'

const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://iwhxbwikjfyvzuasybvs.supabase.co'

export function getServiceClient(): SupabaseClient | null {
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY
  if (!key) return null
  return createClient(SUPABASE_URL, key, { auth: { autoRefreshToken: false, persistSession: false } })
}

export const SERVICE_UNAVAILABLE = NextResponse.json(
  { error: 'Configuration serveur incomplète (SUPABASE_SERVICE_ROLE_KEY manquante).' },
  { status: 503 }
)

/** Utilisateur connecté à partir du jeton envoyé dans l'en-tête Authorization */
export async function getRequestUser(admin: SupabaseClient, request: NextRequest) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '')
  if (!token) return null
  const { data } = await admin.auth.getUser(token)
  return data?.user ?? null
}

/** Renvoie l'id de l'admin, ou une réponse d'erreur à retourner telle quelle */
export async function requireAdmin(admin: SupabaseClient, request: NextRequest): Promise<{ userId: string } | NextResponse> {
  const user = await getRequestUser(admin, request)
  if (!user) return NextResponse.json({ error: 'Non connecté.' }, { status: 401 })
  const { data: profile } = await admin.from('profiles').select('user_type').eq('id', user.id).single()
  if (profile?.user_type !== 'admin') return NextResponse.json({ error: 'Accès réservé aux administrateurs.' }, { status: 403 })
  return { userId: user.id }
}

/** Slug unique à partir du nom (+ ville si besoin, puis suffixe numérique) */
export async function uniqueSlug(admin: SupabaseClient, name: string, city?: string | null): Promise<string> {
  const clean = (s: string) =>
    s
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9\s-]/g, '')
      .trim()
      .replace(/\s+/g, '-')
      .replace(/-+/g, '-')
  const base = clean(name) || 'salon'
  const candidates = [base, city ? `${base}-${clean(city)}` : null].filter(Boolean) as string[]
  for (const c of candidates) {
    const { data } = await admin.from('establishments').select('id').eq('slug', c).maybeSingle()
    if (!data) return c
  }
  for (let i = 2; i < 100; i++) {
    const c = `${candidates[candidates.length - 1]}-${i}`
    const { data } = await admin.from('establishments').select('id').eq('slug', c).maybeSingle()
    if (!data) return c
  }
  return `${base}-${Date.now()}`
}

export const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'https://www.kalendo.space'
