'use client'

// Champ d'heure qu'on peut taper directement au clavier (au lieu de l'horloge du téléphone).
// Accepte « 9 », « 930 », « 9h30 », « 09:30 », « 18.45 »… et enregistre toujours « HH:MM ».

import { useEffect, useState } from 'react'

export function normalizeTime(raw: string): string | null {
  const s = raw.trim().toLowerCase().replace(/\s+/g, '').replace('h', ':').replace(/[.,]/, ':')
  let h: number
  let m: number
  const withSep = s.match(/^(\d{1,2}):(\d{0,2})$/)
  if (withSep) {
    h = Number(withSep[1])
    m = withSep[2] === '' ? 0 : Number(withSep[2])
  } else if (/^\d{1,4}$/.test(s)) {
    if (s.length <= 2) {
      h = Number(s)
      m = 0
    } else {
      h = Number(s.slice(0, s.length - 2))
      m = Number(s.slice(-2))
    }
  } else {
    return null
  }
  if (h > 23 || m > 59) return null
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`
}

type Props = {
  value: string
  onChange: (v: string) => void
  disabled?: boolean
  ariaLabel?: string
  className?: string
}

export default function TimeInput({ value, onChange, disabled, ariaLabel, className = '' }: Props) {
  const [text, setText] = useState(value)
  const [invalid, setInvalid] = useState(false)

  useEffect(() => {
    setText(value)
    setInvalid(false)
  }, [value])

  const commit = () => {
    const n = normalizeTime(text)
    if (!n) {
      setInvalid(true)
      return
    }
    setInvalid(false)
    setText(n)
    if (n !== value) onChange(n)
  }

  return (
    <input
      type="text"
      inputMode="numeric"
      autoComplete="off"
      maxLength={5}
      placeholder="09:00"
      value={text}
      disabled={disabled}
      aria-label={ariaLabel}
      aria-invalid={invalid}
      title="Tapez l'heure, ex. 9, 930, 9h30 ou 09:30"
      onFocus={(e) => e.target.select()}
      onChange={(e) => {
        const v = e.target.value
        setText(v)
        // heure complète tapée (« 9:30 », « 18h45 ») : on l'enregistre tout de suite
        if (/^\d{1,2}[:h.]\d{2}$/i.test(v.trim())) {
          const n = normalizeTime(v)
          if (n) {
            setInvalid(false)
            onChange(n)
          }
        }
      }}
      onBlur={commit}
      onKeyDown={(e) => {
        if (e.key === 'Enter') {
          e.preventDefault()
          commit()
        }
      }}
      className={`${className.includes('w-') ? '' : 'w-20'} px-2 py-1.5 border rounded-lg text-sm text-center tabular-nums focus:outline-none focus:ring-2 focus:ring-nude-500 disabled:bg-gray-50 disabled:text-gray-400 ${
        invalid ? 'border-red-400 bg-red-50' : 'border-gray-200'
      } ${className}`}
    />
  )
}
