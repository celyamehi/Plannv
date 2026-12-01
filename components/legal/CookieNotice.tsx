'use client'

// Bandeau d'information cookies.
// Kalendo n'utilise que des cookies indispensables : pas de consentement à recueillir,
// seulement une information claire, affichée une fois.
import { useEffect, useState } from 'react'
import Link from 'next/link'

const KEY = 'kalendo-cookie-notice-2'
const TWELVE_MONTHS = 365 * 24 * 60 * 60 * 1000

export default function CookieNotice() {
  const [visible, setVisible] = useState(false)

  useEffect(() => {
    try {
      const seen = Number(localStorage.getItem(KEY) || 0)
      if (!seen || Date.now() - seen > TWELVE_MONTHS) setVisible(true)
    } catch {
      // stockage bloqué (navigation privée) : on n'affiche pas le bandeau à chaque page
    }
  }, [])

  if (!visible) return null

  const close = () => {
    try {
      localStorage.setItem(KEY, String(Date.now()))
    } catch {
      /* rien */
    }
    setVisible(false)
  }

  return (
    <div
      role="region"
      aria-label="Information cookies"
      className="fixed inset-x-3 bottom-20 lg:bottom-4 lg:left-4 lg:right-auto lg:max-w-md z-[60] bg-white border border-gray-200 rounded-2xl shadow-lg p-4"
    >
      <p className="text-sm text-gray-700 leading-relaxed">
        Kalendo utilise seulement des cookies indispensables (connexion, réservation en cours) et une mesure de fréquentation sans cookie. Aucune publicité.{' '}
        <Link href="/cookies" className="text-nude-700 underline">En savoir plus</Link>
      </p>
      <button
        onClick={close}
        className="mt-3 w-full sm:w-auto bg-nude-700 hover:bg-nude-800 text-white text-sm font-semibold px-4 py-2 rounded-lg"
      >
        J&apos;ai compris
      </button>
    </div>
  )
}
