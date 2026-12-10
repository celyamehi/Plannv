'use client'

// Admin : préinscrire des salons, gérer les demandes de revendication, envoyer les liens d'invitation.
import { validateSalonLocation } from '@/lib/location-validation'
import { useCallback, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Check, X, Copy, MessageCircle, Trash2, Upload, Plus, ExternalLink, Download, Link2 } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import LocationPicker, { type LocationData } from '@/components/ui/LocationPicker'
import { buildWhatsAppLink } from '@/lib/whatsapp'

const CATEGORIES = [
  { value: 'institut', label: 'Institut de beauté' },
  { value: 'coiffeur', label: 'Coiffeur' },
  { value: 'manucure', label: 'Manucure et pédicure' },
  { value: 'spa', label: 'Spa' },
  { value: 'barbier', label: 'Barbier' },
  { value: 'medecine_esthetique', label: 'Médecine esthétique' },
]
const categoryLabel = (v: string) => CATEGORIES.find((c) => c.value === v)?.label || v

const CSV_TEMPLATE =
  'nom;categorie;ville;adresse;telephone;instagram;latitude;longitude\n' +
  'Institut Exemple;institut;Béjaïa;Rue des Frères Mellali;0551234567;institut.exemple;36.7525;5.0843\n'

function inviteMessage(salon: string, link: string) {
  return (
    `Bonjour, votre salon ${salon} est déjà référencé sur Kalendo, la plateforme de réservation beauté en Algérie.\n` +
    `Vos clientes peuvent vous trouver ; pour recevoir leurs réservations en ligne 24h/24, il vous reste à finaliser votre inscription (2 minutes, 30 jours gratuits) :\n${link}`
  )
}

/** Lecture d'un CSV simple (séparateur ; ou ,) avec en-tête */
function parseCsv(text: string) {
  const lines = text.replace(/^﻿/, '').replace(/\r/g, '').split('\n').filter((l) => l.trim())
  if (lines.length < 2) return []
  const sep = lines[0].includes(';') ? ';' : ','
  const split = (line: string) => {
    const out: string[] = []
    let cur = ''
    let quoted = false
    for (const ch of line) {
      if (ch === '"') quoted = !quoted
      else if (ch === sep && !quoted) {
        out.push(cur)
        cur = ''
      } else cur += ch
    }
    out.push(cur)
    return out.map((v) => v.trim())
  }
  const head = split(lines[0]).map((h) => h.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, ''))
  const idx = (...names: string[]) => head.findIndex((h) => names.includes(h))
  const col = {
    name: idx('nom', 'name'),
    category: idx('categorie', 'category'),
    city: idx('ville', 'commune', 'city'),
    address: idx('adresse', 'address'),
    phone: idx('telephone', 'tel', 'phone'),
    instagram: idx('instagram'),
    latitude: idx('latitude', 'lat'),
    longitude: idx('longitude', 'lng', 'lon'),
  }
  return lines.slice(1).map((line) => {
    const v = split(line)
    const get = (i: number) => (i >= 0 ? v[i] || '' : '')
    return {
      name: get(col.name),
      category: get(col.category),
      city: get(col.city),
      address: get(col.address),
      phone: get(col.phone),
      instagram: get(col.instagram),
      latitude: get(col.latitude).replace(',', '.'),
      longitude: get(col.longitude).replace(',', '.'),
    }
  })
}

