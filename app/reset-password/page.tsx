'use client'

import { useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Eye, EyeOff, Loader2 } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import { homePath } from '@/lib/home-path'
import AuthTopBar from '@/components/auth/AuthTopBar'

export default function ResetPasswordPage() {
  const router = useRouter()
  const [token, setToken] = useState<string | null | undefined>(undefined) // undefined = lecture en cours
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [show, setShow] = useState(false)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [expired, setExpired] = useState(false)
  const [done, setDone] = useState<string | null>(null)
  const verifiedUser = useRef<string | null>(null) // le jeton ne sert qu'une fois

  useEffect(() => {
    const value = new URLSearchParams(window.location.hash.slice(1)).get('jeton')
    setToken(value)
    // Retirer le jeton de l'adresse et de l'historique
    if (value) window.history.replaceState(null, '', window.location.pathname)
  }, [])

  const submit = async (e: React.FormEvent) => {
    e.preventDefault()
    if (saving || !token) return
    setError(null)
    if (password.length < 8) return setError('Le mot de passe doit contenir au moins 8 caractères.')
    if (password !== confirmation) return setError('Les deux mots de passe sont différents.')

    setSaving(true)
    try {
      // Vérifié à l'envoi seulement : un lecteur d'emails qui ouvre le lien ne le consomme pas
      if (!verifiedUser.current) {
        const { data, error: verifyError } = await supabase.auth.verifyOtp({ type: 'recovery', token_hash: token })
        if (verifyError || !data.user) {
          setExpired(true)
          return
        }
        verifiedUser.current = data.user.id
      }
      const { error: updateError } = await supabase.auth.updateUser({ password })
      if (updateError) {
        setError(
          updateError.code === 'same_password'
            ? "Choisissez un mot de passe différent de l'ancien."
            : updateError.code === 'weak_password'
            ? 'Ce mot de passe est trop simple. Choisissez-en un plus long.'
            : 'Le mot de passe n\'a pas été enregistré. Réessayez.'
        )
        return
      }
      // Fermer les sessions ouvertes sur d'autres appareils
      await supabase.auth.signOut({ scope: 'others' }).catch(() => {})
      setDone((await homePath(supabase, verifiedUser.current)) || '/')
    } catch {
      setError('Connexion interrompue. Réessayez.')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="min-h-screen bg-gray-50">
      <AuthTopBar onNavigate={(href) => router.push(href)} />
      <main className="max-w-md mx-auto px-4 py-12">
        <div className="bg-white rounded-2xl border border-gray-200 p-6 sm:p-8">
          <h1 className="text-2xl font-bold text-gray-900 mb-2">Nouveau mot de passe</h1>
          {done ? (
            <div role="status" className="space-y-5 text-gray-700">
              <p>Votre mot de passe est changé. Vous êtes maintenant connecté(e).</p>
              <a href={done} className="block text-center w-full py-3.5 text-white font-medium rounded-xl bg-nude-700 hover:bg-nude-800">
                Aller à mon espace
              </a>
            </div>
          ) : expired || token === null ? (
            <div role="alert" className="space-y-5 text-gray-700">
              <p>Ce lien n&apos;est plus valable : il a expiré ou a déjà servi.</p>
              <Link href="/forgot-password" className="block text-center w-full py-3.5 text-white font-medium rounded-xl bg-nude-700 hover:bg-nude-800">
                Recevoir un nouveau lien
              </Link>
            </div>
          ) : (
            <form onSubmit={submit} className="space-y-5">
              {error && (
                <p role="alert" className="p-3 bg-red-50 border border-red-200 rounded-lg text-red-700 text-sm">{error}</p>
              )}
              <div>
                <label htmlFor="new-password" className="block text-sm font-medium text-gray-700 mb-2">Nouveau mot de passe</label>
                <div className="relative">
                  <input
                    id="new-password"
                    type={show ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className="w-full px-4 py-3 pr-12 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-nude-400"
                  />
                  <button
                    type="button"
                    onClick={() => setShow(!show)}
                    aria-label={show ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                    className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600"
                  >
                    {show ? <EyeOff className="w-5 h-5" /> : <Eye className="w-5 h-5" />}
                  </button>
                </div>
                <p className="text-xs text-gray-500 mt-1">Au moins 8 caractères.</p>
              </div>
              <div>
                <label htmlFor="confirm-password" className="block text-sm font-medium text-gray-700 mb-2">Confirmer le mot de passe</label>
                <input
                  id="confirm-password"
                  type={show ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                  required
                  className="w-full px-4 py-3 bg-gray-50 border border-gray-200 rounded-xl focus:outline-none focus:ring-2 focus:ring-nude-400"
                />
              </div>
              <button
                type="submit"
                disabled={saving || !token}
                className="w-full py-3.5 text-white font-medium rounded-xl bg-nude-700 hover:bg-nude-800 disabled:opacity-50 flex items-center justify-center gap-2"
              >
                {saving && <Loader2 className="w-5 h-5 animate-spin" />}
                {saving ? 'Enregistrement...' : 'Enregistrer mon mot de passe'}
              </button>
            </form>
          )}
        </div>
      </main>
    </div>
  )
}
