import Link from 'next/link'
import { Mail, Instagram } from 'lucide-react'

// Pied de page commun à toutes les pages publiques (accueil, recherche, salon, offres, FAQ, pages légales…)

const SOCIALS = [
  { href: 'https://www.instagram.com/kalendodz/', label: 'Instagram', handle: '@kalendodz' },
  { href: 'https://www.tiktok.com/@kalendo_dz', label: 'TikTok', handle: '@kalendo_dz' },
]

function TikTokIcon({ className = '' }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden="true" className={className}>
      <path d="M16.6 5.82A4.28 4.28 0 0 1 15.54 3h-3.09v12.4a2.59 2.59 0 0 1-2.59 2.5 2.6 2.6 0 0 1-2.59-2.6 2.6 2.6 0 0 1 3.4-2.47V9.67a5.68 5.68 0 0 0-.81-.06A5.69 5.69 0 0 0 4.17 15.3 5.69 5.69 0 0 0 9.86 21a5.69 5.69 0 0 0 5.69-5.69V9.01a7.33 7.33 0 0 0 4.28 1.37V7.29a4.3 4.3 0 0 1-3.23-1.47Z" />
    </svg>
  )
}

const COLUMNS: { title: string; links: { href: string; label: string }[] }[] = [
  {
    title: 'Pour les clients',
    links: [
      { href: '/search', label: 'Trouver un salon' },
      { href: '/#how-it-works', label: 'Comment ça marche' },
      { href: '/faq', label: 'Questions fréquentes' },
    ],
  },
  {
    title: 'Catégories',
    links: [
      { href: '/search?category=institut', label: 'Institut de beauté' },
      { href: '/search?category=coiffeur', label: 'Coiffeur' },
      { href: '/search?category=manucure', label: 'Manucure et pédicure' },
      { href: '/search?category=spa', label: 'Spa' },
      { href: '/search?category=barbier', label: 'Barbier' },
      { href: '/search?category=medecine_esthetique', label: 'Médecine esthétique' },
    ],
  },
  {
    title: 'Pour les professionnels',
    links: [
      { href: '/professionals/signup', label: 'Ajouter mon salon' },
      { href: '/login?type=professional', label: 'Espace pro' },
      { href: '/nos-offres', label: 'Nos offres et tarifs' },
    ],
  },
  {
    title: 'Légal',
    links: [
      { href: '/mentions-legales', label: 'Mentions légales' },
      { href: '/cgu', label: 'CGU' },
      { href: '/confidentialite', label: 'Politique de confidentialité' },
      { href: '/cookies', label: 'Cookies' },
      { href: '/contact', label: 'Contact' },
    ],
  },
]

export default function SiteFooter() {
  return (
    <footer className="border-t border-nude-100 bg-nude-50/30">
      <div className="container mx-auto px-4 py-14">
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-8">
          {/* Marque */}
          <div className="col-span-2 md:col-span-3 lg:col-span-2">
            <div className="flex items-center space-x-2 mb-4">
              <div className="w-10 h-10 bg-gradient-to-br from-nude-600 to-nude-500 rounded-xl flex items-center justify-center">
                <span className="text-white font-bold text-lg">K</span>
              </div>
              <span className="text-xl font-bold text-gray-900">Kalendo</span>
            </div>
            <p className="text-gray-600 text-sm leading-relaxed mb-4 max-w-sm">
              Réservation de rendez-vous beauté en ligne en Algérie : salons, instituts, spas et cabinets de médecine esthétique.
            </p>
            <div className="flex items-center gap-2 text-sm text-gray-500">
              <Mail className="w-4 h-4" />
              <a href="mailto:kalendodz@gmail.com" className="hover:text-nude-600 transition-colors">
                kalendodz@gmail.com
              </a>
            </div>
            <div className="flex items-center gap-2 mt-4">
              {SOCIALS.map((s) => (
                <a
                  key={s.label}
                  href={s.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`Kalendo sur ${s.label} (${s.handle})`}
                  title={`${s.label} ${s.handle}`}
                  className="w-10 h-10 rounded-full border border-nude-200 bg-white text-nude-700 hover:bg-nude-700 hover:text-white hover:border-nude-700 flex items-center justify-center transition-colors"
                >
                  {s.label === 'Instagram' ? <Instagram className="w-5 h-5" /> : <TikTokIcon className="w-[18px] h-[18px]" />}
                </a>
              ))}
            </div>
          </div>

          {COLUMNS.map((col) => (
            <nav key={col.title} aria-label={col.title}>
              <h4 className="font-bold mb-4 text-gray-900">{col.title}</h4>
              <ul className="space-y-3 text-sm text-gray-600">
                {col.links.map((l) => (
                  <li key={l.href}>
                    <Link href={l.href} className="hover:text-nude-600 transition-colors">
                      {l.label}
                    </Link>
                  </li>
                ))}
              </ul>
            </nav>
          ))}
        </div>

        {/* Ligne du bas */}
        <div className="border-t border-nude-100 mt-12 pt-8 flex flex-col md:flex-row items-center justify-between gap-4">
          <p className="text-sm text-gray-500">
            © {new Date().getFullYear()} <Link href="/admin/login" className="hover:text-nude-600 transition-colors">Kalendo</Link>. Tous droits réservés. 🇩🇿
          </p>
          <div className="flex items-center gap-6 text-sm text-gray-500">
            <span>Fait en Algérie</span>
          </div>
        </div>
      </div>
    </footer>
  )
}
