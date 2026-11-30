'use client'

import { useState } from 'react'
import Link from 'next/link'
import { CheckCircle2 } from 'lucide-react'
import { normalizePhone } from '@/lib/phone'

export default function ClaimRequestForm({ salon }: { salon: { id: string; name: string; city?: string; address?: string } }) {
  const [form, setForm] = useState({ lastName: '', firstName: '', email: '', phone: '' })
  const [error, setError] = useState<string | null>(null)
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!normalizePhone(form.phone)) return setError('Numéro de téléphone invalide (ex : 0551 23 45 67).')
    setSending(true)
    try {
      const res = await fetch('/api/claims', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ establishmentId: salon.id, ...form }),
      })
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || "Impossible d'envoyer la demande.")
      setSent(true)
    } catch (err: any) {
      setError(err.message)
    } finally {
      setSending(false)
    }
  }

  if (sent) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center">
        <CheckCircle2 className="w-10 h-10 text-green-600 mx-auto mb-3" />
        <h1 className="text-xl font-bold text-gray-900 mb-2">Demande envoyée</h1>
        <p className="text-sm text-gray-600">
          Nous vous appelons rapidement au {form.phone} pour vérifier que vous gérez bien {salon.name}. Vous recevrez ensuite par email
          un lien pour finaliser votre inscription.
        </p>
        <Link href="/" className="mt-4 inline-block text-sm text-nude-700 underline">Retour à l&apos;accueil</Link>
      </div>
    )
  }

  const input = 'w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-nude-500'
  return (
    <form onSubmit={submit} className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
      <div className="text-center">
        <h1 className="text-xl font-bold text-gray-900">Revendiquer mon salon</h1>
        <p className="text-sm text-gray-500 mt-1">Après vérification, vous recevrez un lien pour finaliser votre inscription.</p>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label htmlFor="lastName" className="block text-sm font-medium text-gray-700 mb-1">Nom du gérant</label>
          <input id="lastName" required className={input} placeholder="Votre nom" value={form.lastName} onChange={(e) => setForm({ ...form, lastName: e.target.value })} />
        </div>
        <div>
          <label htmlFor="firstName" className="block text-sm font-medium text-gray-700 mb-1">Prénom</label>
          <input id="firstName" required className={input} placeholder="Votre prénom" value={form.firstName} onChange={(e) => setForm({ ...form, firstName: e.target.value })} />
        </div>
      </div>
      <div>
        <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
        <input id="email" type="email" required className={input} placeholder="nom@exemple.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
      </div>
      <div>
        <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">Téléphone</label>
        <input id="phone" type="tel" required className={input} placeholder="0555 55 55 55" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
      </div>

      <div className="rounded-xl bg-nude-50 border border-nude-100 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-nude-700">Établissement à revendiquer</p>
        <p className="font-semibold text-gray-900">{salon.name}</p>
        {(salon.address || salon.city) && <p className="text-xs text-gray-500">{[salon.address, salon.city].filter(Boolean).join(', ')}</p>}
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}

      <button type="submit" disabled={sending} className="w-full bg-gray-900 hover:bg-black text-white font-semibold text-sm px-4 py-3 rounded-xl disabled:opacity-50">
        {sending ? 'Envoi…' : 'Envoyer la demande'}
      </button>
      <p className="text-xs text-gray-500 text-center">
        Vos informations servent uniquement à vérifier votre demande. <Link href="/confidentialite" className="underline">Confidentialité</Link>
      </p>
    </form>
  )
}
