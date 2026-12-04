'use client'

// Gérante d'un salon préinscrit : compte créé, salon en cours de vérification par Kalendo.
import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import Link from 'next/link'
import { Clock, XCircle } from 'lucide-react'
import { supabase } from '@/lib/supabase/client'
import MainHeader from '@/components/layout/MainHeader'

type Claim = { status: 'pending' | 'rejected' | 'completed'; phone?: string; salon?: { name: string; slug: string; city?: string } }

export default function PendingClaimPage() {
  const router = useRouter()
  const [claim, setClaim] = useState<Claim | null | undefined>(undefined)

  useEffect(() => {
    ;(async () => {
      const { data: { session } } = await supabase.auth.getSession()
      if (!session) return router.replace('/login?type=professional&redirectedFrom=/revendiquer/en-attente')
      const res = await fetch('/api/claims/mine', { headers: { Authorization: `Bearer ${session.access_token}` } })
      const body = await res.json().catch(() => ({}))
      if (body.claim?.status === 'completed') return router.replace('/professional/pro-dashboard')
      setClaim(body.claim || null)
    })()
  }, [router])

  return (
    <div className="min-h-screen bg-gray-50">
      <MainHeader />
      <main className="pt-28 pb-16 px-4">
        <div className="max-w-lg mx-auto bg-white rounded-2xl border border-gray-200 p-6 text-center">
          {claim === undefined ? (
            <div className="py-10 flex justify-center">
              <div className="w-10 h-10 border-4 border-nude-600 border-t-transparent rounded-full animate-spin" />
            </div>
          ) : claim?.status === 'pending' ? (
            <>
              <Clock className="w-10 h-10 text-nude-600 mx-auto mb-3" />
              <h1 className="text-xl font-bold text-gray-900 mb-2">Votre salon est en cours de vérification</h1>
              <p className="text-sm text-gray-600">
                Votre compte est créé. Nous vous appelons {claim.phone ? <>au <strong>{claim.phone}</strong> </> : ''}pour vérifier que vous gérez bien{' '}
                <strong>{claim.salon?.name}</strong>. Dès que c&apos;est fait, votre salon est activé : vous recevez un email, et vos 30 jours d&apos;essai gratuit
                commencent.
              </p>
              <p className="text-xs text-gray-500 mt-4">
                Une question ? Écrivez-nous à <span className="select-all">kalendodz@gmail.com</span>
              </p>
            </>
          ) : claim?.status === 'rejected' ? (
            <>
              <XCircle className="w-10 h-10 text-red-500 mx-auto mb-3" />
              <h1 className="text-xl font-bold text-gray-900 mb-2">Demande non validée</h1>
              <p className="text-sm text-gray-600">
                Nous n&apos;avons pas pu confirmer que vous gérez {claim.salon?.name || 'ce salon'}. Si c&apos;est une erreur, écrivez-nous à{' '}
                <span className="select-all">kalendodz@gmail.com</span>. Vous pouvez aussi inscrire votre propre salon.
              </p>
              <Link href="/professionals/signup?nouveau=1" className="mt-4 inline-block bg-gray-900 text-white text-sm font-semibold px-4 py-2.5 rounded-xl">
                Inscrire mon salon
              </Link>
            </>
          ) : (
            <>
              <h1 className="text-xl font-bold text-gray-900 mb-2">Aucune demande en cours</h1>
              <p className="text-sm text-gray-600">Ce compte n&apos;attend la validation d&apos;aucun salon.</p>
              <Link href="/professionals/signup" className="mt-4 inline-block text-sm text-nude-700 underline">Inscrire mon salon</Link>
            </>
          )}
        </div>
      </main>
    </div>
  )
}
