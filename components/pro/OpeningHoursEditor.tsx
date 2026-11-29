'use client'

// Horaires d'ouverture du salon, jour par jour (semaine algérienne : samedi en premier).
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

  const copySaturdayToAll = () => {
    const ref = value.samedi
    const next = { ...value }
    for (const d of WEEK_DZ) if (!next[d.key].closed) next[d.key] = { ...next[d.key], open: ref.open, close: ref.close }
    onChange(next)
  }

  return (
    <div className="space-y-2">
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
                <input
                  type="time"
                  value={s.open}
                  onChange={(e) => set(d.key, { open: e.target.value })}
                  className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
                  aria-label={`${d.label} ouverture`}
                />
                <span className="text-gray-400 text-sm">à</span>
                <input
                  type="time"
                  value={s.close}
                  onChange={(e) => set(d.key, { close: e.target.value })}
                  className="px-2 py-1.5 border border-gray-200 rounded-lg text-sm"
                  aria-label={`${d.label} fermeture`}
                />
              </div>
            )}
          </div>
        )
      })}
      <button type="button" onClick={copySaturdayToAll} className="text-xs text-nude-700 underline">
        Appliquer les horaires du samedi à tous les jours ouverts
      </button>
    </div>
  )
}
