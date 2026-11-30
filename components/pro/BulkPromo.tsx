'use client'

// Promo groupée : une même réduction (en %) appliquée à plusieurs prestations.
import { useMemo, useState } from 'react'
import { X } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { formatDA, isPromoActive, promoPriceFromPercent } from '@/lib/promo'

export interface BulkPromoService {
  id: string
  name: string
  price: number
  category?: string
  is_active: boolean
  promo_price?: number | null
  promo_ends_at?: string | null
}

const PRESETS = [10, 20, 30, 40, 50]

function todayISO() {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export default function BulkPromo({
  services,
  onDone,
  onClose,
}: {
  services: BulkPromoService[]
  onDone: () => void
  onClose: () => void
}) {
  const [selected, setSelected] = useState<Set<string>>(new Set())
  const [percent, setPercent] = useState('20')
  const [endsAt, setEndsAt] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const groups = useMemo(() => {
    const g: Record<string, BulkPromoService[]> = {}
    services.forEach((s) => (g[s.category || 'Autres'] ||= []).push(s))
    return Object.entries(g)
  }, [services])

  const pct = Number(percent)
  const pctValid = Number.isFinite(pct) && pct >= 1 && pct <= 90
  const chosen = services.filter((s) => selected.has(s.id))
  const chosenWithPromo = chosen.filter((s) => s.promo_price != null)

  const toggle = (ids: string[], on: boolean) => {
    setError(null)
    setSelected((prev) => {
      const next = new Set(prev)
      ids.forEach((id) => (on ? next.add(id) : next.delete(id)))
      return next
    })
  }

  /** Enregistre chaque prestation et dit clairement lesquelles ont échoué */
  const save = async (rows: { service: BulkPromoService; promo_price: number | null; promo_ends_at: string | null }[]) => {
    setBusy(true)
    setError(null)
    const results = await Promise.all(
      rows.map(async (r) => {
        const { data, error: e } = await supabase
          .from('services')
          .update({ promo_price: r.promo_price, promo_ends_at: r.promo_ends_at })
          .eq('id', r.service.id)
          .select('id')
        return !e && data && data.length > 0 ? null : r.service.name
      })
    )
    setBusy(false)
    const failed = results.filter((n): n is string => !!n)
    onDone()
    if (failed.length) setError(`Non enregistré pour : ${failed.join(', ')}. Les autres prestations sont à jour.`)
    else onClose()
  }

  const apply = () => {
    if (chosen.length === 0) return setError('Cochez au moins une prestation.')
    if (!pctValid) return setError('La réduction doit être comprise entre 1 et 90 %.')
    if (endsAt && endsAt < todayISO()) return setError('La date de fin est déjà passée.')
    const rows = chosen.map((s) => ({ service: s, promo_price: promoPriceFromPercent(Number(s.price), pct), promo_ends_at: endsAt || null }))
    const impossible = rows.filter((r) => r.promo_price === null)
    if (impossible.length) return setError(`Réduction impossible (prix trop bas) : ${impossible.map((r) => r.service.name).join(', ')}.`)
    save(rows)
  }

  const removePromos = () => {
    if (!confirm(`Retirer la promo de ${chosenWithPromo.length} prestation(s) ?`)) return
    save(chosenWithPromo.map((s) => ({ service: s, promo_price: null, promo_ends_at: null })))
  }

  return (
    <section className="mb-8 bg-white rounded-2xl border border-gray-200 p-5">
      <div className="flex items-start justify-between gap-3 mb-4">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Promo sur plusieurs prestations</h2>
          <p className="text-sm text-gray-500">La même réduction s&apos;applique à toutes les prestations cochées.</p>
        </div>
        <button onClick={onClose} aria-label="Fermer" className="p-1.5 text-gray-400 hover:text-gray-700 rounded-lg hover:bg-gray-100">
          <X className="w-5 h-5" />
        </button>
      </div>

      <div className="grid sm:grid-cols-2 gap-4 mb-5">
        <div>
          <label htmlFor="bulk-percent" className="block text-sm font-medium mb-2">Réduction (%)</label>
          <div className="flex flex-wrap gap-2">
            {PRESETS.map((p) => (
              <button
                key={p}
                type="button"
                onClick={() => setPercent(String(p))}
                className={`px-3 py-2 rounded-lg text-sm border ${pct === p ? 'bg-nude-700 text-white border-nude-700' : 'border-gray-200 hover:border-nude-300'}`}
              >
                -{p}%
              </button>
            ))}
            <input
              id="bulk-percent"
              type="number"
              min="1"
              max="90"
              value={percent}
              onChange={(e) => setPercent(e.target.value)}
              className="w-20 px-3 py-2 border border-gray-200 rounded-lg text-sm"
            />
          </div>
        </div>
        <div>
          <label htmlFor="bulk-end" className="block text-sm font-medium mb-2">Fin de la promo (optionnel)</label>
          <input
            id="bulk-end"
            type="date"
            min={todayISO()}
            value={endsAt}
            onChange={(e) => setEndsAt(e.target.value)}
            className="w-full px-3 py-2 border border-gray-200 rounded-lg text-sm"
          />
        </div>
      </div>

      <div className="space-y-4 max-h-[420px] overflow-y-auto pr-1">
        {groups.map(([category, list]) => {
          const ids = list.filter((s) => Number(s.price) > 0).map((s) => s.id)
          const all = ids.length > 0 && ids.every((id) => selected.has(id))
          return (
            <div key={category}>
              <label className="flex items-center gap-2 text-sm font-semibold text-nude-700 mb-1.5 cursor-pointer">
                <input type="checkbox" checked={all} disabled={ids.length === 0} onChange={(e) => toggle(ids, e.target.checked)} className="h-4 w-4" />
                {category}
              </label>
              <ul className="divide-y divide-gray-100 border border-gray-100 rounded-xl">
                {list.map((s) => {
                  const price = Number(s.price)
                  const preview = selected.has(s.id) && pctValid ? promoPriceFromPercent(price, pct) : null
                  return (
                    <li key={s.id}>
                      <label className={`flex items-center gap-3 px-3 py-2.5 text-sm ${price > 0 ? 'cursor-pointer hover:bg-gray-50' : 'opacity-50'}`}>
                        <input
                          type="checkbox"
                          checked={selected.has(s.id)}
                          disabled={!(price > 0)}
                          onChange={(e) => toggle([s.id], e.target.checked)}
                          className="h-4 w-4"
                        />
                        <span className="flex-1 min-w-0 truncate">
                          {s.name}
                          {!s.is_active && <span className="ml-2 text-xs text-gray-400">inactive</span>}
                          {isPromoActive(s) && <span className="ml-2 text-xs text-nude-700">déjà en promo à {formatDA(Number(s.promo_price))}</span>}
                        </span>
                        <span className="shrink-0 text-right">
                          {preview !== null ? (
                            <>
                              <span className="line-through text-gray-400 mr-2">{formatDA(price)}</span>
                              <span className="font-bold text-gray-900">{formatDA(preview)}</span>
                            </>
                          ) : (
                            formatDA(price)
                          )}
                        </span>
                      </label>
                    </li>
                  )
                })}
              </ul>
            </div>
          )
        })}
      </div>

      {error && <p className="mt-3 text-sm text-red-600" role="alert">{error}</p>}

      <div className="mt-5 flex flex-col sm:flex-row gap-2 sm:justify-end">
        {chosenWithPromo.length > 0 && (
          <button onClick={removePromos} disabled={busy} className="px-4 py-2.5 rounded-xl text-sm border border-red-200 text-red-600 hover:bg-red-50 disabled:opacity-50">
            Retirer la promo ({chosenWithPromo.length})
          </button>
        )}
        <button onClick={apply} disabled={busy} className="px-4 py-2.5 rounded-xl text-sm font-semibold bg-nude-700 hover:bg-nude-800 text-white disabled:opacity-50">
          {busy ? 'Enregistrement…' : `Appliquer à ${chosen.length} prestation${chosen.length > 1 ? 's' : ''}`}
        </button>
      </div>
    </section>
  )
}
