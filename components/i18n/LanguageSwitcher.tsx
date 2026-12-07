'use client'

// Sélecteur de langue FR / العربية / EN (traduction automatique Google pour l'arabe et l'anglais)
import { useEffect, useRef, useState } from 'react'
import { Globe, Check } from 'lucide-react'
import { LANGUAGES, readLang, setLang, type Lang } from '@/lib/language'

interface LanguageSwitcherProps {
  /** Ouvre la liste vers le haut (bas de menu latéral) */
  up?: boolean
  className?: string
}

export default function LanguageSwitcher({ up = false, className = '' }: LanguageSwitcherProps) {
  const [lang, setCurrent] = useState<Lang>('fr')
  const [open, setOpen] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  useEffect(() => setCurrent(readLang()), [])

  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) setOpen(false)
    }
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false)
    document.addEventListener('mousedown', close)
    document.addEventListener('keydown', esc)
    return () => {
      document.removeEventListener('mousedown', close)
      document.removeEventListener('keydown', esc)
    }
  }, [open])

  const current = LANGUAGES.find((l) => l.code === lang) || LANGUAGES[0]

  return (
    // translate="no" : Google ne doit pas traduire les noms des langues
    <div ref={ref} className={`relative notranslate ${className}`} translate="no">
      <button
        type="button"
        onClick={() => setOpen(!open)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Langue : ${current.label}`}
        className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-full border border-gray-200 bg-white/80 text-gray-700 hover:border-nude-300 hover:text-nude-700 text-sm font-semibold"
      >
        <Globe className="w-4 h-4" />
        <span>{current.short}</span>
      </button>
      {open && (
        <ul
          role="listbox"
          aria-label="Choisir la langue"
          className={`absolute end-0 z-[70] w-40 rounded-xl border border-gray-100 bg-white shadow-xl py-1 ${up ? 'bottom-full mb-2' : 'top-full mt-2'}`}
        >
          {LANGUAGES.map((l) => (
            <li key={l.code}>
              <button
                type="button"
                role="option"
                aria-selected={l.code === lang}
                onClick={() => {
                  setOpen(false)
                  if (l.code !== lang) setLang(l.code)
                }}
                lang={l.code}
                className="w-full flex items-center justify-between gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-nude-50"
              >
                {l.label}
                {l.code === lang && <Check className="w-4 h-4 text-nude-600" />}
              </button>
            </li>
          ))}
          {lang !== 'fr' && <li className="px-3 pt-1 pb-1.5 text-[11px] text-gray-400 border-t border-gray-100 mt-1">Traduction automatique</li>}
        </ul>
      )}
    </div>
  )
}
