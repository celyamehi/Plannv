// Version des documents légaux acceptés à l'inscription.
// À changer à chaque modification importante des CGU / de la politique de confidentialité.
export const TERMS_VERSION = '2026-12-01'

/** Métadonnées enregistrées sur le compte au moment de l'acceptation */
export function termsAcceptanceMetadata() {
  return { terms_accepted_at: new Date().toISOString(), terms_version: TERMS_VERSION }
}

export const TERMS_REQUIRED_MESSAGE =
  "Merci d'accepter les conditions générales d'utilisation et la politique de confidentialité pour créer votre compte."
