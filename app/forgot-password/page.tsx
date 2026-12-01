'use client'

import { useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import AuthTopBar from '@/components/auth/AuthTopBar'

export default function ForgotPasswordPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [sending, setSending] = useState(false)
  const [sent, setSent] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (sending) return
    setSending(true)
    setError(null)
    try {
      const res = await fetch('/api/password/forgot', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      })
      if (!res.ok) {
        const result = await res.json().catch(() => ({}))
        setError(result.error || 'Envoi impossible pour le moment. Réessayez plus tard.')
        return
      }
      setSent(true)
    } catch {
      setError('Connexion interrompue. Réessayez.')
    } finally {
      setSending(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AuthTopBar onNavigate={(href) => router.push(href)} />
      <main className="max-w-md mx-auto px-4 py-12">
        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Mot de passe oublié</h1>
          {sent ? (
            <div role="status" className="space-y-3 text-gray-700">
              <p>
                Si un compte existe pour <strong className="break-all">{email}</strong>, vous allez recevoir un email avec un lien pour
                choisir un nouveau mot de passe.
              </p>
              <p className="text-sm text-gray-500">Rien reçu après quelques minutes ? Regardez dans les courriers indésirables (spam).</p>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              <p className="text-gray-600">Indiquez votre email : nous vous envoyons un lien pour en choisir un nouveau.</p>
              {error && (
                <p role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</p>
              )}
              <div>
                <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-2">Email</label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  maxLength={254}
                  placeholder="votre@email.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-nude-400"
                />
              </div>
              <button
                type="submit"
                disabled={sending}
                className="w-full py-3.5 text-white font-medium rounded-xl bg-nude-700 hover:bg-nude-800 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {sending && <Loader2 className="w-5 h-5 animate-spin" />}
                {sending ? 'Envoi...' : 'Recevoir le lien'}
              </button>
            </form>
          )}
          <p className="mt-6 text-center text-sm">
            <Link href="/login" className="text-nude-700 font-medium underline underline-offset-2">Retour à la connexion</Link>
          </p>
        </div>
      </main>
    </div>
  )
}
