import type { Metadata } from 'next'
import Link from 'next/link'
import LegalLayout, { LegalSection } from '@/components/legal/LegalLayout'

export const metadata: Metadata = {
  title: 'Politique de confidentialité | Kalendo',
  description: 'Quelles données Kalendo collecte, pourquoi, combien de temps et quels sont vos droits.',
}

export default function ConfidentialitePage() {
  return (
    <LegalLayout
      title="Politique de confidentialité"
      updatedAt="1er décembre 2026"
      current="/confidentialite"
      intro={
        <p>
          Cette politique explique quelles données personnelles Kalendo traite, pourquoi, combien de temps et comment
          exercer vos droits, conformément à la loi algérienne n° 18-07 du 10 juin 2018 relative à la protection des
          personnes physiques dans le traitement des données à caractère personnel.
        </p>
      }
    >
      <LegalSection title="1. Responsable du traitement">
        <p>
          Le responsable du traitement est l&apos;éditeur de Kalendo (coordonnées dans les{' '}
          <Link href="/mentions-legales">mentions légales</Link>). Contact pour toute question sur vos données :{' '}
          <a href="mailto:kalendodz@gmail.com">kalendodz@gmail.com</a>.
        </p>
        <p>
          Pour les rendez-vous, chaque établissement est lui aussi responsable de l&apos;usage qu&apos;il fait des données
          de ses clientes (appel, message WhatsApp, fichier clientes).
        </p>
      </LegalSection>

      <LegalSection title="2. Données collectées">
        <ul>
          <li><strong>Compte</strong> : nom, email, téléphone, mot de passe (chiffré, jamais lisible par nous), type de compte.</li>
          <li><strong>Réservation sans compte</strong> : votre nom et votre téléphone, transmis au salon choisi.</li>
          <li><strong>Fréquentation</strong> : pages publiques vues, site d&apos;origine, pays, type d&apos;appareil et navigateur, sans cookie.</li>
          <li><strong>Rendez-vous</strong> : salon, prestation, date, heure, prix, statut, notes que vous ajoutez.</li>
          <li><strong>Avis et favoris</strong> : notes, commentaires, salons enregistrés.</li>
          <li><strong>Établissements</strong> : informations du salon, adresse et position sur la carte, photos, équipe, horaires, prestations, encaissements saisis dans la caisse.</li>
          <li><strong>Données techniques</strong> : journaux de connexion et d&apos;activité (journal d&apos;audit) pour la sécurité du service.</li>
          <li><strong>Position</strong> : uniquement si vous cliquez sur « ma position » ; elle sert à la recherche et n&apos;est pas conservée.</li>
        </ul>
        <p>Nous ne collectons pas de données de santé. Pour la médecine esthétique, ne saisissez pas d&apos;informations médicales dans les notes de réservation : échangez-les directement avec le praticien.</p>
      </LegalSection>

      <LegalSection title="3. Pourquoi nous les utilisons">
        <ul>
          <li>Créer et gérer votre compte, sur la base de votre acceptation des conditions d&apos;utilisation.</li>
          <li>Prendre, confirmer, rappeler et gérer vos rendez-vous avec l&apos;établissement choisi.</li>
          <li>Afficher les salons, leurs prestations, leurs avis et leur position sur la carte.</li>
          <li>Sécuriser le service : prévention des abus, journal d&apos;audit, résolution d&apos;incidents.</li>
          <li>Vous envoyer des emails liés au service (bienvenue, compte). Pas de publicité sans votre accord.</li>
        </ul>
        <p>Nous ne vendons pas vos données et ne faisons pas de publicité ciblée.</p>
      </LegalSection>

      <LegalSection title="4. Qui y a accès">
        <ul>
          <li><strong>L&apos;établissement</strong> où vous réservez : votre nom, téléphone, la prestation et vos notes.</li>
          <li>
            <strong>Nos prestataires techniques</strong>, uniquement pour faire fonctionner le service : Supabase (base de
            données, comptes, photos), Vercel (hébergement du site et mesure de fréquentation), Resend ou Gmail (emails), Google (si vous choisissez
            « Continuer avec Google »), OpenFreeMap et Photon / OpenStreetMap (affichage de la carte et recherche d&apos;adresse).
          </li>
          <li>Les autorités, uniquement si la loi nous y oblige.</li>
        </ul>
        <p>
          Certains de ces prestataires hébergent les données hors d&apos;Algérie (notamment dans l&apos;Union européenne et
          aux États-Unis). Seules les données nécessaires au service leur sont transmises.
        </p>
      </LegalSection>

      <LegalSection title="5. Durée de conservation">
        <ul>
          <li>Compte : tant qu&apos;il est actif. Quand vous le supprimez, votre profil, vos avis et vos favoris sont effacés immédiatement ; vos anciens rendez-vous sont anonymisés (sans nom ni téléphone) pour l&apos;historique du salon.</li>
          <li>Rendez-vous et encaissements : 3 ans après le rendez-vous, pour l&apos;historique et la comptabilité des établissements.</li>
          <li>Réservations sans compte : pour faire effacer votre nom et votre téléphone, écrivez-nous en indiquant le numéro utilisé.</li>
          <li>Journal d&apos;audit : 12 mois.</li>
        </ul>
      </LegalSection>

      <LegalSection title="6. Sécurité">
        <p>
          Connexion chiffrée (HTTPS), mots de passe chiffrés, accès aux données limité par des règles de sécurité en base
          (chaque salon ne voit que ses propres rendez-vous), journal d&apos;audit des modifications.
        </p>
      </LegalSection>

      <LegalSection title="7. Vos droits">
        <p>Conformément à la loi n° 18-07, vous pouvez :</p>
        <ul>
          <li>accéder à vos données et en obtenir une copie (bouton « Télécharger mes données » dans vos paramètres) ;</li>
          <li>les corriger (paramètres du compte) ;</li>
          <li>vous opposer à un traitement ou demander leur suppression (bouton « Supprimer mon compte ») ;</li>
          <li>retirer votre consentement à tout moment.</li>
        </ul>
        <p>
          Pour toute demande : <a href="mailto:kalendodz@gmail.com">kalendodz@gmail.com</a>. Nous répondons sous 30 jours.
          Vous pouvez aussi saisir l&apos;Autorité nationale de protection des données à caractère personnel (ANPDP).
        </p>
      </LegalSection>

      <LegalSection title="8. Cookies">
        <p>
          Kalendo n&apos;utilise que des cookies et stockages indispensables au fonctionnement (connexion, réservation en
          cours). Aucun cookie publicitaire. La mesure de fréquentation n&apos;utilise pas de cookie. Détails sur la page{' '}
          <Link href="/cookies">cookies</Link>.
        </p>
      </LegalSection>

      <LegalSection title="9. Modifications">
        <p>Nous vous informerons de tout changement important de cette politique. La date de mise à jour figure en haut de la page.</p>
      </LegalSection>
    </LegalLayout>
  )
}
