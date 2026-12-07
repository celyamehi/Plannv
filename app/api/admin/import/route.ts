// Admin : importer dans un salon les données de son ancien logiciel (clientes, prestations, équipe, rendez-vous).
// Le fichier est lu et converti dans le navigateur ; ici on vérifie, on évite les doublons et on enregistre.
import { NextRequest, NextResponse } from 'next/server'
import type { SupabaseClient } from '@supabase/supabase-js'
import { getServiceClient, requireAdmin, SERVICE_UNAVAILABLE } from '@/lib/server/supabase-admin'
import { normalizePhone } from '@/lib/phone'

export const dynamic = 'force-dynamic'

type Kind = 'clients' | 'services' | 'staff' | 'appointments'
type Row = { line: number; data: Record<string, any> }
type Result = { created: number; skipped: number; errors: { line: number; error: string }[]; notes: string[] }

const MAX_ROWS = 1000
const key = (s: unknown) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/\s+/g, ' ')
    .trim()
const str = (v: unknown, max = 200) => (typeof v === 'string' && v.trim() ? v.trim().slice(0, max) : null)
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : null)
const isDate = (v: unknown): v is string => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v)
const isTime = (v: unknown): v is string => typeof v === 'string' && /^\d{2}:\d{2}$/.test(v)

/** Liste des comptes pro et de leur salon, pour choisir où importer */
export async function GET(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const auth = await requireAdmin(admin, request)
  if (auth instanceof NextResponse) return auth

  const [pros, salons] = await Promise.all([
    admin.from('profiles').select('id, full_name, email, business_name').eq('user_type', 'professional').order('created_at', { ascending: false }),
    admin.from('establishments').select('id, name, city, owner_id').not('owner_id', 'is', null),
  ])
  if (pros.error) return NextResponse.json({ error: pros.error.message }, { status: 500 })
  const byOwner = new Map<string, { id: string; name: string; city: string | null }[]>()
  for (const s of salons.data || []) {
    const list = byOwner.get(s.owner_id) || []
    list.push({ id: s.id, name: s.name, city: s.city })
    byOwner.set(s.owner_id, list)
  }
  return NextResponse.json({
    accounts: (pros.data || []).map((p) => ({
      userId: p.id,
      name: p.business_name || p.full_name || p.email,
      email: p.email,
      salons: byOwner.get(p.id) || [],
    })),
  })
}

export async function POST(request: NextRequest) {
  const admin = getServiceClient()
  if (!admin) return SERVICE_UNAVAILABLE
  const auth = await requireAdmin(admin, request)
  if (auth instanceof NextResponse) return auth

  const body = await request.json().catch(() => ({}))
  const kind = body.kind as Kind
  const establishmentId = typeof body.establishmentId === 'string' ? body.establishmentId : ''
  const rows: Row[] = Array.isArray(body.rows) ? body.rows.slice(0, MAX_ROWS) : []
  if (!['clients', 'services', 'staff', 'appointments'].includes(kind)) {
    return NextResponse.json({ error: 'Type de données inconnu.' }, { status: 400 })
  }
  if (!rows.length) return NextResponse.json({ error: 'Aucune ligne à importer.' }, { status: 400 })

  const { data: salon } = await admin.from('establishments').select('id, owner_id').eq('id', establishmentId).maybeSingle()
  if (!salon?.owner_id) return NextResponse.json({ error: 'Salon introuvable ou sans compte pro.' }, { status: 404 })

  const result: Result = { created: 0, skipped: 0, errors: [], notes: [] }
  try {
    if (kind === 'clients') await importClients(admin, establishmentId, rows, result)
    if (kind === 'services') await importServices(admin, establishmentId, rows, result)
    if (kind === 'staff') await importStaff(admin, establishmentId, rows, result)
    if (kind === 'appointments') await importAppointments(admin, establishmentId, rows, result)
  } catch (e: any) {
    return NextResponse.json({ error: e.message || 'Erreur pendant l’import.' }, { status: 500 })
  }

  await admin
    .from('admin_logs')
    .insert({
      admin_id: auth.userId,
      action: `import_${kind}`,
      target_user_id: salon.owner_id,
      target_type: 'import',
      details: { establishment_id: establishmentId, created: result.created, skipped: result.skipped, errors: result.errors.length },
    })
    .then(() => undefined, () => undefined) // journal facultatif

  return NextResponse.json(result)
}

