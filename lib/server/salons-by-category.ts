import { createClient } from '@supabase/supabase-js'
import type { SeoCategory } from '@/lib/seo'
import { slugify, wilayaOf } from '@/lib/seo'
import type { ListingSalon } from '@/components/seo/SalonListingPage'

const URL = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://iwhxbwikjfyvzuasybvs.supabase.co'
const ANON =
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6Iml3aHhid2lramZ5dnp1YXN5YnZzIiwicm9sZSI6ImFub24iLCJpYXQiOjE3ODM1ODcyNjMsImV4cCI6MjA5OTE2MzI2M30.U-CD4u6MGjUDUPcZLAbni5SdWpMd7L8fSKEy0RzOV_c'

/** Client public (lecture seule, sans session) : pages publiques et sitemap */
export function publicClient() {
  return createClient(URL, ANON, { auth: { persistSession: false } })
}

export async function salonsOfCategory(category: SeoCategory): Promise<ListingSalon[]> {
  const { data } = await publicClient()
    .from('establishments')
    .select('*')
    .eq('is_active', true)
    .in('category', category.db as unknown as string[])
    .order('average_rating', { ascending: false })
    .limit(500)
  return (data || []) as ListingSalon[]
}

/** Villes (wilayas) qui ont au moins un salon, avec le nombre de salons */
export function placesWithCounts(salons: ListingSalon[]) {
  const counts = new Map<string, { slug: string; name: string; count: number }>()
  for (const s of salons) {
    const w = s.city ? wilayaOf(s.city) : undefined
    if (!w) continue
    const slug = slugify(w)
    const cur = counts.get(slug) || { slug, name: w, count: 0 }
    cur.count++
    counts.set(slug, cur)
  }
  return Array.from(counts.values()).sort((a, b) => b.count - a.count)
}
