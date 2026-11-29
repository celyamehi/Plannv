// Lien court d'un salon : kalendo.space/malilou -> /establishments/malilou
import { notFound, redirect } from 'next/navigation'
import { createServerSupabaseClient } from '@/lib/supabase/server'
import { RESERVED_SLUGS } from '@/lib/short-link'

export const dynamic = 'force-dynamic'

export default async function ShortSalonLink({ params }: { params: { slug: string } }) {
  const slug = decodeURIComponent(params.slug).toLowerCase()
  if (RESERVED_SLUGS.has(slug) || !/^[a-z0-9-]+$/.test(slug)) notFound()

  const supabase = createServerSupabaseClient()
  const { data } = await supabase.from('establishments').select('slug').eq('slug', slug).eq('is_active', true).maybeSingle()
  if (!data) notFound()
  redirect(`/establishments/${data.slug}`)
}