/** Insère par paquets ; si un paquet échoue, ligne par ligne pour savoir laquelle pose problème */
async function insertAll(admin: SupabaseClient, table: string, items: { line: number; record: Record<string, any> }[], result: Result) {
  for (let i = 0; i < items.length; i += 200) {
    const chunk = items.slice(i, i + 200)
    const { error } = await admin.from(table).insert(chunk.map((c) => c.record))
    if (!error) {
      result.created += chunk.length
      continue
    }
    if (/does not exist|schema cache/i.test(error.message)) throw new Error(missingTable(table))
    for (const c of chunk) {
      const { error: e } = await admin.from(table).insert(c.record)
      if (e) result.errors.push({ line: c.line, error: e.message })
      else result.created++
    }
  }
}

const missingTable = (table: string) =>
  table === 'salon_clients'
    ? "Le fichier clientes n'est pas encore activé : lancez le script SQL 13 (2026-12-07_13_fichier_clientes.sql) dans Supabase."
    : `Table ${table} introuvable.`

/* ---------------- Clientes ---------------- */

async function importClients(admin: SupabaseClient, est: string, rows: Row[], result: Result) {
  const { data: existing, error } = await admin.from('salon_clients').select('phone, full_name').eq('establishment_id', est)
  if (error) throw new Error(/does not exist|schema cache/i.test(error.message) ? missingTable('salon_clients') : error.message)
  const phones = new Set((existing || []).map((c) => c.phone).filter(Boolean))
  const names = new Set((existing || []).filter((c) => !c.phone).map((c) => key(c.full_name)))

  const items: { line: number; record: Record<string, any> }[] = []
  for (const { line, data } of rows) {
    const phone = normalizePhone(str(data.phone, 30))
    const name = str(data.full_name, 120)
    if (!name && !phone) {
      result.errors.push({ line, error: 'Ni nom ni téléphone valide' })
      continue
    }
    if ((phone && phones.has(phone)) || (!phone && name && names.has(key(name)))) {
      result.skipped++
      continue
    }
    if (phone) phones.add(phone)
    else if (name) names.add(key(name))
    items.push({
      line,
      record: {
        establishment_id: est,
        full_name: name,
        phone,
        email: str(data.email, 160),
        birthday: isDate(data.birthday) ? data.birthday : null,
        last_visit: isDate(data.last_visit) ? data.last_visit : null,
        visits_count: Math.max(0, Math.round(num(data.visits_count) || 0)),
        notes: str(data.notes, 1000),
        source: 'import',
      },
    })
  }
  await insertAll(admin, 'salon_clients', items, result)
}

/* ---------------- Prestations ---------------- */

async function importServices(admin: SupabaseClient, est: string, rows: Row[], result: Result) {
  const { data: existing } = await admin.from('services').select('name').eq('establishment_id', est)
  const names = new Set((existing || []).map((s) => key(s.name)))
  const items: { line: number; record: Record<string, any> }[] = []
  for (const { line, data } of rows) {
    const name = str(data.name, 120)
    const price = num(data.price)
    if (!name || price === null || price < 0) {
      result.errors.push({ line, error: !name ? 'Nom manquant' : 'Prix manquant' })
      continue
    }
    if (names.has(key(name))) {
      result.skipped++
      continue
    }
    names.add(key(name))
    const duration = Math.round(num(data.duration) || 30)
    items.push({
      line,
      record: {
        establishment_id: est,
        name,
        price,
        duration: duration > 0 && duration < 720 ? duration : 30,
        category: str(data.category, 60) || 'Autres',
        description: str(data.description, 1000),
        is_active: true,
      },
    })
  }
  await insertAll(admin, 'services', items, result)
}

