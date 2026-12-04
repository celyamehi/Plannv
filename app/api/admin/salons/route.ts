// Admin : salons préinscrits (non revendiqués) et demandes de revendication.
import { isKnownCommune, looksLikeStreet } from '@/lib/location-validation'
import { NextRequest, NextResponse } from 'next/server'
import { getServiceClient, requireAdmin, uniqueSlug, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'
import { normalizePhone } from '@/lib/phone'

export const dynamic = 'force-dynamic'

const CATEGORIES = ['institut', 'coiffeur', 'manucure', 'spa', 'barbier', 'medecine_esthetique']

export async function GET(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const auth = await requireAdmin(admin, request)
  if (auth instanceof NextResponse) return auth

  const [salons, claims] = await Promise.all([
    admin
      .from('establishments')
      .select('id, name, slug, category, city, address, phone, instagram, latitude, longitude, is_active, created_at')
      .eq('is_claimed', false)
      .order('created_at', { ascending: false }),
    admin
      .from('establishment_claims')
      .select('id, establishment_id, user_id, kind, status, first_name, last_name, email, phone, token, token_expires_at, created_at, establishments(name, slug, city)')
      .in('status', ['pending', 'approved'])
      .order('created_at', { ascending: false }),
  ])
  if (salons.error) return NextResponse.json({ error: salons.error.message }, { status: 500 })
  return NextResponse.json({ salons: salons.data, claims: claims.data || [], claimsError: claims.error?.message })
}

interface SalonInput {
  name?: string
  category?: string
  city?: string
  address?: string
  phone?: string
  instagram?: string
  description?: string
  latitude?: number | string | null
  longitude?: number | string | null
}

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const auth = await requireAdmin(admin, request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const list: SalonInput[] = Array.isArray(body.salons) ? body.salons.slice(0, 300) : []
  const source = body.source === 'csv' ? 'csv' : 'admin'
  if (list.length === 0) return NextResponse.json({ error: 'Aucun salon à ajouter.' }, { status: 400 })

  const created: { name: string; slug: string }[] = []
  const errors: { line: number; name?: string; error: string }[] = []

  for (let i = 0; i < list.length; i++) {
    const s = list[i]
    const name = (s.name || '').trim()
    const city = (s.city || '').trim()
    if (!name || !city) {
      errors.push({ line: i + 1, name, error: 'Nom et ville obligatoires' })
      continue
    }
    if (!isKnownCommune(city) && looksLikeStreet(city)) {
      errors.push({ line: i + 1, name, error: `« ${city} » n'est pas une commune` })
      continue
    }
    const category = CATEGORIES.includes((s.category || '').trim()) ? (s.category as string).trim() : 'institut'
    const lat = s.latitude === '' || s.latitude == null ? null : Number(s.latitude)
    const lng = s.longitude === '' || s.longitude == null ? null : Number(s.longitude)

    // Doublon : même nom dans la même ville
    const { data: dup } = await admin.from('establishments').select('id').ilike('name', name).ilike('city', city).maybeSingle()
    if (dup) {
      errors.push({ line: i + 1, name, error: 'Déjà présent dans cette ville' })
      continue
    }

    const slug = await uniqueSlug(admin, name, city)
    const { error } = await admin.from('establishments').insert({
      owner_id: null,
      is_claimed: false,
      source,
      name,
      slug,
      category,
      city,
      address: (s.address || '').trim() || city,
      postal_code: '',
      phone: normalizePhone(s.phone) || null,
      instagram: (s.instagram || '').trim().replace(/^@/, '') || null,
      description: (s.description || '').trim() || null,
      latitude: Number.isFinite(lat) ? lat : null,
      longitude: Number.isFinite(lng) ? lng : null,
      // Brouillon : invisible tant que l'admin n'a pas confirmé la catégorie et publié
      is_active: body.publish === true,
    })
    if (error) errors.push({ line: i + 1, name, error: error.message })
    else created.push({ name, slug })
  }

  return NextResponse.json({ created, errors })
}

/** Confirmer la catégorie, corriger le nom, publier ou masquer une fiche non revendiquée */
export async function PATCH(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const auth = await requireAdmin(admin, request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const ids: string[] = (Array.isArray(body.ids) ? body.ids : [body.id]).filter((x: unknown) => typeof x === 'string').slice(0, 300)
  if (ids.length === 0) return NextResponse.json({ error: 'id manquant' }, { status: 400 })

  const fields: Record<string, unknown> = {}
  if (body.category !== undefined) {
    if (!CATEGORIES.includes(body.category)) return NextResponse.json({ error: 'Catégorie inconnue' }, { status: 400 })
    fields.category = body.category
  }
  if (typeof body.name === 'string' && body.name.trim()) fields.name = body.name.trim().slice(0, 120)
  if (typeof body.is_active === 'boolean') fields.is_active = body.is_active
  if (Object.keys(fields).length === 0) return NextResponse.json({ error: 'Rien à modifier' }, { status: 400 })

  const { error } = await admin.from('establishments').update(fields).in('id', ids).eq('is_claimed', false)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}

export async function DELETE(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const auth = await requireAdmin(admin, request)
  if (auth instanceof NextResponse) return auth

  const id = request.nextUrl.searchParams.get('id')
  if (!id) return NextResponse.json({ error: 'id manquant' }, { status: 400 })
  // Seules les fiches non revendiquées peuvent être supprimées ici
  const { error } = await admin.from('establishments').delete().eq('id', id).eq('is_claimed', false)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ ok: true })
}
