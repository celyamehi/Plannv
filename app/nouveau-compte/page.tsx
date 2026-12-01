'use client'

// Connexion Google avec une adresse inconnue : rien n'est gardé sans un choix clair et l'accord aux CGU.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { homePath } from '@/lib/home-path'
import { termsAcceptanceMetadata } from '@/lib/legal'
import AuthTopBar from '@/components/auth/AuthTopBar'
import TermsCheckbox from '@/components/legal/TermsCheckbox'

export default function NewAccountPage() {
  const router = useRouter()
  const [email, setEmail] = useState<string | null>(null)
  const [accepted, setAccepted] = useState(false)
  const [termsError, setTermsError] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    const check = async () => {
      const { data: live } = await supabase.auth.getUser()
      const user = live?.user
      if (!user) return router.replace('/login')
      // Déjà inscrite, ou compte plus ancien : cette page (qui peut effacer le compte) ne la concerne pas
      const age = Date.now() - new Date(user.created_at).getTime()
      if (user.user_metadata?.terms_accepted_at || age > 30 * 60 * 1000) {
        return router.replace((await homePath(supabase, user.id)) || '/')
      }
      setEmail(user.email || '')
    }
    check()
  }, [router])

  const create = async () => {
    if (busy) return
    if (!accepted) return setTermsError(true)
    setBusy(true)
    setError(null)
    const { data, error: termsFailed } = await supabase.auth.updateUser({ data: termsAcceptanceMetadata() })
    if (termsFailed || !data.user) {
      setBusy(false)
      return setError('Votre compte n\'a pas été créé. Réessayez.')
    }
    // La base recopie l'acceptation sur le profil à cette mise à jour
    await supabase.from('profiles').update({ updated_at: new Date().toISOString() }).eq('id', data.user.id)
    router.replace('/client/dashboard')
  }

  // Autre adresse : effacer le compte que Google vient de créer
  const leave = async () => {
    if (busy) return
    setBusy(true)
    setError(null)
    const { data: { session } } = await supabase.auth.getSession()
    const res = session
      ? await fetch('/api/account/delete', { method: 'POST', headers: { Authorization: `Bearer ${session.access_token}` } }).catch(() => null)
      : null
    if (session && !res?.ok) {
      setBusy(false)
      return setError('Ce compte n\'a pas pu être effacé. Réessayez.')
    }
    await supabase.auth.signOut({ scope: 'local' })
    window.location.href = '/login'
  }

  if (email === null) {
    return (
      <div className="min-h-screen flex items-center justify-center">
        <Loader2 className="w-8 h-8 animate-spin text-nude-600" />
      </div>
    )
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AuthTopBar onNavigate={(href) => router.push(href)} />
      <main className="max-w-md mx-auto px-4 py-12">
        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8 space-y-5">
          <h1 className="text-2xl font-bold text-gray-900">Aucun compte avec cette adresse</h1>
          <p className="text-gray-700">
            <strong className="break-all">{email}</strong> n&apos;a pas encore de compte Kalendo. Vous pouvez en créer un, ou revenir avec
            une autre adresse.
          </p>
          {error && <p role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</p>}

          <TermsCheckbox id="terms-new" checked={accepted} onChange={(v) => { setAccepted(v); setTermsError(false) }} error={termsError} />

          <button
            type="button"
            onClick={create}
            disabled={busy}
            className="w-full py-3.5 text-white font-medium rounded-xl bg-nude-700 hover:bg-nude-800 disabled:opacity-50"
          >
            Créer mon compte client
          </button>
          <button
            type="button"
            onClick={() => router.push('/professionals/signup')}
            disabled={busy}
            className="w-full py-3.5 font-medium rounded-xl border border-gray-200 text-gray-800 hover:bg-gray-50 disabled:opacity-50"
          >
            J&apos;ai un salon, je l&apos;inscris
          </button>
          <button
            type="button"
            onClick={leave}
            disabled={busy}
            className="w-full py-2 text-sm text-nude-700 underline underline-offset-2 disabled:opacity-50"
          >
            Utiliser une autre adresse
          </button>
        </div>
      </main>
    </div>
  )
}
