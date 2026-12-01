'use client'

// Mesure d'audience sans cookie (Vercel Web Analytics, à activer dans le tableau de bord Vercel).
// Les espaces privés ne sont pas mesurés et les paramètres d'adresse sont retirés, sauf l'origine (utm_*).
import { Analytics } from '@vercel/analytics/react'

const PRIVATE = /^\/(admin|professional|client|auth|setup-profile|reset-password|nouveau-compte|account-suspended|revendiquer|booking\/confirmation)(\/|$)/

export default function Audience() {
  return (
    <Analytics
      beforeSend={(event) => {
        const url = new URL(event.url)
        if (PRIVATE.test(url.pathname)) return null
        Array.from(url.searchParams.keys()).forEach((k) => {
          if (!k.startsWith('utm_')) url.searchParams.delete(k)
        })
        url.hash = ''
        return { ...event, url: url.toString() }
      }}
    />
  )
}