export default function AdminSalonsPage() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [salons, setSalons] = useState<any[]>([])
  const [claims, setClaims] = useState<any[]>([])
  const [message, setMessage] = useState<{ type: 'ok' | 'error'; text: string } | null>(null)
  const [links, setLinks] = useState<Record<string, string>>({}) // id salon ou demande -> lien
  const [busy, setBusy] = useState<string | null>(null)
  const [offreChoisie, setOffreChoisie] = useState<Record<string, 'solo' | 'gerante' | 'equipe'>>({}) // id demande -> formule
  const [filter, setFilter] = useState('')

  // Formulaire d'ajout
  const emptyForm = { name: '', category: 'institut', phone: '', instagram: '' }
  const [form, setForm] = useState(emptyForm)
  const [location, setLocation] = useState<LocationData | null>(null)
  const [pickerKey, setPickerKey] = useState(0)

  // Import CSV
  const [csvRows, setCsvRows] = useState<ReturnType<typeof parseCsv>>([])

  const api = useCallback(
    async (url: string, init?: RequestInit) => {
      const res = await fetch(url, {
        ...init,
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}`, ...(init?.headers || {}) },
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Erreur serveur')
      return body
    },
    [token]
  )

  const load = useCallback(async () => {
    if (!token) return
    try {
      const data = await api('/api/admin/salons')
      setSalons(data.salons || [])
      setClaims(data.claims || [])
      if (data.claimsError) setMessage({ type: 'error', text: 'Demandes : ' + data.claimsError })
    } catch (e: any) {
      setMessage({ type: 'error', text: e.message })
    } finally {
      setLoading(false)
    }
  }, [api, token])

  useEffect(() => {
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return router.push('/admin/login')
      const { data: profile } = await supabase.from('profiles').select('user_type').eq('id', session.user.id).single()
      if (profile?.user_type !== 'admin') return router.push('/admin/login')
      setToken(session.access_token)
    })()
  }, [router])

  useEffect(() => {
    load()
  }, [load])

  const flash = (type: 'ok' | 'error', text: string) => {
    setMessage({ type, text })
    setTimeout(() => setMessage(null), 6000)
  }

  const addOne = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!form.name.trim()) return flash('error', 'Nom obligatoire.')
    const locationError = validateSalonLocation(location || {}, { requireMapPosition: false })
    if (locationError) return flash('error', locationError)
    setBusy('add')
    try {
      const res = await api('/api/admin/salons', {
        method: 'POST',
        body: JSON.stringify({
          source: 'admin',
          publish: true, // ajout à la main : catégorie déjà choisie
          salons: [{ ...form, city: location?.city, address: location?.address, latitude: location?.latitude, longitude: location?.longitude }],
        }),
      })
      if (res.errors?.length) flash('error', res.errors[0].error)
      else {
        flash('ok', `${form.name} ajouté.`)
        setForm(emptyForm)
        setLocation(null)
        setPickerKey((k) => k + 1)
        load()
      }
    } catch (e: any) {
      flash('error', e.message)
    } finally {
      setBusy(null)
    }
  }

  const importCsv = async () => {
    setBusy('csv')
    try {
      const res = await api('/api/admin/salons', { method: 'POST', body: JSON.stringify({ source: 'csv', salons: csvRows }) })
      flash(
        res.errors?.length ? 'error' : 'ok',
        `${res.created.length} salon(s) ajouté(s) en brouillon, à vérifier ci-dessous` +
          (res.errors?.length ? ` · ${res.errors.length} ignoré(s) : ${res.errors.slice(0, 3).map((x: any) => `${x.name || 'ligne ' + x.line} (${x.error})`).join(', ')}` : '')
      )
      setCsvRows([])
      load()
    } catch (e: any) {
      flash('error', e.message)
    } finally {
      setBusy(null)
    }
  }

  const claimAction = async (action: 'approve' | 'reject' | 'invite', payload: Record<string, string>, key: string) => {
    setBusy(key)
    try {
      const res = await api('/api/admin/claims', { method: 'POST', body: JSON.stringify({ action, ...payload }) })
      if (res.activated) {
        flash('ok', `${res.salonName} est activé : la gérante a reçu un email et son essai de 30 jours commence.`)
      } else if (res.link) {
        setLinks((l) => ({ ...l, [key]: res.link }))
        flash('ok', res.emailSent ? 'Lien créé et envoyé par email.' : 'Lien créé : copiez-le ou envoyez-le sur WhatsApp.')
      } else flash('ok', 'Demande refusée.')
      load()
    } catch (e: any) {
      flash('error', e.message)
    } finally {
      setBusy(null)
    }
  }

  const updateSalon = async (s: any, fields: Record<string, unknown>) => {
    setBusy(s.id)
    try {
      await api('/api/admin/salons', { method: 'PATCH', body: JSON.stringify({ id: s.id, ...fields }) })
      setSalons((list) => list.map((x) => (x.id === s.id ? { ...x, ...fields } : x)))
      if (fields.is_active === true) flash('ok', `${s.name} est maintenant visible sur Kalendo.`)
    } catch (e: any) {
      flash('error', e.message)
    } finally {
      setBusy(null)
    }
  }

  const remove = async (s: any) => {
    if (!confirm(`Supprimer la fiche « ${s.name} » ?`)) return
    try {
      await api(`/api/admin/salons?id=${s.id}`, { method: 'DELETE' })
      load()
    } catch (e: any) {
      flash('error', e.message)
    }
  }

  const copy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text)
      flash('ok', 'Copié.')
    } catch {
      window.prompt('Copiez :', text)
    }
  }

  const pendingClaims = claims.filter((c) => c.status === 'pending')
  const drafts = salons.filter((s) => s.is_active === false)
  const shownSalons = salons.filter((s) => s.is_active !== false).filter(
    (s) => !filter || `${s.name} ${s.city}`.toLowerCase().includes(filter.toLowerCase())
  )

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <div className="w-10 h-10 border-4 border-nude-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50 pb-16">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <Link href="/admin" className="p-2 rounded-lg hover:bg-gray-100" aria-label="Retour à l'admin">
              <ArrowLeft className="w-5 h-5" />
            </Link>
            <div>
              <h1 className="font-bold text-gray-900">Salons préinscrits</h1>
              <p className="text-xs text-gray-500">{drafts.length} brouillon(s) · {salons.length - drafts.length} fiche(s) en ligne · {pendingClaims.length} demande(s) à vérifier</p>
            </div>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {message && (
          <div className={`rounded-xl px-4 py-3 text-sm ${message.type === 'ok' ? 'bg-green-50 text-green-800 border border-green-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>
            {message.text}
          </div>
        )}

        {/* Demandes de revendication */}
        <section className="bg-white rounded-2xl border border-gray-200 p-5">
          <h2 className="font-bold text-gray-900">Demandes de revendication</h2>
          <p className="text-sm text-gray-500 mb-3">
            La gérante a créé son compte. Appelez-la pour vérifier qu&apos;elle gère bien le salon, puis validez : le salon lui est rattaché et activé, et son essai de 30 jours commence. Refuser libère le salon.
          </p>
          {claims.length === 0 ? (
            <p className="text-sm text-gray-500 py-2">Aucune demande pour le moment.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {claims.map((c) => {
                const salon = Array.isArray(c.establishments) ? c.establishments[0] : c.establishments
                const link = links[c.id] || (c.token ? `${window.location.origin}/revendiquer/finaliser?token=${c.token}` : null)
                return (
                  <li key={c.id} className="py-3 flex flex-col md:flex-row md:items-center gap-3">
                    <div className="flex-1 min-w-0">
                      <p className="font-medium text-gray-900">
                        {salon?.name} <span className="text-gray-400 font-normal">· {salon?.city}</span>
                      </p>
                      <p className="text-sm text-gray-600">
                        {c.kind === 'invite' ? 'Invitation envoyée par Kalendo' : `${c.first_name || ''} ${c.last_name || ''}`}
                        {c.user_id && <span className="ml-1 text-xs px-2 py-0.5 rounded-full bg-green-50 text-green-700">compte créé</span>}
                        {c.phone && (
                          <>
                            {' · '}
                            <a href={`tel:${c.phone}`} className="text-nude-700 underline">{c.phone}</a>
                          </>
                        )}
                        {c.email && ` · ${c.email}`}
                      </p>
                      <p className="text-xs text-gray-400">{new Date(c.created_at).toLocaleString('fr-FR')}</p>
                    </div>
                    {c.status === 'pending' ? (
                      <div className="flex gap-2">
                        {c.user_id && (
                          <select
                            value={offreChoisie[c.id] || 'solo'}
                            onChange={(e) => setOffreChoisie((o) => ({ ...o, [c.id]: e.target.value as 'solo' | 'gerante' | 'equipe' }))}
                            className="text-sm px-2 py-2 rounded-lg border border-gray-200 bg-white"
                          >
                            <option value="solo">Solo (1 000 DA)</option>
                            <option value="gerante">Gérante + 3 employées (1 500 DA)</option>
                            <option value="equipe">Équipe jusqu'à 10 comptes (2 500 DA)</option>
                          </select>
                        )}
                        <button
                          onClick={() => claimAction('approve', { claimId: c.id, offre: offreChoisie[c.id] || 'solo' }, c.id)}
                          disabled={busy === c.id}
                          className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                        >
                          <Check className="w-4 h-4" /> {c.user_id ? 'Valider et activer' : 'Valider'}
                        </button>
                        <button
                          onClick={() => confirm('Refuser cette demande ?') && claimAction('reject', { claimId: c.id }, c.id)}
                          disabled={busy === c.id}
                          className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50"
                        >
                          <X className="w-4 h-4" /> Refuser
                        </button>
                      </div>
                    ) : (
                      link && <LinkActions link={link} phone={c.phone} salonName={salon?.name} onCopy={copy} />
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </section>

        <div className="grid lg:grid-cols-2 gap-6">
          {/* Ajouter un salon */}
          <section className="bg-white rounded-2xl border border-gray-200 p-5">
            <h2 className="font-bold text-gray-900 mb-3 flex items-center gap-2">
              <Plus className="w-4 h-4" /> Ajouter un salon
            </h2>
            <form onSubmit={addOne} className="space-y-3">
              <input
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Nom du salon"
                className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm"
                required
              />
              <div className="grid grid-cols-2 gap-3">
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white"
                >
                  {CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{c.label}</option>
                  ))}
                </select>
                <input
                  value={form.phone}
                  onChange={(e) => setForm({ ...form, phone: e.target.value })}
                  placeholder="Téléphone (optionnel)"
                  className="px-3 py-2.5 border border-gray-200 rounded-xl text-sm"
                />
              </div>
              <input
                value={form.instagram}
                onChange={(e) => setForm({ ...form, instagram: e.target.value })}
                placeholder="Instagram (optionnel, sans @)"
                className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm"
              />
              <LocationPicker key={pickerKey} onLocationSelect={setLocation} initialLocation={{ wilaya: 'Béjaïa', city: 'Béjaïa' }} />
              <button
                type="submit"
                disabled={busy === 'add'}
                className="w-full bg-nude-700 hover:bg-nude-800 text-white font-semibold text-sm px-4 py-2.5 rounded-xl disabled:opacity-50"
              >
                {busy === 'add' ? 'Ajout…' : 'Ajouter le salon'}
              </button>
            </form>
          </section>

          {/* Import CSV */}
          <section className="bg-white rounded-2xl border border-gray-200 p-5 h-fit">
            <h2 className="font-bold text-gray-900 mb-1 flex items-center gap-2">
              <Upload className="w-4 h-4" /> Importer une liste (CSV)
            </h2>
            <p className="text-sm text-gray-500 mb-3">
              Colonnes : nom, categorie, ville, adresse, telephone, instagram, latitude, longitude. Catégories possibles :{' '}
              {CATEGORIES.map((c) => c.value).join(', ')}. Les doublons (même nom, même ville) sont ignorés.
            </p>
            <div className="flex flex-wrap gap-2 mb-3">
              <a
                href={`data:text/csv;charset=utf-8,${encodeURIComponent('﻿' + CSV_TEMPLATE)}`}
                download="modele-salons-kalendo.csv"
                className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50"
              >
                <Download className="w-4 h-4" /> Modèle CSV
              </a>
              <label className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50 cursor-pointer">
                <Upload className="w-4 h-4" /> Choisir un fichier
                <input
                  type="file"
                  accept=".csv,text/csv"
                  className="hidden"
                  onChange={async (e) => {
                    const file = e.target.files?.[0]
                    if (file) setCsvRows(parseCsv(await file.text()))
                    e.target.value = ''
                  }}
                />
              </label>
            </div>
            {csvRows.length > 0 && (
              <div className="space-y-3">
                <div className="max-h-56 overflow-auto border border-gray-100 rounded-lg">
                  <table className="w-full text-xs">
                    <thead className="bg-gray-50 text-gray-500">
                      <tr>
                        <th className="text-left p-2">Nom</th>
                        <th className="text-left p-2">Catégorie</th>
                        <th className="text-left p-2">Ville</th>
                        <th className="text-left p-2">Tél.</th>
                      </tr>
                    </thead>
                    <tbody>
                      {csvRows.map((r, i) => (
                        <tr key={i} className="border-t border-gray-100">
                          <td className="p-2">{r.name || <span className="text-red-600">manquant</span>}</td>
                          <td className="p-2">{r.category}</td>
                          <td className="p-2">{r.city || <span className="text-red-600">manquante</span>}</td>
                          <td className="p-2">{r.phone}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
                <button
                  onClick={importCsv}
                  disabled={busy === 'csv'}
                  className="w-full bg-nude-700 hover:bg-nude-800 text-white font-semibold text-sm px-4 py-2.5 rounded-xl disabled:opacity-50"
                >
                  {busy === 'csv' ? 'Import…' : `Importer ${csvRows.length} salon(s)`}
                </button>
              </div>
            )}
          </section>
        </div>

        {/* Brouillons : catégorie à confirmer avant publication */}
        <section className="bg-white rounded-2xl border border-amber-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-1">
            <h2 className="font-bold text-gray-900">À vérifier avant publication ({drafts.length})</h2>
          </div>
          <p className="text-sm text-gray-500 mb-3">
            Ces fiches sont invisibles sur le site. Vérifiez le nom et la catégorie, puis publiez-les une par une.
          </p>
          {drafts.length === 0 ? (
            <p className="text-sm text-gray-500 py-2">Aucun brouillon. Les salons importés arrivent ici.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {drafts.map((s) => (
                <li key={s.id} className="py-3 flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900">{s.name}</p>
                    <p className="text-sm text-gray-500 truncate">
                      {[s.address, s.city].filter(Boolean).join(', ')}
                      {s.phone && ` · ${s.phone}`}
                      {s.instagram && (
                        <>
                          {' · '}
                          <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener noreferrer" className="text-nude-700 underline">
                            @{s.instagram}
                          </a>
                        </>
                      )}
                      {!s.latitude && <span className="text-amber-700"> · pas sur la carte</span>}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <select
                      value={s.category}
                      onChange={(e) => updateSalon(s, { category: e.target.value })}
                      disabled={busy === s.id}
                      aria-label={`Catégorie de ${s.name}`}
                      className="px-3 py-2 border border-gray-200 rounded-lg text-sm bg-white"
                    >
                      {CATEGORIES.map((c) => (
                        <option key={c.value} value={c.value}>{c.label}</option>
                      ))}
                    </select>
                    <button
                      onClick={() => updateSalon(s, { is_active: true })}
                      disabled={busy === s.id}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg bg-green-600 text-white hover:bg-green-700 disabled:opacity-50"
                    >
                      <Check className="w-4 h-4" /> Publier
                    </button>
                    <a
                      href={`/establishments/${s.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50"
                      aria-label="Aperçu de la fiche"
                      title="Aperçu de la fiche"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button
                      onClick={() => remove(s)}
                      className="p-2 rounded-lg border border-gray-200 text-red-600 hover:bg-red-50"
                      aria-label="Supprimer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>

        {/* Liste des fiches non revendiquées */}
        <section className="bg-white rounded-2xl border border-gray-200 p-5">
          <div className="flex flex-wrap items-center justify-between gap-3 mb-3">
            <h2 className="font-bold text-gray-900">En ligne, sans gérante ({salons.length - drafts.length})</h2>
            <input
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              placeholder="Filtrer par nom ou ville"
              className="px-3 py-2 border border-gray-200 rounded-lg text-sm"
            />
          </div>
          {shownSalons.length === 0 ? (
            <p className="text-sm text-gray-500 py-2">Aucune fiche.</p>
          ) : (
            <ul className="divide-y divide-gray-100">
              {shownSalons.map((s) => (
                <li key={s.id} className="py-3 flex flex-col md:flex-row md:items-center gap-3">
                  <div className="flex-1 min-w-0">
                    <p className="font-medium text-gray-900">
                      {s.name}{' '}
                      <span className="text-xs font-normal px-2 py-0.5 rounded-full bg-gray-100 text-gray-600">{categoryLabel(s.category)}</span>
                    </p>
                    <p className="text-sm text-gray-500 truncate">
                      {[s.address, s.city].filter(Boolean).join(', ')}
                      {s.phone && ` · ${s.phone}`}
                      {s.instagram && (
                        <>
                          {' · '}
                          <a href={`https://instagram.com/${s.instagram}`} target="_blank" rel="noopener noreferrer" className="text-nude-700 underline">
                            @{s.instagram}
                          </a>
                        </>
                      )}
                      {!s.latitude && <span className="text-amber-700"> · pas sur la carte</span>}
                    </p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {links[s.id] ? (
                      <LinkActions link={links[s.id]} phone={s.phone} salonName={s.name} onCopy={copy} />
                    ) : (
                      <button
                        onClick={() => claimAction('invite', { establishmentId: s.id, phone: s.phone || '' }, s.id)}
                        disabled={busy === s.id}
                        className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg bg-nude-700 text-white hover:bg-nude-800 disabled:opacity-50"
                      >
                        <Link2 className="w-4 h-4" /> Lien d&apos;invitation
                      </button>
                    )}
                    <button
                      onClick={() => updateSalon(s, { is_active: false })}
                      disabled={busy === s.id}
                      className="text-sm px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50"
                      title="Remettre en brouillon (invisible)"
                    >
                      Masquer
                    </button>
                    <a
                      href={`/establishments/${s.slug}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="p-2 rounded-lg border border-gray-200 hover:bg-gray-50"
                      aria-label="Voir la fiche"
                      title="Voir la fiche"
                    >
                      <ExternalLink className="w-4 h-4" />
                    </a>
                    <button
                      onClick={() => remove(s)}
                      className="p-2 rounded-lg border border-gray-200 text-red-600 hover:bg-red-50"
                      aria-label="Supprimer"
                      title="Supprimer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      </main>
    </div>
  )
}

function LinkActions({
  link,
  phone,
  salonName,
  onCopy,
}: {
  link: string
  phone?: string | null
  salonName?: string
  onCopy: (t: string) => void
}) {
  const wa = buildWhatsAppLink(phone, inviteMessage(salonName || 'votre salon', link))
  return (
    <div className="flex flex-wrap gap-2">
      <button onClick={() => onCopy(link)} className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50">
        <Copy className="w-4 h-4" /> Copier le lien
      </button>
      <button
        onClick={() => onCopy(inviteMessage(salonName || 'votre salon', link))}
        className="inline-flex items-center gap-1.5 text-sm px-3 py-2 rounded-lg border border-gray-200 hover:bg-gray-50"
        title="Message prêt à coller dans Instagram"
      >
        <Copy className="w-4 h-4" /> Copier le message
      </button>
      {wa && (
        <a
          href={wa}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1.5 text-sm font-semibold px-3 py-2 rounded-lg border border-green-200 text-green-700 hover:bg-green-50"
        >
          <MessageCircle className="w-4 h-4" /> WhatsApp
        </a>
      )}
    </div>
  )
}
