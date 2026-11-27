// Note affichée d'un établissement.
// Sans avis, on n'invente pas de note : on affiche « Nouveau ».

export interface DisplayRating {
  isNew: boolean
  value: number // 0 si nouveau
  label: string // "4.3" ou "Nouveau"
  count: number
}

export function getDisplayRating(
  averageRating: number | string | null | undefined,
  totalReviews: number | string | null | undefined
): DisplayRating {
  const count = Number(totalReviews) || 0
  const value = Number(averageRating) || 0
  if (count <= 0 || value <= 0) {
    return { isNew: true, value: 0, label: 'Nouveau', count: 0 }
  }
  return { isNew: false, value, label: value.toFixed(1), count }
}

/** true si l'étoile n° `index` (1 à 5) doit être pleine */
export function isStarFilled(index: number, value: number): boolean {
  return index <= Math.round(value)
}
