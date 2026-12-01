// Étapes d'un rendez-vous, telles que le salon les voit :
//   Réservé → En attente (la veille) → Confirmé ou Annulé (appel) → Terminé / Payé
// La base garde status = 'confirmed' tant que le rendez-vous est pris ; l'appel est dans call_status.
export type Step = 'reserved' | 'waiting' | 'confirmed' | 'no_answer' | 'cancelled' | 'completed' | 'paid' | 'partial_paid' | 'no_show'

export interface StepFields {
  status: string
  call_status?: string | null
  appointment_date: string // YYYY-MM-DD
}

export const STEPS: Record<Step, { label: string; badge: string }> = {
  reserved: { label: 'Réservé', badge: 'bg-nude-100 text-nude-800' },
  waiting: { label: 'En attente', badge: 'bg-amber-100 text-amber-800' },
  confirmed: { label: 'Confirmé', badge: 'bg-green-100 text-green-800' },
  no_answer: { label: 'Pas de réponse', badge: 'bg-orange-100 text-orange-800' },
  cancelled: { label: 'Annulé', badge: 'bg-red-100 text-red-800' },
  completed: { label: 'Terminé', badge: 'bg-blue-100 text-blue-800' },
  paid: { label: 'Payé', badge: 'bg-blue-100 text-blue-800' },
  partial_paid: { label: 'Acompte versé', badge: 'bg-blue-100 text-blue-800' },
  no_show: { label: 'Absent', badge: 'bg-gray-100 text-gray-700' },
}

function localDate(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function appointmentStep(a: StepFields, now: Date = new Date()): Step {
  if (a.status === 'cancelled' || a.status === 'call_cancelled') return 'cancelled'
  if (a.status === 'completed' || a.status === 'paid' || a.status === 'partial_paid' || a.status === 'no_show') return a.status
  if (a.call_status === 'confirmed' || a.status === 'call_confirmed') return 'confirmed'
  if (a.call_status === 'no_answer' || a.status === 'call_no_response') return 'no_answer'
  const tomorrow = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1)
  return a.appointment_date <= localDate(tomorrow) ? 'waiting' : 'reserved'
}

/** Côté cliente : l'attente d'appel reste affichée « Réservé » */
export function clientStepLabel(a: StepFields): string {
  const step = appointmentStep(a)
  return step === 'waiting' || step === 'no_answer' ? STEPS.reserved.label : STEPS[step].label
}
