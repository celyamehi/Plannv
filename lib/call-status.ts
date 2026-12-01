// Appel de la veille : distinct de la réservation, qui est confirmée dès qu'elle est prise.
export type CallState = 'waiting' | 'confirmed' | 'no_answer' | 'cancelled'

interface Apt {
  status: string
  call_status?: string | null
}

const CLOSED = ['cancelled', 'call_cancelled', 'no_show', 'completed']

/** Le rendez-vous figure-t-il dans la liste des rappels ? (annulé seulement si c'est suite à l'appel) */
export function isInCallList(a: Apt): boolean {
  return !CLOSED.includes(a.status) || (a.status === 'cancelled' && a.call_status === 'cancelled')
}

export function callState(a: Apt): CallState {
  if (a.status === 'cancelled') return 'cancelled'
  return a.call_status === 'confirmed' || a.call_status === 'no_answer' ? a.call_status : 'waiting'
}

/** Ce qu'il faut enregistrer après l'appel : seule une annulation change le rendez-vous lui-même */
export function callUpdate(result: Exclude<CallState, 'waiting'>, currentStatus: string): { call_status: string; status?: string } {
  if (result === 'cancelled') return { call_status: 'cancelled', status: 'cancelled' }
  // Annulation par erreur corrigée, ou ancien rendez-vous « en attente »
  if (currentStatus === 'cancelled' || (result === 'confirmed' && currentStatus === 'pending')) return { call_status: result, status: 'confirmed' }
  return { call_status: result }
}
