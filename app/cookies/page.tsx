import type { Metadata } from 'next'
import Link from 'next/link'
import LegalLayout, { LegalSection } from '@/components/legal/LegalLayout'

export const metadata: Metadata = {
  title: 'Cookies | Kalendo',
  description: 'Les cookies et stockages utilisés par Kalendo, et comment les gérer.',
}

const ROWS: { name: string; purpose: string; duration: string; who: string }[] = [
  {
    name: 'sb-…-auth-token',
    purpose: 'Garder votre session ouverte (connexion à votre compte)',
    duration: "Jusqu'à la déconnexion",
    who: 'Kalendo (Supabase)',
  },
  {
    name: 'kalendo_oauth',
    purpose: 'Retrouver votre choix (cliente ou salon) au retour de la connexion Google',
    duration: '10 minutes',
    who: 'Kalendo',
  },
  {
    name: 'pendingBooking (stockage local)',
    purpose: 'Retrouver la réservation en cours si vous devez vous connecter au milieu',
    duration: 'Effacé dès la réservation terminée',
    who: 'Kalendo',
  },
  {
    name: 'kalendo-cookie-notice-2 (stockage local)',
    purpose: "Ne plus afficher le bandeau d'information une fois lu",
    duration: '12 mois',
    who: 'Kalendo',
  },
]

export default function CookiesPage() {
  return (
    <LegalLayout
      title="Cookies"
      updatedAt="1er décembre 2026"
      current="/cookies"
      intro={
        <p>
          Kalendo utilise uniquement les cookies et stockages indispensables au fonctionnement du site. Nous
          n&apos;utilisons <strong>aucun cookie publicitaire</strong> et notre mesure de fréquentation fonctionne <strong>sans cookie</strong>.
        </p>
      }
    >
      <LegalSection title="1. Cookies et stockages utilisés">
        <div className="overflow-x-auto -mx-2">
          <table className="w-full text-sm text-left min-w-[520px]">
            <thead>
              <tr className="border-b border-gray-200 text-gray-500">
                <th className="py-2 px-2 font-medium">Nom</th>
                <th className="py-2 px-2 font-medium">À quoi il sert</th>
                <th className="py-2 px-2 font-medium">Durée</th>
                <th className="py-2 px-2 font-medium">Déposé par</th>
              </tr>
            </thead>
            <tbody>
              {ROWS.map((r) => (
                <tr key={r.name} className="border-b border-gray-100 align-top">
                  <td className="py-2 px-2 font-mono text-xs text-gray-900">{r.name}</td>
                  <td className="py-2 px-2">{r.purpose}</td>
                  <td className="py-2 px-2 whitespace-nowrap">{r.duration}</td>
                  <td className="py-2 px-2">{r.who}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p>Ces éléments sont nécessaires au service : sans eux, vous ne pourriez pas rester connecté(e) ni réserver. Ils ne demandent donc pas de consentement préalable.</p>
      </LegalSection>

      <LegalSection title="2. Services tiers chargés par certaines pages">
        <ul>
          <li><strong>Carte et recherche d&apos;adresse</strong> (OpenFreeMap, Photon / OpenStreetMap) : votre navigateur charge les images de la carte et les suggestions d&apos;adresse depuis leurs serveurs, ce qui leur transmet votre adresse IP. Ils ne déposent pas de cookie de suivi.</li>
          <li><strong>Mesure de fréquentation</strong> (Vercel Web Analytics) : pages publiques vues, site d&apos;origine, pays, type d&apos;appareil et navigateur. Sans cookie, sans nom ni numéro, et pas dans les espaces privés.</li>
          <li><strong>Connexion avec Google</strong> : uniquement si vous choisissez ce bouton ; Google applique alors ses propres règles.</li>
          <li><strong>Liens WhatsApp et Google Maps</strong> : ils ouvrent l&apos;application ou le site concerné uniquement quand vous cliquez.</li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Gérer les cookies">
        <p>
          Vous pouvez supprimer les cookies et le stockage local depuis les réglages de votre navigateur. Vous serez alors
          déconnecté(e) de Kalendo. Si nous ajoutons un jour des cookies non indispensables (statistiques par exemple), nous
          vous demanderons votre accord au préalable.
        </p>
        <p>
          Pour en savoir plus sur vos données : <Link href="/confidentialite">politique de confidentialité</Link>.
        </p>
      </LegalSection>
    </LegalLayout>
  )
}