/* ---------------- Équipe ---------------- */

async function importStaff(admin: SupabaseClient, est: string, rows: Row[], result: Result) {
  const { data: existing } = await admin.from('staff_members').select('first_name, last_name').eq('establishment_id', est)
  const names = new Set((existing || []).map((s) => key(`${s.first_name} ${s.last_name || ''}`)))
  for (const { line, data } of rows) {
    const first = str(data.first_name, 60)
    const last = str(data.last_name, 60) || ''
    if (!first) {
      result.errors.push({ line, error: 'Nom manquant' })
      continue
    }
    const k = key(`${first} ${last}`)
    if (names.has(k)) {
      result.skipped++
      continue
    }
    names.add(k)
    const record: Record<string, any> = {
      establishment_id: est,
      first_name: first,
      last_name: last,
      phone: normalizePhone(str(data.phone, 30)),
      email: str(data.email, 160),
      title: str(data.title, 80),
      specialties: [],
      is_active: true,
    }
    let { error } = await admin.from('staff_members').insert(record)
    // Email déjà utilisé ailleurs : on enregistre la personne sans email
    if (error && record.email && /email|duplicate|unique/i.test(error.message)) {
      ;({ error } = await admin.from('staff_members').insert({ ...record, email: null }))
      if (!error) result.notes.push(`Ligne ${line} : email déjà utilisé, enregistrée sans email.`)
    }
    if (error && /title/.test(error.message)) {
      const { title, ...rest } = record
      ;({ error } = await admin.from('staff_members').insert(rest))
    }
    if (error) result.errors.push({ line, error: error.message })
    else result.created++
  }
  if (result.created) result.notes.push('Pensez à régler les horaires de chaque collaboratrice dans « Horaires » pour ouvrir la réservation en ligne.')
}

/* ---------------- Rendez-vous ---------------- */

