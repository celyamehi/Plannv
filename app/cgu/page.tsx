import type { Metadata } from 'next'
import Link from 'next/link'
import LegalLayout, { LegalSection } from '@/components/legal/LegalLayout'

export const metadata: Metadata = {
  title: "Conditions générales d'utilisation | Kalendo",
  description: "Règles d'utilisation de Kalendo pour les clientes et les établissements.",
}

export default function CGUPage() {
  return (
    <LegalLayout
      title="Conditions générales d'utilisation"
      updatedAt="1er décembre 2026"
      current="/cgu"
      intro={
        <p>
          Ces conditions encadrent l&apos;utilisation de Kalendo, plateforme de réservation en ligne pour les salons de beauté,
          barbiers, spas, instituts et cabinets de médecine esthétique en Algérie. En créant un compte, vous les acceptez,
          ainsi que notre <Link href="/confidentialite" className="text-nude-700 underline">politique de confidentialité</Link>.
        </p>
      }
    >
      <LegalSection title="1. Qui sommes-nous">
        <p>
          Kalendo est un service édité depuis l&apos;Algérie (voir les <Link href="/mentions-legales">mentions légales</Link>).
          Kalendo met en relation des clientes et des établissements ; Kalendo n&apos;est pas l&apos;établissement et ne
          réalise pas les prestations.
        </p>
      </LegalSection>

      <LegalSection title="2. Compte utilisateur">
        <ul>
          <li>Vous devez fournir des informations exactes (nom, téléphone, email). Si vous êtes mineur(e), l&apos;accord d&apos;un parent ou tuteur est nécessaire.</li>
          <li>Le numéro de téléphone est obligatoire : il permet au salon de confirmer votre rendez-vous et de vous envoyer un rappel.</li>
          <li>Vous êtes responsable de la confidentialité de votre mot de passe et des actions faites depuis votre compte.</li>
          <li>Vous pouvez supprimer votre compte à tout moment depuis vos paramètres.</li>
        </ul>
      </LegalSection>

      <LegalSection title="3. Réservations (clientes)">
        <ul>
          <li>La réservation est gratuite. Le paiement se fait directement au salon, sur place.</li>
          <li>Une réservation en ligne est enregistrée immédiatement. Le salon peut appeler la veille pour confirmer votre présence. En cas d&apos;empêchement, l&apos;établissement peut l&apos;annuler en prévenant la cliente.</li>
          <li>Les prix et promotions affichés sont fixés par l&apos;établissement, qui reste responsable de leur exactitude.</li>
          <li>Merci d&apos;annuler au moins 24 heures à l&apos;avance. Un établissement peut refuser de futures réservations en cas d&apos;absences répétées sans prévenir.</li>
          <li>Après un rendez-vous, vous pouvez laisser un avis sincère. Les avis injurieux, faux ou sans rapport avec la prestation peuvent être supprimés.</li>
        </ul>
      </LegalSection>

      <LegalSection id="pro" title="4. Conditions pour les établissements">
        <ul>
          <li>L&apos;établissement garantit être autorisé à exercer son activité (registre de commerce, agréments) et, pour la médecine esthétique, que les actes sont réalisés par des professionnels de santé habilités.</li>
          <li>Il s&apos;engage à publier des informations exactes : prestations, prix, horaires, adresse, photos dont il détient les droits.</li>
          <li>Les réservations en ligne sont enregistrées automatiquement : il tient ses horaires à jour et honore les rendez-vous pris.</li>
          <li>Il utilise les données des clientes (nom, téléphone) uniquement pour gérer leurs rendez-vous, et non pour de la prospection sans leur accord.</li>
          <li>
            Abonnement : 30 jours d&apos;essai gratuit, puis abonnement payant selon les tarifs affichés sur la page{' '}
            <Link href="/nos-offres">Nos offres</Link>, sans engagement. Les modalités de paiement et de renouvellement y sont précisées.
            Kalendo ne prend aucune commission sur les prestations.
          </li>
          <li>Kalendo peut suspendre un établissement en cas d&apos;informations trompeuses, de plaintes répétées ou de non-paiement de l&apos;abonnement.</li>
        </ul>
      </LegalSection>

      <LegalSection title="5. Règles de bonne conduite">
        <p>Il est interdit d&apos;utiliser Kalendo pour : publier des contenus illicites ou trompeurs, usurper l&apos;identité d&apos;un tiers, collecter les données d&apos;autres utilisateurs, perturber le fonctionnement du service ou contourner ses protections.</p>
      </LegalSection>

      <LegalSection title="6. Responsabilité">
        <ul>
          <li>Kalendo fournit un outil de réservation. La qualité, la sécurité et le prix des prestations relèvent de la seule responsabilité de l&apos;établissement.</li>
          <li>Kalendo fait le maximum pour que le service soit disponible, sans pouvoir garantir l&apos;absence totale d&apos;interruption ou d&apos;erreur.</li>
        </ul>
      </LegalSection>

      <LegalSection title="7. Propriété intellectuelle">
        <p>La marque, le logo, les textes et le code de Kalendo nous appartiennent. Les établissements restent propriétaires de leurs photos et textes, et autorisent Kalendo à les afficher sur la plateforme le temps de leur inscription.</p>
      </LegalSection>

      <LegalSection title="8. Données personnelles">
        <p>
          Le traitement de vos données est décrit dans notre <Link href="/confidentialite">politique de confidentialité</Link>,
          conformément à la loi n° 18-07 du 10 juin 2018 relative à la protection des personnes physiques dans le traitement
          des données à caractère personnel.
        </p>
      </LegalSection>

      <LegalSection title="9. Modification des conditions">
        <p>Nous pouvons faire évoluer ces conditions. En cas de changement important, vous serez informé(e) et invité(e) à les accepter à nouveau. La version acceptée et sa date sont enregistrées sur votre compte.</p>
      </LegalSection>

      <LegalSection title="10. Droit applicable">
        <p>Ces conditions sont soumises au droit algérien. En cas de litige, une solution amiable sera recherchée en priorité ; à défaut, les juridictions algériennes compétentes seront saisies.</p>
      </LegalSection>
    </LegalLayout>
  )
}
