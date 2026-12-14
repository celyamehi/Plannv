'use client'

// Page d'invitation : l'employée se connecte (ou crée son compte) avec l'email invité,
// puis accepte. Sa fiche collaboratrice est alors liée à son compte.
import { useEffect, useState } from 'react'
import Link from 'next/link'
import { useParams, useRouter } from 'next/navigation'
import { supabase } from '@/lib/supabase/client'

export default function InvitationPage() {
  const params = useParams<{ token: string }>()
  const router = useRouter()
  const token = params.token
  const [status, setStatus] = useState<'loading' | 'logged-out' | 'ready' | 'done' | 'error'>('loading')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setStatus(session ? 'ready' : 'logged-out')
    })
  }, [])

  const accept = async () => {
    setBusy(true)
    setMessage('')
    const { data: { session } } = await supabase.auth.getSession()
    const res = await fetch('/api/staff/accept', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${session?.access_token}` },
      body: JSON.stringify({ token }),
    })
    const body = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) {
      setStatus('error')
      setMessage(body.error || 'Acceptation impossible.')
      return
    }
    setStatus('done')
    setTimeout(() => router.push('/professional/appointments'), 1500)
  }

  return (
    <main className="min-h-screen flex items-center justify-center bg-gray-50 px-4">
      <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-sm border border-gray-100 space-y-4">
        <h1 className="text-xl font-bold text-gray-900">Invitation Kalendo</h1>

        {status === 'loading' && <p className="text-sm text-gray-500">Chargement…</p>}

        {status === 'logged-out' && (
          <>
            <p className="text-sm text-gray-600">
              Pour accepter, connectez-vous ou créez votre compte avec <strong>l&apos;adresse email qui a reçu l&apos;invitation</strong>.
            </p>
            <div className="flex gap-2">
              <Link href={`/login?type=professional&redirectedFrom=${encodeURIComponent(`/invitation/${token}`)}`} className="flex-1 text-center rounded-xl bg-nude-700 text-white py-2.5 text-sm font-semibold">Se connecter</Link>
              <Link href={`/signup?redirectedFrom=${encodeURIComponent(`/invitation/${token}`)}`} className="flex-1 text-center rounded-xl border border-gray-200 py-2.5 text-sm font-semibold">Créer mon compte</Link>
            </div>
          </>
        )}

        {status === 'ready' && (
          <>
            <p className="text-sm text-gray-600">Vous êtes connectée. Acceptez l&apos;invitation pour accéder à votre planning, vos rappels et votre caisse.</p>
            <button
              type="button"
              onClick={accept}
              disabled={busy}
              className="w-full rounded-xl bg-nude-700 text-white py-2.5 text-sm font-semibold disabled:opacity-50"
            >
              {busy ? 'Un instant…' : "Accepter l'invitation"}
            </button>
          </>
        )}

        {status === 'done' && <p className="text-sm text-green-700 font-medium">Invitation acceptée. Redirection…</p>}

        {status === 'error' && <p className="text-sm text-red-600">{message}</p>}
      </div>
    </main>
  )
}
