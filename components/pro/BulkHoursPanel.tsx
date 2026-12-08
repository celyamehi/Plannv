'use client'

// « Mêmes horaires pour plusieurs jours » : on tape une fois l'ouverture / la fermeture,
// on coche les jours concernés, et on applique en un clic.

import { useState } from 'react'
import TimeInput from './TimeInput'

type Day = { key: string; label: string }

type Props = {
  days: Day[]
  /** jours cochés au départ (ex. les jours actuellement ouverts) */
  initialSelected: string[]
  initialOpen?: string
  initialClose?: string
  onApply: (keys: string[], open: string, close: string) => void
}

export default function BulkHoursPanel({ days, initialSelected, initialOpen = '09:00', initialClose = '18:00', onApply }: Props) {
  const [selected, setSelected] = useState<Set<string>>(new Set(initialSelected))
  const [open, setOpen] = useState(initialOpen)
  const [close, setClose] = useState(initialClose)
  const [done, setDone] = useState(false)

  const toggle = (key: string) => {
    setDone(false)
    setSelected((prev) => {
      const next = new Set(prev)
      if (next.has(key)) next.delete(key)
      else next.add(key)
      return next
    })
  }

  const error = open >= close ? "L'heure de fermeture doit être après l'ouverture." : null
  const keys = days.map((d) => d.key).filter((k) => selected.has(k))

  return (
    <div className="rounded-xl border border-nude-200 bg-nude-50/60 p-3 space-y-3">
      <p className="text-sm font-semibold text-gray-800">Mêmes horaires pour plusieurs jours</p>
      <div className="flex flex-wrap gap-1.5">
        {days.map((d) => {
          const on = selected.has(d.key)
          return (
            <button
              key={d.key}
              type="button"
              onClick={() => toggle(d.key)}
              aria-pressed={on}
              className={`px-3 py-1.5 rounded-full text-xs font-semibold border transition-colors ${
                on ? 'bg-nude-700 text-white border-nude-700' : 'bg-white text-gray-600 border-gray-200'
              }`}
            >
              {d.label}
            </button>
          )
        })}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <TimeInput value={open} onChange={(v) => { setOpen(v); setDone(false) }} ariaLabel="Ouverture pour les jours cochés" />
        <span className="text-gray-400 text-sm">à</span>
        <TimeInput value={close} onChange={(v) => { setClose(v); setDone(false) }} ariaLabel="Fermeture pour les jours cochés" />
        <button
          type="button"
          disabled={!!error || keys.length === 0}
          onClick={() => {
            onApply(keys, open, close)
            setDone(true)
          }}
          className="px-3 py-1.5 rounded-lg bg-nude-700 text-white text-sm font-semibold disabled:opacity-40"
        >
          Appliquer à {keys.length} jour{keys.length > 1 ? 's' : ''}
        </button>
        {done && <span className="text-xs text-green-700 font-medium">✓ Appliqué</span>}
      </div>
      {error && <p className="text-xs text-red-600">{error}</p>}
    </div>
  )
}
