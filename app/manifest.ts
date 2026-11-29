import type { MetadataRoute } from 'next'

// Application installable sur téléphone (« Ajouter à l'écran d'accueil »)
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Kalendo – Réservation beauté',
    short_name: 'Kalendo',
    description: 'Réservez vos rendez-vous beauté en Algérie, 24h/24.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#ffffff',
    theme_color: '#7a5640',
    lang: 'fr',
    icons: [
      { src: '/icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      { src: '/icons/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
    shortcuts: [
      { name: 'Trouver un salon', url: '/search' },
      { name: 'Espace pro', url: '/professional/pro-dashboard' },
    ],
  }
}
