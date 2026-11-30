// Message clair pour la cliente quand une réservation est refusée par la base
export function bookingErrorMessage(err: unknown): string {
  const msg = err instanceof Error ? err.message : typeof err === 'object' && err && 'message' in err ? String((err as any).message) : String(err)
  if (msg.includes('KALENDO_BLOCKED')) {
    return msg.split('KALENDO_BLOCKED:')[1]?.trim() || "Ce salon n'accepte pas de réservation en ligne pour ce compte."
  }
  return 'Erreur lors de la réservation : ' + msg
}
