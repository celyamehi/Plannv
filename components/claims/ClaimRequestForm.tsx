'use client'

// Salon préinscrit par Kalendo : l'étape 2 (le salon) est déjà faite.
// La gérante fait l'étape 1 (son compte) ; le salon est activé après notre vérification.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Eye, EyeOff, MailCheck } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import TermsCheckbox from '@/components/legal/TermsCheckbox'
import { normalizePhone } from '@/lib/phone'
import { termsAcceptanceMetadata, TERMS_REQUIRED_MESSAGE } from '@/lib/legal'

type Salon = { id: string; slug: string; name: string; city?: string; address?: string }

export default function ClaimRequestForm({ salon }: { salon: Salon }) {
  const router = useRouter()
  const [session, setSession] = useState<{ email: string; token: string; fullName: string; phone: string } | null>(null)
  const [ready, setReady] = useState(false)
  const [form, setForm] = useState({ fullName: '', email: '', phone: '', password: '' })
  const [showPassword, setShowPassword] = useState(false)
  const [accepted, setAccepted] = useState(false)
  const [termsError, setTermsError] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [needsConfirm, setNeedsConfirm] = useState(false)

  useEffect(() => {
    ;(async () => {
      const { data } = await supabase.auth.getSession()
      const s = data.session
      if (s) {
        const { data: profile } = await supabase.from('profiles').select('full_name, phone').eq('id', s.user.id).maybeSingle()
        setSession({
          email: s.user.email || '',
          token: s.access_token,
          fullName: profile?.full_name || s.user.user_metadata?.full_name || '',
          phone: profile?.phone || s.user.user_metadata?.phone || '',
        })
      }
      setReady(true)
    })()
  }, [])

  const sendClaim = async (payload: Record<string, unknown>, accessToken?: string) => {
    const res = await fetch('/api/claims', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...(accessToken ? { Authorization: `Bearer ${accessToken}` } : {}) },
      body: JSON.stringify({ establishmentId: salon.id, ...payload }),
    })
    const body = await res.json().catch(() => ({}))
    if (!res.ok) throw new Error(body.error || "Impossible d'envoyer la demande.")
  }

  const checkTerms = () => {
    if (accepted) return true
    setTermsError(true)
    setError(TERMS_REQUIRED_MESSAGE)
    return false
  }

  // Déjà connectée : on utilise ce compte
  const continueWithSession = async () => {
    if (!session) return
    setError(null)
    if (!checkTerms()) return
    const phone = normalizePhone(form.phone || session.phone)
    const fullName = (form.fullName || session.fullName).trim()
    if (!fullName) return setError('Indiquez votre nom complet.')
    if (!phone) return setError('Numéro de téléphone invalide (ex : 0551 23 45 67).')
    setBusy(true)
    try {
      await sendClaim({ fullName, phone }, session.token)
      router.push('/revendiquer/en-attente')
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  // Nouveau compte : même étape 1 que l'inscription classique
  const createAccount = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)
    if (!checkTerms()) return
    const phone = normalizePhone(form.phone)
    const fullName = form.fullName.trim()
    if (!fullName) return setError('Indiquez votre nom complet.')
    if (!phone) return setError('Numéro de téléphone invalide (ex : 0551 23 45 67).')
    if (form.password.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.')

    setBusy(true)
    try {
      const { data, error: signUpError } = await supabase.auth.signUp({
        email: form.email.trim(),
        password: form.password,
        options: { data: { ...termsAcceptanceMetadata(), full_name: fullName, phone, user_type: 'professional' } },
      })
      if (signUpError) {
        throw new Error(
          signUpError.message.includes('registered')
            ? 'Un compte existe déjà avec cet email : connectez-vous, puis revenez sur cette page.'
            : signUpError.message
        )
      }
      if (!data.user) throw new Error('Création du compte impossible.')
      await sendClaim({ userId: data.user.id, fullName, phone }, data.session?.access_token)
      if (data.session) router.push('/revendiquer/en-attente')
      else setNeedsConfirm(true) // Supabase demande de confirmer l'email
    } catch (err: any) {
      setError(err.message)
    } finally {
      setBusy(false)
    }
  }

  const input = 'w-full px-3 py-2.5 border border-gray-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-nude-500'

  if (needsConfirm) {
    return (
      <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center">
        <MailCheck className="w-10 h-10 text-green-600 mx-auto mb-3" />
        <h1 className="text-xl font-bold text-gray-900 mb-2">Compte créé</h1>
        <p className="text-sm text-gray-600">
          Confirmez votre adresse email avec le lien que nous venons d&apos;envoyer à <strong>{form.email}</strong>. Nous vous appelons ensuite au {form.phone} pour
          vérifier que vous gérez bien {salon.name}, puis votre salon est activé.
        </p>
      </div>
    )
  }

  if (!ready) {
    return (
      <div className="py-20 flex justify-center">
        <div className="w-10 h-10 border-4 border-nude-600 border-t-transparent rounded-full animate-spin" />
      </div>
    )
  }

  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-6 space-y-4">
      <div className="text-center">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-nude-700">Étape 1 sur 2 · Votre compte</p>
        <h1 className="text-xl font-bold text-gray-900 mt-1">Continuer l&apos;inscription</h1>
        <p className="text-sm text-gray-500 mt-1">
          Les informations du salon sont déjà prêtes. Créez votre compte : après une vérification rapide par téléphone, votre salon est activé et vos
          30 jours d&apos;essai gratuit commencent.
        </p>
      </div>

      <div className="rounded-xl bg-nude-50 border border-nude-100 px-4 py-3">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-nude-700">Étape 2 · Votre salon (déjà rempli)</p>
        <p translate="no" className="font-semibold text-gray-900">{salon.name}</p>
        {(salon.address || salon.city) && <p className="text-xs text-gray-500">{[salon.address, salon.city].filter(Boolean).join(', ')}</p>}
      </div>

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

      {session ? (
        <div className="space-y-3">
          <p className="text-sm text-gray-700">
            Vous êtes connecté(e) avec <strong>{session.email}</strong>.
          </p>
          {!session.fullName && (
            <div>
              <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-1">Nom complet</label>
              <input id="fullName" className={input} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
            </div>
          )}
          {!session.phone && (
            <div>
              <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">Téléphone</label>
              <input id="phone" type="tel" className={input} placeholder="0555 55 55 55" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            </div>
          )}
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button onClick={continueWithSession} disabled={busy} className="w-full bg-gray-900 hover:bg-black text-white font-semibold text-sm px-4 py-3 rounded-xl disabled:opacity-50">
            {busy ? 'Envoi…' : 'Continuer avec ce compte'}
          </button>
          <button
            onClick={async () => {
              await supabase.auth.signOut()
              setSession(null)
            }}
            className="w-full text-sm text-gray-600 underline"
          >
            Utiliser un autre compte
          </button>
        </div>
      ) : (
        <form onSubmit={createAccount} className="space-y-3">
          <div>
            <label htmlFor="fullName" className="block text-sm font-medium text-gray-700 mb-1">Nom complet</label>
            <input id="fullName" required autoComplete="name" className={input} value={form.fullName} onChange={(e) => setForm({ ...form, fullName: e.target.value })} />
          </div>
          <div>
            <label htmlFor="email" className="block text-sm font-medium text-gray-700 mb-1">Email</label>
            <input id="email" type="email" required autoComplete="email" className={input} placeholder="nom@exemple.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
          <div>
            <label htmlFor="phone" className="block text-sm font-medium text-gray-700 mb-1">Téléphone</label>
            <input id="phone" type="tel" required autoComplete="tel" className={input} placeholder="0555 55 55 55" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div>
            <label htmlFor="password" className="block text-sm font-medium text-gray-700 mb-1">Mot de passe</label>
            <div className="relative">
              <input
                id="password"
                type={showPassword ? 'text' : 'password'}
                required
                minLength={8}
                autoComplete="new-password"
                className={`${input} pr-10`}
                placeholder="8 caractères minimum"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
              />
              <button
                type="button"
                onClick={() => setShowPassword((v) => !v)}
                className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400"
                aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
              >
                {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
          {error && <p className="text-sm text-red-600">{error}</p>}
          <button type="submit" disabled={busy} className="w-full bg-gray-900 hover:bg-black text-white font-semibold text-sm px-4 py-3 rounded-xl disabled:opacity-50">
            {busy ? 'Création…' : 'Créer mon compte'}
          </button>
          <p className="text-xs text-gray-500 text-center">
            Déjà un compte ?{' '}
            <Link href={`/login?type=professional&redirectedFrom=${encodeURIComponent(`/revendiquer/${salon.slug}`)}`} className="underline">
              Connectez-vous
            </Link>
          </p>
        </form>
      )}
    </div>
  )
}
