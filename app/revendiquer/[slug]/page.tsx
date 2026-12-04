import type { Metadata } from 'next'
import Link from 'next/link'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import MainHeader from '@/components/layout/MainHeader'
import SiteFooter from '@/components/layout/SiteFooter'
import ClaimRequestForm from '@/components/claims/ClaimRequestForm'

export const metadata: Metadata = {
  title: "Continuer l'inscription | Kalendo",
  robots: { index: false },
}

export default async function ClaimPage({ params }: { params: { slug: string } }) {
  const supabase = createServerSupabaseClient()
  const { data: salon } = await supabase
    .from('establishments')
    .select('id, name, city, address, is_claimed, slug')
    .eq('slug', params.slug)
    .maybeSingle()

  return (
    <div className="min-h-screen bg-gray-50">
      <MainHeader />
      <main className="pt-28 pb-16 px-4">
        <div className="max-w-lg mx-auto">
          {!salon ? (
            <Message title="Salon introuvable" text="Ce lien ne correspond à aucun salon." />
          ) : salon.is_claimed !== false ? (
            <Message
              title="Ce salon a déjà une gérante"
              text="Cette fiche est déjà gérée sur Kalendo. Si vous pensez qu'il y a une erreur, écrivez-nous à kalendodz@gmail.com."
              slug={salon.slug}
            />
          ) : (
            <ClaimRequestForm salon={{ id: salon.id, slug: salon.slug, name: salon.name, city: salon.city, address: salon.address }} />
          )}
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}

function Message({ title, text, slug }: { title: string; text: string; slug?: string }) {
  return (
    <div className="bg-white rounded-2xl border border-gray-200 p-6 text-center">
      <h1 className="text-xl font-bold text-gray-900 mb-2">{title}</h1>
      <p className="text-sm text-gray-600">{text}</p>
      <Link href={slug ? `/establishments/${slug}` : '/'} className="mt-4 inline-block text-sm text-nude-700 underline">
        {slug ? 'Voir la fiche du salon' : "Retour à l'accueil"}
      </Link>
    </div>
  )
}
