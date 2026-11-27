// Outils pour envoyer un rappel WhatsApp via un lien wa.me
// (le pro clique, WhatsApp s'ouvre avec le message pré-rempli, il n'a qu'à envoyer).

/**
 * Convertit un numéro saisi librement en format international sans "+"
 * attendu par wa.me. Par défaut, les numéros locaux sont considérés algériens.
 * Exemples : "0551 23 45 67" -> "213551234567", "+33 6 12 34 56 78" -> "33612345678"
 */
export function toWhatsAppNumber(rawPhone: string | null | undefined, defaultCountryCode = '213'): string | null {
  if (!rawPhone) return null
  let digits = rawPhone.trim().replace(/[^\d+]/g, '')
  if (digits.startsWith('+')) digits = digits.slice(1)
  else if (digits.startsWith('00')) digits = digits.slice(2)
  else if (digits.startsWith('0')) digits = defaultCountryCode + digits.slice(1)
  else if (digits.length <= 9) digits = defaultCountryCode + digits

  digits = digits.replace(/\D/g, '')
  return digits.length >= 10 && digits.length <= 15 ? digits : null
}

interface ReminderInfo {
  clientName?: string | null
  establishmentName?: string | null
  serviceName?: string | null
  appointmentDate: string // YYYY-MM-DD
  startTime: string // HH:MM ou HH:MM:SS
}

export function buildReminderMessage(info: ReminderInfo): string {
  const [y, m, d] = info.appointmentDate.split('-').map(Number)
  const dateLabel = new Date(y, m - 1, d).toLocaleDateString('fr-FR', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
  })
  const time = info.startTime.slice(0, 5)
  const greeting = info.clientName && info.clientName !== 'Client' ? `Bonjour ${info.clientName}` : 'Bonjour'
  const salon = info.establishmentName ? ` chez ${info.establishmentName}` : ''
  const service = info.serviceName ? ` pour ${info.serviceName}` : ''

  return (
    `${greeting} 👋\n` +
    `Petit rappel : vous avez rendez-vous${salon}${service} le ${dateLabel} à ${time}.\n` +
    `Merci de nous prévenir si vous ne pouvez pas venir. À bientôt !`
  )
}

export function buildWhatsAppLink(phone: string | null | undefined, message: string): string | null {
  const number = toWhatsAppNumber(phone)
  if (!number) return null
  return `https://wa.me/${number}?text=${encodeURIComponent(message)}`
}
