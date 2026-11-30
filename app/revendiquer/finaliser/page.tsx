'use client'

// Finaliser la revendication d'un salon préinscrit : créer son compte (ou utiliser le compte connecté)
// puis rattacher la fiche. Lien reçu par email ou WhatsApp : /revendiquer/finaliser?token=...
import { Suspense, useEffect, useState } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff, CheckCircle2 } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import MainHeader from '@/components/layout/MainHeader'
import TermsCheckbox from '@/components/legal/TermsCheckbox'
import { normalizePhone } from '@/lib/phone'
import { termsAcceptanceMetadata, TERMS_REQUIRED_MESSAGE } from '@/lib/legal'

type Info =
  | { valid: true; salon: { name: string; slug: string; city: string }; prefill: { firstName?: string; lastName?: string; email?: string; phone?: string } }
  | { valid: false; reason: string }

function FinalizeClaim() {
  const router = useRouter()
  const token = useSearchParams().get('token') || ''
  const [info, setInfo] = useState<Info | null>(null)
  const [sessionEmail, setSessionEmail] = useState<string | null>(null)
  const [accessToken, setAccessToken] = useState<string | null>(null)
  const [form, setForm] = useState({ fullName: '', phone: '', email: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [termsError, setTermsError] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [doneNeedsConfirm, setDoneNeedsConfirm] = useState(false)

  useEffect(() => {
    ;(async () => {
      const res = await fetch(`/api/claims?token=${encodeURIComponent(token)}`)
      const data: Info = await res.json().catch(() => ({ valid: false, reason: 'Lien invalide.' }))
      setInfo(data)
      if (data.valid) {
        const p = data.prefill
        setForm((f) => ({
          ...f,
          fullName: [p.firstName, p.lastName].filter(Boolean).join(' '),
          phone: p.phone || '',
          email: p.email || '',
        }))
      }
      const { data: { session } } = await supabase.auth.getSession()
      if (session) {
        setSessionEmail(session.user.email || null)
        setAccessToken(session.access_token)
      }
    })()
  }, [token])

  const complete = async (payload: Record<string, unknown>, bearer?: string | null) => {
    const res = await fetch('/api/claims/complete', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}) },
      body: JSON.stringify({ token, ...payload }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || 'Impossible de finaliser pour le moment.')
    return body
  }

  // Compte déjà connecté : rattacher directement
  const useCurrentAccount = async () => {
    if (!accepted) {
      setTermsError(true)
      return setError(TERMS_REQUIRED_MESSAGE)
    }
    setBusy(true)
    setError(null)
    try {
      await supabase.auth.updateUser({ data: termsAcceptanceMetadata() })
      await complete({ fullName: form.fullName, phone: form.phone }, accessToken)
      router.push('/professional/pro-dashboard')
    } catch (e: any) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  // Nouveau compte
  const createAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!accepted) {
      setTermsError(true)
      return setError(TERMS_REQUIRED_MESSAGE)
    }
    const phone = normalizePhone(form.phone)
    if (!form.fullName.trim()) return setError('Indiquez votre nom complet.')
    if (!phone) return setError('Numéro de téléphone invalide (ex : 0551 23 45 67).')
    if (form.password.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.')

    setBusy(true)
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: { data: { ...termsAcceptanceMetadata(), full_name: form.fullName.trim(), phone, user_type: 'professional' } },
      })
      if (signUpError) throw new Error(signUpError.message.includes('registered') ? 'Un compte existe déjà avec cet email : connectez-vous, puis rouvrez ce lien.' : signUpError.message)
      if (!data.user) throw new Error('Création du compte impossible.')

      await complete({ userId: data.user.id, fullName: form.fullName.trim(), phone }, data.session?.access_token)

      if (data.session) router.push('/professional/pro-dashboard')
      else setDoneNeedsConfirm(true) // confirmation de l'email demandée par Supabase
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-nude-500'

  if (!info) {
    return <div className="py-20 flex justify-center"><div className="w-10 h-10 border-4 border-nude-600 border-t-transparent rounded-full animate-spin" /></div>
  }
  if (!info.valid) {
    return (
      <Card>
        <h1 className="text-xl font-bold text-gray-900 mb-2">Lien non valable</h1>
        <p className="text-sm text-gray-600">{info.reason}</p>
        <Link href="/" className="mt-4 inline-block text-sm text-nude-700 underline">Retour à l&apos;accueil</Link>
      </Card>
    )
  }
  if (doneNeedsConfirm) {
    return (
      <Card>
        <CheckCircle2 className="w-10 h-10 text-green-600 mx-auto mb-3" />
        <h1 className="text-xl font-bold text-gray-900 mb-2">{info.salon.name} est à vous</h1>
        <p className="text-sm text-gray-600">
          Confirmez votre adresse email avec le lien que vous venez de recevoir, puis connectez-vous pour ajouter vos prestations et votre équipe.
        </p>
        <Link href="/professionals/login" className="mt-4 inline-block bg-gray-900 text-white text-sm font-semibold px-4 py-2.5 rounded-xl">Se connecter</Link>
      </Card>
    )
  }

  return (
    <Card>
      <h1 className="text-xl font-bold text-gray-900">Finalisez l&apos;inscription de {info.salon.name}</h1>
      <p className="text-sm text-gray-500 mt-1 mb-5">
        Votre fiche est déjà en ligne. Créez votre accès pour ajouter vos prestations et recevoir des réservations. 30 jours gratuits, sans engagement.
      </p>

      <div className="mb-4">
        <TermsCheckbox
          checked={accepted}
          onChange={(v) => {
            setAccepted(v)
            if (v) {
              setTermsError(false)
              setError(null)
            }
          }}
          audience="pro"
          error={termsError}
        />
      </div>

      {sessionEmail ? (
        <div className="space-y-3 text-left">
          <p className="text-sm text-gray-700">
            Vous êtes connecté(e) avec <strong>{sessionEmail}</strong>.
          </p>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button onClick={useCurrentAccount} disabled={busy} className="w-full bg-gray-900 hover:bg-black text-white font-semibold text-sm px-4 py-3 rounded-xl disabled:opacity-50">
            {busy ? 'Finalisation…' : 'Récupérer le salon avec ce compte'}
          </button>
          <button
            onClick={async () => {
              await supabase.auth.signOut()
              setSessionEmail(null)
              setAccessToken(null)
            }}
            className="w-full text-sm text-gray-600 underline"
          >
            Utiliser un autre compte
          </button>
        </div>
      ) : (
        <form onSubmit={createAccount} className="space-y-3 text-left">
          <div>
            <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-1">Nom complet</label>
            <input id="fullName" required className={input} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">Téléphone</label>
            <input id="phone" type="tel" required className={input} placeholder="0555 55 55 55" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input id="email" type="email" required className={input} value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">Mot de passe</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                className={input + ' pr-10'}
                placeholder="8 caractères minimum"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button type="button" onClick={() => setShowPassword((v) => !v)} className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400" aria-label={showPassword ? 'Masquer' : 'Afficher'}>
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={busy} className="w-full bg-gray-900 hover:bg-black text-white font-semibold text-sm px-4 py-3 rounded-xl disabled:opacity-50">
            {busy ? 'Création…' : 'Créer mon accès et récupérer le salon'}
          </button>
          <p className="text-xs text-gray-500 text-center">
            Déjà un compte ? <Link href={`/professionals/login?redirectedFrom=${encodeURIComponent(`/revendiquer/finaliser?token=${token}`)}`} className="underline">Connectez-vous</Link>, puis rouvrez ce lien.
          </p>
        </form>
      )}
    </Card>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center">{children}</div>
}

export default function FinalizeClaimPage() {
  return (
    <div className="min-h-screen bg-gray-50">
      <MainHeader />
      <main className="pt-28 pb-16 px-4">
        <div className="max-w-lg mx-auto">
          <Suspense fallback={null}>
            <FinalizeClaim />
          </Suspense>
        </div>
      </main>
    </div>
  )
}
