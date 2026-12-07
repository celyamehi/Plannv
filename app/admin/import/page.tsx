'use client'

// Admin : importer dans un compte pro les données de son ancien logiciel (Excel ou CSV).
// 1. compte pro  2. fichier  3. type de données  4. colonnes reconnues  5. aperçu  6. import
import { useCallback, useEffect, useMemo, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { ArrowLeft, Upload, FileSpreadsheet, Check, AlertTriangle, Loader2, Users, Scissors, Contact, CalendarDays } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { readSpreadsheet, type Cell, type Sheet } from '@/lib/import/read-file'
import { FIELDS, KIND_LABELS, autoMap, findHeaderRow, guessKind, isBlocking, prepareRows, toText, type ImportKind } from '@/lib/import/mapping'

type Account = { userId: string; name: string; email: string; salons: { id: string; name: string; city: string | null }[] }
type ImportResult = { created: number; skipped: number; errors: { line: number; error: string }[]; notes: string[] }

const KIND_ICONS: Record<ImportKind, typeof Users> = { staff: Users, services: Scissors, clients: Contact, appointments: CalendarDays }
const KIND_ORDER: ImportKind[] = ['staff', 'services', 'clients', 'appointments']
const BATCH = 500

export default function AdminImportPage() {
  const router = useRouter()
  const [token, setToken] = useState<string | null>(null)
  const [accounts, setAccounts] = useState<Account[]>([])
  const [accountQuery, setAccountQuery] = useState('')
  const [salonId, setSalonId] = useState('')
  const [error, setError] = useState<string | null>(null)

  const [fileName, setFileName] = useState('')
  const [sheets, setSheets] = useState<Sheet[]>([])
  const [sheetIndex, setSheetIndex] = useState(0)
  const [reading, setReading] = useState(false)
  const [headerRow, setHeaderRow] = useState(0)
  const [kind, setKind] = useState<ImportKind>('clients')
  const [map, setMap] = useState<Record<string, number>>({})

  const [confirming, setConfirming] = useState(false)
  const [importing, setImporting] = useState<{ done: number; total: number } | null>(null)
  const [result, setResult] = useState<ImportResult | null>(null)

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
    if (!token) return
    api('/api/admin/import')
      .then((data) => {
        const list: Account[] = data.accounts || []
        setAccounts(list)
        // Arrivée depuis la liste des comptes : /admin/import?pro=<id>
        const pro = new URLSearchParams(window.location.search).get('pro')
        const acc = list.find((a) => a.userId === pro)
        if (acc?.salons[0]) setSalonId(acc.salons[0].id)
      })
      .catch((e) => setError(e.message))
  }, [api, token])

  const salonOptions = useMemo(() => {
    const q = accountQuery.trim().toLowerCase()
    return accounts
      .flatMap((a) => a.salons.map((s) => ({ ...s, account: a })))
      .filter((o) => !q || `${o.name} ${o.city || ''} ${o.account.name} ${o.account.email}`.toLowerCase().includes(q))
  }, [accounts, accountQuery])
  const selectedSalon = useMemo(
    () => accounts.flatMap((a) => a.salons.map((s) => ({ ...s, account: a }))).find((s) => s.id === salonId) || null,
    [accounts, salonId]
  )
  const accountsWithoutSalon = accounts.filter((a) => !a.salons.length).length

  const rows = useMemo(() => sheets[sheetIndex]?.rows || [], [sheets, sheetIndex])
  const headers: Cell[] = rows[headerRow] || []

  const applySheet = (list: Sheet[], index: number, forcedKind?: ImportKind) => {
    const r = list[index]?.rows || []
    const h = findHeaderRow(r)
    const k = forcedKind || guessKind(r[h] || [])
    setHeaderRow(h)
    setKind(k)
    setMap(autoMap(k, r[h] || []))
    setResult(null)
    setConfirming(false)
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    setError(null)
    setReading(true)
    setResult(null)
    try {
      const list = await readSpreadsheet(file)
      // Première feuille qui contient des données
      const first = Math.max(0, list.findIndex((s) => s.rows.filter((r) => r?.some((c) => c !== null)).length > 1))
      setFileName(file.name)
      setSheets(list)
      setSheetIndex(first)
      applySheet(list, first)
    } catch (e: any) {
      setError(e.message || 'Fichier illisible.')
      setSheets([])
    } finally {
      setReading(false)
    }
  }

  const prepared = useMemo(() => (rows.length ? prepareRows(kind, rows, headerRow, map) : []), [kind, rows, headerRow, map])
  const ready = prepared.filter((p) => !p.problems.some(isBlocking))
  const blocked = prepared.length - ready.length
  const missingRequired = FIELDS[kind].filter((f) => f.required && (map[f.key] === undefined || map[f.key] < 0))
  const nameMissing = (kind === 'clients' || kind === 'staff') && [map.full_name, map.first_name, map.phone].every((v) => v === undefined || v < 0)

  const sample = (col: number) => {
    for (const r of rows.slice(headerRow + 1, headerRow + 30)) {
      const v = r?.[col]
      if (v !== null && v !== undefined && String(v).trim() !== '') return toText(v).slice(0, 40)
    }
    return ''
  }

  const runImport = async () => {
    if (!selectedSalon) return
    setConfirming(false)
    setError(null)
    const total = ready.length
    const merged: ImportResult = { created: 0, skipped: 0, errors: [], notes: [] }
    setImporting({ done: 0, total })
    try {
      for (let i = 0; i < total; i += BATCH) {
        const batch = ready.slice(i, i + BATCH).map((p) => ({ line: p.line, data: p.data }))
        const r: ImportResult = await api('/api/admin/import', {
          method: 'POST',
          body: JSON.stringify({ establishmentId: selectedSalon.id, kind, rows: batch }),
        })
        merged.created += r.created
        merged.skipped += r.skipped
        merged.errors.push(...r.errors)
        r.notes.forEach((n) => !merged.notes.includes(n) && merged.notes.push(n))
        setImporting({ done: Math.min(i + BATCH, total), total })
      }
      setResult(merged)
    } catch (e: any) {
      setError(e.message)
      if (merged.created || merged.skipped) setResult(merged)
    } finally {
      setImporting(null)
    }
  }

  const fieldList = FIELDS[kind]
  const previewKeys = Object.keys(prepared[0]?.data || {})

  return (
    <div className="min-h-screen bg-gray-50 pb-16">
      <header className="bg-white border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 h-16 flex items-center gap-3">
          <Link href="/admin" className="p-2 rounded-lg hover:bg-gray-100" aria-label="Retour à l'admin">
            <ArrowLeft className="w-5 h-5" />
          </Link>
          <div>
            <h1 className="font-bold text-gray-900">Importer les données d&apos;un salon</h1>
            <p className="text-xs text-gray-500">Excel (.xlsx) ou CSV exporté de n&apos;importe quel logiciel</p>
          </div>
        </div>
      </header>

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-5">
        {error && <div className="rounded-xl px-4 py-3 text-sm bg-red-50 text-red-700 border border-red-200">{error}</div>}

        {/* 1. Compte pro */}
        <section className="bg-white rounded-2xl border border-gray-200 p-5">
          <h2 className="font-bold text-gray-900">1. Compte pro</h2>
          <p className="text-sm text-gray-500 mb-3">Le salon qui recevra les données.</p>
          <div className="grid sm:grid-cols-2 gap-3">
            <input
              value={accountQuery}
              onChange={(e) => setAccountQuery(e.target.value)}
              placeholder="Rechercher un salon, un nom, un email…"
              className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm"
            />
            <select value={salonId} onChange={(e) => setSalonId(e.target.value)} className="w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm bg-white">
              <option value="">— Choisir le salon —</option>
              {salonOptions.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.name}
                  {o.city ? ` (${o.city})` : ''} · {o.account.email}
                </option>
              ))}
            </select>
          </div>
          {selectedSalon && (
            <p className="mt-3 text-sm text-gray-700 inline-flex items-center gap-1.5">
              <Check className="w-4 h-4 text-green-600" />
              Import dans <strong>{selectedSalon.name}</strong> — compte {selectedSalon.account.name} ({selectedSalon.account.email})
            </p>
          )}
          {accountsWithoutSalon > 0 && (
            <p className="mt-2 text-xs text-gray-500">{accountsWithoutSalon} compte(s) pro sans salon ne sont pas listés : le salon doit d&apos;abord être créé.</p>
          )}
        </section>

        {/* 2. Fichier */}
        <section className="bg-white rounded-2xl border border-gray-200 p-5">
          <h2 className="font-bold text-gray-900">2. Fichier</h2>
          <p className="text-sm text-gray-500 mb-3">
            Ordre conseillé : <strong>Équipe</strong>, puis <strong>Prestations</strong>, <strong>Clientes</strong>, et enfin <strong>Rendez-vous</strong> (un fichier à la fois).
          </p>
          <label
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault()
              onFile(e.dataTransfer.files?.[0])
            }}
            className="flex flex-col items-center justify-center gap-2 border-2 border-dashed border-gray-300 hover:border-nude-400 rounded-2xl px-4 py-8 cursor-pointer text-center"
          >
            {reading ? <Loader2 className="w-7 h-7 text-nude-600 animate-spin" /> : <Upload className="w-7 h-7 text-nude-600" />}
            <span className="text-sm font-semibold text-gray-800">{fileName || 'Cliquez ou déposez le fichier ici'}</span>
            <span className="text-xs text-gray-500">.xlsx, .csv ou .txt · pour un ancien .xls, l&apos;enregistrer d&apos;abord en .xlsx</span>
            <input
              type="file"
              accept=".xlsx,.csv,.txt,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="sr-only"
              onChange={(e) => {
                onFile(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </label>
          {sheets.length > 1 && (
            <div className="mt-3 flex items-center gap-2 text-sm">
              <FileSpreadsheet className="w-4 h-4 text-gray-500" />
              <span className="text-gray-600">Feuille :</span>
              <select
                value={sheetIndex}
                onChange={(e) => {
                  setSheetIndex(Number(e.target.value))
                  applySheet(sheets, Number(e.target.value))
                }}
                className="px-2 py-1.5 border border-gray-200 rounded-lg bg-white"
              >
                {sheets.map((s, i) => (
                  <option key={i} value={i}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>
          )}
        </section>

        {rows.length > 0 && (
          <>
            {/* 3. Type */}
            <section className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-bold text-gray-900">3. Que contient ce fichier ?</h2>
              <p className="text-sm text-gray-500 mb-3">Détecté automatiquement, à corriger si besoin.</p>
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
                {KIND_ORDER.map((k) => {
                  const Icon = KIND_ICONS[k]
                  const active = k === kind
                  return (
                    <button
                      key={k}
                      type="button"
                      onClick={() => {
                        setKind(k)
                        setMap(autoMap(k, headers))
                        setResult(null)
                      }}
                      className={`text-left rounded-xl border-2 p-3 transition-colors ${active ? 'border-nude-600 bg-nude-50' : 'border-gray-200 hover:border-gray-300'}`}
                    >
                      <Icon className={`w-5 h-5 mb-1 ${active ? 'text-nude-700' : 'text-gray-400'}`} />
                      <p className="font-semibold text-sm text-gray-900">{KIND_LABELS[k].label}</p>
                      <p className="text-xs text-gray-500">{KIND_LABELS[k].hint}</p>
                    </button>
                  )
                })}
              </div>
            </section>

            {/* 4. Colonnes */}
            <section className="bg-white rounded-2xl border border-gray-200 p-5">
              <div className="flex flex-wrap items-end justify-between gap-3 mb-3">
                <div>
                  <h2 className="font-bold text-gray-900">4. Colonnes reconnues</h2>
                  <p className="text-sm text-gray-500">Chaque information Kalendo et la colonne du fichier qui la contient.</p>
                </div>
                <label className="text-xs text-gray-600 flex items-center gap-2">
                  Ligne des titres
                  <input
                    type="number"
                    min={1}
                    max={Math.min(rows.length, 50)}
                    value={headerRow + 1}
                    onChange={(e) => {
                      const h = Math.max(0, Math.min(rows.length - 1, Number(e.target.value) - 1))
                      setHeaderRow(h)
                      setMap(autoMap(kind, rows[h] || []))
                    }}
                    className="w-16 px-2 py-1 border border-gray-200 rounded-lg"
                  />
                </label>
              </div>
              <div className="grid sm:grid-cols-2 gap-x-6 gap-y-2">
                {fieldList.map((f) => {
                  const col = map[f.key] ?? -1
                  return (
                    <div key={f.key} className="flex items-center gap-3 min-w-0">
                      <span className="w-40 shrink-0 text-sm text-gray-700">
                        {f.label}
                        {f.required && <span className="text-red-600"> *</span>}
                      </span>
                      <select
                        value={col}
                        onChange={(e) => setMap({ ...map, [f.key]: Number(e.target.value) })}
                        className={`flex-1 min-w-0 px-2 py-1.5 border rounded-lg text-sm bg-white ${col >= 0 ? 'border-green-300' : 'border-gray-200 text-gray-400'}`}
                      >
                        <option value={-1}>— Pas dans le fichier —</option>
                        {headers.map((h, i) => (
                          <option key={i} value={i}>
                            {toText(h) || `Colonne ${i + 1}`}
                            {sample(i) ? ` (ex. ${sample(i)})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  )
                })}
              </div>
              {(missingRequired.length > 0 || nameMissing) && (
                <p className="mt-3 text-sm text-amber-700 inline-flex items-center gap-1.5">
                  <AlertTriangle className="w-4 h-4" />
                  {nameMissing ? 'Choisissez au moins la colonne du nom ou du téléphone.' : `À choisir : ${missingRequired.map((f) => f.label).join(', ')}.`}
                </p>
              )}
            </section>

            {/* 5. Aperçu */}
            <section className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-bold text-gray-900">5. Aperçu</h2>
              <p className="text-sm text-gray-500 mb-3">
                <strong className="text-gray-900">{ready.length}</strong> ligne(s) prête(s)
                {blocked > 0 && (
                  <>
                    {' · '}
                    <strong className="text-red-700">{blocked}</strong> ignorée(s) car incomplète(s)
                  </>
                )}
                . Les doublons déjà présents dans le salon seront sautés.
              </p>
              <div className="overflow-x-auto border border-gray-100 rounded-xl">
                <table className="min-w-full text-xs">
                  <thead className="bg-gray-50 text-gray-500">
                    <tr>
                      <th className="px-2 py-2 text-left font-semibold">Ligne</th>
                      {previewKeys.map((k) => (
                        <th key={k} className="px-2 py-2 text-left font-semibold whitespace-nowrap">
                          {fieldList.find((f) => f.key === k)?.label || k}
                        </th>
                      ))}
                      <th className="px-2 py-2 text-left font-semibold">Remarque</th>
                    </tr>
                  </thead>
                  <tbody>
                    {prepared.slice(0, 15).map((p) => {
                      const bad = p.problems.some(isBlocking)
                      return (
                        <tr key={p.line} className={`border-t border-gray-100 ${bad ? 'bg-red-50/60' : ''}`}>
                          <td className="px-2 py-1.5 text-gray-400">{p.line}</td>
                          {previewKeys.map((k) => (
                            <td key={k} className="px-2 py-1.5 text-gray-800 whitespace-nowrap max-w-[220px] truncate">
                              {p.data[k] === null || p.data[k] === undefined ? <span className="text-gray-300">—</span> : String(p.data[k])}
                            </td>
                          ))}
                          <td className={`px-2 py-1.5 whitespace-nowrap ${bad ? 'text-red-700' : 'text-amber-700'}`}>{p.problems.join(' · ')}</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
              {prepared.length > 15 && <p className="mt-2 text-xs text-gray-500">… et {prepared.length - 15} autre(s) ligne(s).</p>}
            </section>

            {/* 6. Import */}
            <section className="bg-white rounded-2xl border border-gray-200 p-5">
              <h2 className="font-bold text-gray-900">6. Importer</h2>
              {!selectedSalon ? (
                <p className="text-sm text-amber-700 mt-1">Choisissez d&apos;abord le salon (étape 1).</p>
              ) : confirming ? (
                <div className="mt-2 rounded-xl border border-amber-200 bg-amber-50 p-4">
                  <p className="text-sm text-amber-900">
                    Ajouter <strong>{ready.length} {KIND_LABELS[kind].label.toLowerCase()}</strong> dans <strong>{selectedSalon.name}</strong> ? Les données
                    s&apos;ajoutent à celles du salon (rien n&apos;est effacé).
                  </p>
                  <div className="mt-3 flex gap-2">
                    <button type="button" onClick={runImport} className="px-4 py-2 rounded-lg bg-nude-700 hover:bg-nude-800 text-white text-sm font-semibold">
                      Oui, importer
                    </button>
                    <button type="button" onClick={() => setConfirming(false)} className="px-4 py-2 rounded-lg border border-gray-300 text-sm font-semibold text-gray-700 bg-white">
                      Annuler
                    </button>
                  </div>
                </div>
              ) : (
                <button
                  type="button"
                  disabled={!ready.length || missingRequired.length > 0 || nameMissing || !!importing}
                  onClick={() => setConfirming(true)}
                  className="mt-2 inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-nude-700 hover:bg-nude-800 text-white text-sm font-semibold disabled:opacity-40"
                >
                  {importing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Upload className="w-4 h-4" />}
                  {importing ? `Import… ${importing.done}/${importing.total}` : `Importer ${ready.length} ligne(s)`}
                </button>
              )}

              {result && (
                <div className="mt-4 rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900 space-y-2">
                  <p className="font-semibold inline-flex items-center gap-1.5">
                    <Check className="w-4 h-4" />
                    {result.created} ajouté(s) · {result.skipped} doublon(s) sauté(s) · {result.errors.length} erreur(s)
                  </p>
                  {result.notes.map((n) => (
                    <p key={n}>{n}</p>
                  ))}
                  {result.errors.length > 0 && (
                    <ul className="text-red-700 text-xs space-y-0.5 max-h-48 overflow-y-auto">
                      {result.errors.slice(0, 100).map((e, i) => (
                        <li key={i}>
                          Ligne {e.line} : {e.error}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              )}
            </section>
          </>
        )}
      </main>
    </div>
  )
}