function addMinutes(time: string, minutes: number) {
  const [h, m] = time.split(':').map(Number)
  const total = Math.min(h * 60 + m + minutes, 23 * 60 + 59)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

async function importAppointments(admin: SupabaseClient, est: string, rows: Row[], result: Result) {
  const [svcRes, staffRes] = await Promise.all([
    admin.from('services').select('id, name, price, duration').eq('establishment_id', est),
    admin.from('staff_members').select('id, first_name, last_name, is_active').eq('establishment_id', est),
  ])
  const services = new Map<string, { id: string; price: number; duration: number }>()
  for (const s of svcRes.data || []) services.set(key(s.name), { id: s.id, price: Number(s.price) || 0, duration: s.duration || 30 })
  const staff = (staffRes.data || []) as { id: string; first_name: string; last_name: string | null; is_active: boolean }[]
  // Sans collaboratrice indiquée sur la ligne : la première de l'équipe active
  const defaultStaff = () => staff.find((s) => s.is_active) || null
  const findStaff = (name: string | null) => {
    if (!name) return null
    const k = key(name)
    return (
      staff.find((s) => key(`${s.first_name} ${s.last_name || ''}`) === k) ||
      staff.find((s) => key(s.first_name) === k) ||
      staff.find((s) => k.split(' ').includes(key(s.first_name))) ||
      null
    )
  }

  // Rendez-vous déjà présents sur la période, pour ne pas importer deux fois le même fichier
  const dates = rows.map((r) => r.data.date).filter(isDate).sort()
  const seen = new Set<string>()
  if (dates.length) {
    const { data: existing } = await admin
      .from('appointments')
      .select('appointment_date, start_time, staff_member_id, guest_name, guest_phone')
      .eq('establishment_id', est)
      .gte('appointment_date', dates[0])
      .lte('appointment_date', dates[dates.length - 1])
    for (const a of existing || []) {
      seen.add(`${a.appointment_date}|${String(a.start_time).slice(0, 5)}|${a.staff_member_id}|${key(a.guest_phone || a.guest_name)}`)
    }
  }

  const today = new Date().toLocaleDateString('en-CA', { timeZone: 'Africa/Algiers' })
  const createdServices: string[] = []
  const createdStaff: string[] = []
  const items: { line: number; record: Record<string, any> }[] = []

  for (const { line, data } of rows) {
    if (!isDate(data.date) || !isTime(data.time)) {
      result.errors.push({ line, error: 'Date ou heure illisible' })
      continue
    }
    const serviceName = str(data.service, 120)
    if (!serviceName) {
      result.errors.push({ line, error: 'Prestation manquante' })
      continue
    }
    // Prestation inconnue : créée masquée (le salon décidera de la publier)
    let service = services.get(key(serviceName))
    if (!service) {
      const price = num(data.price) ?? 0
      const duration = Math.round(num(data.duration) || 30)
      const { data: created, error } = await admin
        .from('services')
        .insert({ establishment_id: est, name: serviceName, price, duration, category: 'Autres', is_active: false })
        .select('id')
        .single()
      if (error || !created) {
        result.errors.push({ line, error: `Prestation « ${serviceName} » : ${error?.message || 'création impossible'}` })
        continue
      }
      service = { id: created.id, price, duration }
      services.set(key(serviceName), service)
      createdServices.push(serviceName)
    }

    // Collaboratrice inconnue (peut-être une ancienne) : créée désactivée, le salon décidera de la réactiver
    const staffName = str(data.staff, 120)
    let member = findStaff(staffName)
    if (!member && staffName) {
      const parts = staffName.split(' ').filter(Boolean)
      const { data: created, error } = await admin
        .from('staff_members')
        .insert({ establishment_id: est, first_name: parts[0], last_name: parts.slice(1).join(' '), specialties: [], is_active: false })
        .select('id, first_name, last_name, is_active')
        .single()
      if (error || !created) {
        result.errors.push({ line, error: `Collaboratrice « ${staffName} » : ${error?.message || 'création impossible'}` })
        continue
      }
      member = created
      staff.push(created)
      createdStaff.push(staffName)
    }
    if (!member) member = defaultStaff()
    if (!member) {
      result.errors.push({ line, error: "Aucune collaboratrice sur la ligne et aucune dans l'équipe du salon" })
      continue
    }

    const guestPhone = normalizePhone(str(data.client_phone, 30))
    const guestName = str(data.client_name, 120) || 'Cliente'
    const dup = `${data.date}|${data.time}|${member.id}|${key(guestPhone || guestName)}`
    if (seen.has(dup)) {
      result.skipped++
      continue
    }
    seen.add(dup)

    const duration = Math.round(num(data.duration) || service.duration || 30)
    const status = data.status === 'cancelled' || data.status === 'no_show' ? data.status : data.date < today ? 'completed' : 'confirmed'
    items.push({
      line,
      record: {
        establishment_id: est,
        client_id: null,
        guest_name: guestName,
        guest_phone: guestPhone,
        service_id: service.id,
        staff_member_id: member.id,
        appointment_date: data.date,
        start_time: data.time,
        end_time: addMinutes(data.time, duration),
        client_notes: str(data.notes, 1000),
        status,
        total_price: num(data.price) ?? service.price,
      },
    })
  }

  await insertAll(admin, 'appointments', items, result)
  if (createdServices.length) {
    result.notes.push(
      `${createdServices.length} prestation(s) absente(s) du catalogue créée(s) en masqué : ${createdServices.slice(0, 8).join(', ')}${createdServices.length > 8 ? '…' : ''}. Le salon peut les publier dans « Prestations ».`
    )
  }
  if (createdStaff.length) {
    result.notes.push(
      `${createdStaff.length} collaboratrice(s) absente(s) de l'équipe créée(s) en désactivé : ${createdStaff.slice(0, 8).join(', ')}${createdStaff.length > 8 ? '…' : ''}. Le salon peut les réactiver dans « Équipe ».`
    )
  }
}
