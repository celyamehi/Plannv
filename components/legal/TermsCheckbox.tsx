'use client'

import Link from 'next/link'

interface TermsCheckboxProps {
  checked: boolean
  onChange: (checked: boolean) => void
  /** 'pro' ajoute les conditions propres aux établissements */
  audience?: 'client' | 'pro'
  error?: boolean
  id?: string
}

export default function TermsCheckbox({ checked, onChange, audience = 'client', error = false, id = 'accept-terms' }: TermsCheckboxProps) {
  return (
    <div>
      <label htmlFor={id} className="flex items-start gap-2.5 cursor-pointer select-none">
        <input
          id={id}
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          className={`mt-0.5 h-4 w-4 shrink-0 rounded border-gray-300 text-nude-700 focus:ring-nude-500 ${error ? 'ring-2 ring-red-400' : ''}`}
          aria-invalid={error}
          required
        />
        <span className="text-sm text-gray-700 leading-snug">
          J&apos;accepte les{' '}
          <Link href="/cgu" target="_blank" className="text-nude-700 font-medium underline underline-offset-2">
            conditions générales d&apos;utilisation
          </Link>
          {audience === 'pro' && ' (y compris les conditions professionnelles)'} et la{' '}
          <Link href="/confidentialite" target="_blank" className="text-nude-700 font-medium underline underline-offset-2">
            politique de confidentialité
          </Link>{' '}
          de Kalendo.
        </span>
      </label>
      {error && <p className="mt-1 ml-6 text-xs text-red-600">Cochez cette case pour continuer.</p>}
    </div>
  )
}
