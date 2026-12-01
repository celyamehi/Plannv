// Image affichée quand un lien Kalendo est partagé (WhatsApp, Facebook, Instagram…)
export const DEFAULT_SHARE_IMAGE = { url: '/og.png', width: 1200, height: 630, alt: 'Kalendo, réservation beauté en ligne en Algérie' }

const OPTIMIZABLE_HOSTS = ['iwhxbwikjfyvzuasybvs.supabase.co', 'tnfnsgztpsuhymjxqifp.supabase.co'] // cf. next.config.js

/** Photo du salon, allégée par Next (WhatsApp ignore les images trop lourdes), sinon l'image Kalendo */
export function salonShareImage(salon: { name: string; cover_image_url?: string | null; gallery?: unknown }) {
  const photo = salon.cover_image_url || (Array.isArray(salon.gallery) ? salon.gallery[0] : null)
  if (typeof photo !== 'string') return DEFAULT_SHARE_IMAGE
  try {
    const u = new URL(photo)
    if (u.protocol !== 'https:') return DEFAULT_SHARE_IMAGE
    const url = OPTIMIZABLE_HOSTS.includes(u.hostname) ? `/_next/image?url=${encodeURIComponent(photo)}&w=1200&q=75` : photo
    return { url, alt: salon.name }
  } catch {
    return DEFAULT_SHARE_IMAGE
  }
}
