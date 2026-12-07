'use client'

// Fichier clientes du salon : historique, clientes à relancer (WhatsApp), absences et liste noire.
import { useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import { MessageCircle, Ban, Undo2, Search, UserX, Phone } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import ProSidebar from '@/components/layout/ProSidebar'
import { buildWhatsAppLink } from '@/lib/whatsapp'
import { normalizePhone } from '@/lib/phone'

interface ClientRow {
  key: string
  clientId: string | null
  name: string
  phone: string | null
  visits: number
  noShows: number
  lastVisit: string | null
  lastService: string | null
  nextAppointment: string | null
  blacklistId: string | null
}

type Tab = 'all' | 'relance' | 'absences' | 'bloquees'
const RELANCE_DAYS = 28
const DONE = ['completed', 'paid', 'partial_paid', 'confirmed', 'call_confirmed']

function today() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}
function daysSince(date: string) {
  return Math.floor((Date.now() - new Date(date + 'T12:00:00').getTime()) / 86400000)
}

export default function ClientsPage() {
  const router = useRouter()
  const [loading, setLoading] = useState(true)
  const [salon, setSalon] = useState<{ id: string; name: string } | null>(null)
  const [rows, setRows] = useState<ClientRow[]>([])
  const [tab, setTab] = useState<Tab>('relance')
  const [query, setQuery] = useState('')
  const [busy, setBusy] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  const load = async () => {
    const { data: { session } } = await supabase.auth.getSession()
    if (!session) return router.push('/professionals/login')
    const { data: est, error: salonError } = await supabase.from('establishments').select('id, name').eq('owner_id', session.user.id).order('created_at', { ascending: false }).limit(1).maybeSingle()
    if (salonError) {
      setError('Vos clientes n\'ont pas pu être chargées. Rechargez la page.')
      setLoading(false)
      return
    }
    if (!est) return router.push('/professionals/signup')
    setSalon(est)

    const [aptRes, blRes, importRes] = await Promise.all([
      supabase
        .from('appointments')
        .select('client_id, guest_name, guest_phone, appointment_date, status, services(name)')
        .eq('establishment_id', est.id)
        .order('appointment_date', { ascending: false })
        .limit(5000),
      supabase.from('client_blacklist').select('id, client_id, phone, client_name').eq('establishment_id', est.id),
      // Fichier clientes importé de l'ancien logiciel (script SQL 13) ; absent = ignoré
      supabase.from('salon_clients').select('id, full_name, phone, last_visit, visits_count').eq('establishment_id', est.id).limit(10000),
    ])
    if (blRes.error) {
      setError(
        /does not exist|schema cache/i.test(blRes.error.message)
          ? "La liste noire n'est pas encore activée : lancez le script SQL 04 dans Supabase."
          : blRes.error.message
      )
    }

    const apts = (aptRes.data || []) as any[]
    const clientIds = Array.from(new Set(apts.map((a) => a.client_id).filter(Boolean)))
    const profiles = new Map<string, { full_name: string | null; phone: string | null }>()
    if (clientIds.length) {
      const { data } = await supabase.from('profiles').select('id, full_name, phone').in('id', clientIds)
      ;(data || []).forEach((p) => profiles.set(p.id, p))
    }

    const t = today()
    const map = new Map<string, ClientRow>()
    for (const a of apts) {
      const prof = a.client_id ? profiles.get(a.client_id) : undefined
      const phone = normalizePhone(a.guest_phone || prof?.phone) || null
      const key = a.client_id || phone || `nom:${(a.guest_name || '').toLowerCase()}`
      if (!key || key === 'nom:') continue
      const row =
        map.get(key) ||
        ({
          key,
          clientId: a.client_id,
          name: prof?.full_name || a.guest_name || 'Cliente',
          phone,
          visits: 0,
          noShows: 0,
          lastVisit: null,
          lastService: null,
          nextAppointment: null,
          blacklistId: null,
        } as ClientRow)
      if (!row.phone && phone) row.phone = phone
      const service = Array.isArray(a.services) ? a.services[0]?.name : a.services?.name
      if (a.appointment_date >= t && ['pending', 'confirmed', 'call_confirmed'].includes(a.status)) {
        if (!row.nextAppointment || a.appointment_date < row.nextAppointment) row.nextAppointment = a.appointment_date
      } else if (a.status === 'no_show') {
        row.noShows++
      } else if (a.appointment_date < t && DONE.includes(a.status)) {
        row.visits++
        if (!row.lastVisit || a.appointment_date > row.lastVisit) {
          row.lastVisit = a.appointment_date
          row.lastService = service || null
        }
      }
      map.set(key, row)
    }
    // Clientes de l'ancien logiciel : on complète la fiche si elle existe déjà, sinon on l'ajoute
    for (const c of (importRes.error ? [] : importRes.data || []) as any[]) {
      const phone = normalizePhone(c.phone) || null
      const nameKey = `nom:${(c.full_name || '').toLowerCase()}`
      const row = (phone && Array.from(map.values()).find((r) => r.phone === phone)) || (!phone ? map.get(nameKey) : undefined)
      if (row) {
        row.visits += c.visits_count || 0
        if (c.last_visit && (!row.lastVisit || c.last_visit > row.lastVisit)) row.lastVisit = c.last_visit
        if (row.name === 'Cliente' && c.full_name) row.name = c.full_name
      } else {
        map.set(phone || nameKey, {
          key: phone || nameKey,
          clientId: null,
          name: c.full_name || 'Cliente',
          phone,
          visits: c.visits_count || 0,
          noShows: 0,
          lastVisit: c.last_visit || null,
          lastService: null,
          nextAppointment: null,
          blacklistId: null,
        })
      }
    }
    for (const b of blRes.data || []) {
      const row = Array.from(map.values()).find((r) => (b.client_id && r.clientId === b.client_id) || (b.phone && r.phone === b.phone))
      if (row) row.blacklistId = b.id
      else
        map.set(`bl:${b.id}`, {
          key: `bl:${b.id}`,
          clientId: b.client_id,
          name: b.client_name || 'Cliente',
          phone: b.phone,
          visits: 0,
          noShows: 0,
          lastVisit: null,
          lastService: null,
          nextAppointment: null,
          blacklistId: b.id,
        })
    }
    setRows(Array.from(map.values()))
    setLoading(false)
  }

  useEffect(() => {
    load()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    return rows
      .filter((r) => {
        if (q && !`${r.name} ${r.phone || ''}`.toLowerCase().includes(q)) return false
        if (tab === 'relance') return !r.blacklistId && !r.nextAppointment && !!r.lastVisit && daysSince(r.lastVisit) >= RELANCE_DAYS && !!r.phone
        if (tab === 'absences') return r.noShows > 0
        if (tab === 'bloquees') return !!r.blacklistId
        return true
      })
      .sort((a, b) => (b.lastVisit || '').localeCompare(a.lastVisit || ''))
  }, [rows, tab, query])

  const counts = useMemo(
    () => ({
      all: rows.length,
      relance: rows.filter((r) => !r.blacklistId && !r.nextAppointment && !!r.lastVisit && daysSince(r.lastVisit) >= RELANCE_DAYS && !!r.phone).length,
      absences: rows.filter((r) => r.noShows > 0).length,
      bloquees: rows.filter((r) => !!r.blacklistId).length,
    }),
    [rows]
  )

  const relanceLink = (r: ClientRow) => {
    const weeks = r.lastVisit ? Math.round(daysSince(r.lastVisit) / 7) : null
    const msg =
      `Bonjour ${r.name.split(' ')[0]} 👋\n` +
      `${weeks ? `Cela fait ${weeks} semaine${weeks > 1 ? 's' : ''} depuis votre dernier passage chez ${salon?.name}` : `On ne vous a pas vue depuis un moment chez ${salon?.name}`}` +
      `${r.lastService ? ` (${r.lastService})` : ''}. On serait ravies de vous revoir !\n` +
      `Réservez votre prochain rendez-vous ici, ou répondez à ce message.`
    return buildWhatsAppLink(r.phone, msg)
  }

  const block = async (r: ClientRow) => {
    if (!salon) return
    const reason = window.prompt(`Bloquer ${r.name} ? Elle ne pourra plus réserver en ligne chez vous.\nRaison (facultatif) :`, r.noShows ? `${r.noShows} absence(s) sans prévenir` : '')
    if (reason === null) return
    setBusy(r.key)
    const { data: { session } } = await supabase.auth.getSession()
    const { error: e } = await supabase.from('client_blacklist').insert({
      establishment_id: salon.id,
      client_id: r.clientId,
      phone: r.phone,
      client_name: r.name,
      reason: reason || null,
      created_by: session?.user.id,
    })
    setBusy(null)
    if (e) return alert('Impossible de bloquer : ' + e.message)
    load()
  }

  const unblock = async (r: ClientRow) => {
    if (!r.blacklistId || !confirm(`Débloquer ${r.name} ?`)) return
    setBusy(r.key)
    const { error: e } = await supabase.from('client_blacklist').delete().eq('id', r.blacklistId)
    setBusy(null)
    if (e) return alert('Impossible de débloquer : ' + e.message)
    load()
  }

  const tabs: { key: Tab; label: string }[] = [
    { key: 'relance', label: 'À relancer' },
    { key: 'all', label: 'Toutes' },
    { key: 'absences', label: 'Absences' },
    { key: 'bloquees', label: 'Bloquées' },
  ]

  return (
    <ProSidebar>
      <div className="p-4 sm:p-6 lg:p-8 max-w-5xl space-y-5">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-gray-900">Clientes</h1>
          <p className="text-sm text-gray-500 mt-1">
            Relancez les clientes que vous n&apos;avez pas vues depuis {RELANCE_DAYS / 7} semaines, et bloquez celles qui ne viennent pas sans prévenir.
          </p>
        </div>

        {error && <div className="rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-sm px-4 py-3">{error}</div>}

        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key)}
              className={`text-sm px-3 py-1.5 rounded-full border ${tab === t.key ? 'bg-nude-700 text-white border-nude-700' : 'bg-white text-gray-700 border-gray-200 hover:border-nude-300'}`}
            >
              {t.label} ({counts[t.key]})
            </button>
          ))}
          <div className="relative ml-auto">
            <Search className="w-4 h-4 text-gray-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Nom ou téléphone"
              className="pl-9 pr-3 py-2 border border-gray-200 rounded-lg text-sm"
            />
          </div>
        </div>

        <section className="bg-white rounded-2xl border border-gray-200">
          {loading ? (
            <p className="p-6 text-sm text-gray-500">Chargement…</p>
          ) : filtered.length === 0 ? (
            <p className="p-6 text-sm text-gray-500">
              {tab === 'relance' ? 'Aucune cliente à relancer pour le moment.' : 'Aucune cliente dans cette liste.'}
            </p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {filtered.map((r) => {
                const wa = relanceLink(r)
                return (
                  <li key={r.key} className="p-4 flex flex-col sm:flex-row sm:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900 flex items-center gap-2">
                        {r.name}
                        {r.blacklistId && <span className="text-[11px] px-2 py-0.5 rounded-full bg-red-100 text-red-700">Bloquée</span>}
                        {r.noShows > 0 && (
                          <span className="text-[11px] px-2 py-0.5 rounded-full bg-orange-100 text-orange-800 inline-flex items-center gap-1">
                            <UserX className="w-3 h-3" /> {r.noShows} absence{r.noShows > 1 ? 's' : ''}
                          </span>
                        )}
                      </p>
                      <p className="text-xs text-gray-500">
                        {r.phone || 'Pas de téléphone'} · {r.visits} visite{r.visits > 1 ? 's' : ''}
                        {r.lastVisit && ` · dernière le ${new Date(r.lastVisit + 'T12:00:00').toLocaleDateString('fr-FR')}${r.lastService ? ` (${r.lastService})` : ''}`}
                        {r.nextAppointment && ` · prochain RDV le ${new Date(r.nextAppointment + 'T12:00:00').toLocaleDateString('fr-FR')}`}
                      </p>
                    </div>
                    <div className="flex flex-wrap gap-2">
                      {r.phone && (
                        <a href={`tel:${r.phone}`} className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50" aria-label="Appeler" title="Appeler">
                          <Phone className="w-4 h-4" />
                        </a>
                      )}
                      {wa && !r.blacklistId && (
                        <a
                          href={wa}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 text-sm font-medium px-3 py-2 rounded-lg border border-green-200 text-green-700 hover:bg-green-50"
                        >
                          <MessageCircle className="w-4 h-4" /> Relancer
                        </a>
                      )}
                      {r.blacklistId ? (
                        <button
                          onClick={() => unblock(r)}
                          disabled={busy === r.key}
                          className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50"
                        >
                          <Undo2 className="w-4 h-4" /> Débloquer
                        </button>
                      ) : (
                        <button
                          onClick={() => block(r)}
                          disabled={busy === r.key || (!r.clientId && !r.phone)}
                          className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-40"
                          title={!r.clientId && !r.phone ? 'Impossible sans compte ni téléphone' : 'Bloquer les réservations en ligne'}
                        >
                          <Ban className="w-4 h-4" /> Bloquer
                        </button>
                      )}
                    </div>
                  </li>
                )
              })}
            </ul>
          )}
        </section>
      </div>
    </ProSidebar>
  )
}
