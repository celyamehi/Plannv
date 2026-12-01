// Message clair pour la cliente quand une réservation est refusée par la base
export function bookingErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as any).message) : String(err)
  if (msg.includes('KALENDO_BLOCKED')) {
    return msg.split('KALENDO_BLOCKED:')[1]?.trim() || "Ce salon n'accepte pas de réservation en ligne pour ce compte."
  }
  if (msg.includes('KALENDO_CRENEAU')) return msg.split('KALENDO_CRENEAU:')[1]?.trim() || "Ce créneau n'est plus disponible."
  if (msg.includes('KALENDO_INTERDIT')) return "Cette réservation n'est pas possible. Rechargez la page et réessayez."
  return 'Erreur lors de la réservation : ' + msg
}
