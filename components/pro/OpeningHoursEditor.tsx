'use client'

// Horaires d'ouverture du salon, jour par jour (semaine algérienne : samedi en premier).
import TimeInput from './TimeInput'
import BulkHoursPanel from './BulkHoursPanel'

// Format enregistré : { samedi: { open: '09:00', close: '18:00', closed: false }, ... }

export type DayKey = 'samedi' | 'dimanche' | 'lundi' | 'mardi' | 'mercredi' | 'jeudi' | 'vendredi'
export type OpeningHours = Record<DayKey, { open: string; close: string; closed: boolean }>

export const WEEK_DZ: { key: DayKey; label: string }[] = [
  { key: 'samedi', label: 'Samedi' },
  { key: 'dimanche', label: 'Dimanche' },
  { key: 'lundi', label: 'Lundi' },
  { key: 'mardi', label: 'Mardi' },
  { key: 'mercredi', label: 'Mercredi' },
  { key: 'jeudi', label: 'Jeudi' },
  { key: 'vendredi', label: 'Vendredi' },
]

export const DEFAULT_HOURS: OpeningHours = WEEK_DZ.reduce((acc, d) => {
  acc[d.key] = { open: '09:00', close: '18:00', closed: d.key === 'vendredi' }
  return acc
}, {} as OpeningHours)

/** Lit la valeur stockée (objet, texte JSON ou ancien texte libre) */
export function parseOpeningHours(value: unknown): OpeningHours {
  let v: any = value
  if (typeof v === 'string') {
    try {
      v = JSON.parse(v)
    } catch {
      return { ...DEFAULT_HOURS }
    }
  }
  if (!v || typeof v !== 'object') return { ...DEFAULT_HOURS }
  const out = { ...DEFAULT_HOURS }
  for (const d of WEEK_DZ) {
    const s = v[d.key]
    if (s && typeof s === 'object') {
      out[d.key] = { open: s.open || '09:00', close: s.close || '18:00', closed: !!s.closed }
    }
  }
  return out
}

export function openingHoursError(h: OpeningHours): string | null {
  for (const d of WEEK_DZ) {
    const s = h[d.key]
    if (!s.closed && s.open >= s.close) return `${d.label} : l'heure de fermeture doit être après l'ouverture.`
  }
  if (WEEK_DZ.every((d) => h[d.key].closed)) return 'Le salon doit être ouvert au moins un jour.'
  return null
}

export default function OpeningHoursEditor({ value, onChange }: { value: OpeningHours; onChange: (v: OpeningHours) => void }) {
  const set = (key: DayKey, patch: Partial<OpeningHours[DayKey]>) => onChange({ ...value, [key]: { ...value[key], ...patch } })

  const applyToDays = (keys: string[], open: string, close: string) => {
    const next = { ...value }
    for (const k of keys as DayKey[]) next[k] = { open, close, closed: false }
    onChange(next)
  }
  const firstOpen = WEEK_DZ.find((d) => !value[d.key].closed)

  return (
    <div className="space-y-2">
      <BulkHoursPanel
        days={WEEK_DZ}
        initialSelected={WEEK_DZ.filter((d) => !value[d.key].closed).map((d) => d.key)}
        initialOpen={firstOpen ? value[firstOpen.key].open : '09:00'}
        initialClose={firstOpen ? value[firstOpen.key].close : '18:00'}
        onApply={applyToDays}
      />
      {WEEK_DZ.map((d) => {
        const s = value[d.key]
        return (
          <div key={d.key} className="flex flex-wrap items-center gap-3 py-1.5">
            <label className="w-28 flex items-center gap-2 text-sm font-medium text-gray-800">
              <input
                type="checkbox"
                checked={!s.closed}
                onChange={(e) => set(d.key, { closed: !e.target.checked })}
                className="h-4 w-4 rounded border-gray-300 text-nude-700"
              />
              {d.label}
            </label>
            {s.closed ? (
              <span className="text-sm text-gray-400">Fermé</span>
            ) : (
              <div className="flex items-center gap-2">
                <TimeInput value={s.open} onChange={(v) => set(d.key, { open: v })} ariaLabel={`${d.label} ouverture`} />
                <span className="text-gray-400 text-sm">à</span>
                <TimeInput value={s.close} onChange={(v) => set(d.key, { close: v })} ariaLabel={`${d.label} fermeture`} />
              </div>
            )}
          </div>
        )
      })}
    </div>
  )
}
