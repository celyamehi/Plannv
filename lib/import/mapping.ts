// Import de données d'un salon : reconnaît les colonnes d'un fichier venant de n'importe quel
// logiciel (noms en français, anglais ou arabe) et convertit les valeurs au format Kalendo.
import type { Cell } from './read-file'

export type ImportKind = 'clients' | 'services' | 'staff' | 'appointments'

export type FieldDef = {
  key: string
  label: string
  required?: boolean
  synonyms: string[]
}

export const KIND_LABELS: Record<ImportKind, { label: string; hint: string }> = {
  clients: { label: 'Clientes', hint: 'Fichier clientes : nom, téléphone, email…' },
  services: { label: 'Prestations', hint: 'Catalogue : nom, prix, durée…' },
  staff: { label: 'Équipe', hint: 'Collaboratrices : nom, téléphone…' },
  appointments: { label: 'Rendez-vous', hint: 'Agenda ou historique : date, heure, cliente, prestation…' },
}

const NAME = ['nom complet', 'nom et prenom', 'nom prenom', 'client', 'cliente', 'full name', 'name', 'nom', 'customer', 'الاسم', 'الاسم الكامل', 'الزبونة', 'الزبون']
const FIRST = ['prenom', 'first name', 'firstname', 'given name', 'الاسم الاول']
const LAST = ['nom de famille', 'last name', 'lastname', 'surname', 'family name', 'اللقب']
const PHONE = ['telephone', 'tel', 'mobile', 'portable', 'gsm', 'phone', 'numero', 'num tel', 'cellulaire', 'whatsapp', 'contact', 'الهاتف', 'رقم الهاتف', 'الجوال']
const EMAIL = ['email', 'e mail', 'mail', 'courriel', 'adresse mail', 'البريد', 'البريد الالكتروني']
const NOTES = ['notes', 'note', 'remarque', 'remarques', 'commentaire', 'commentaires', 'observation', 'observations', 'comment', 'comments', 'ملاحظات']

export const FIELDS: Record<ImportKind, FieldDef[]> = {
  clients: [
    { key: 'full_name', label: 'Nom complet', synonyms: NAME },
    { key: 'first_name', label: 'Prénom', synonyms: FIRST },
    { key: 'last_name', label: 'Nom de famille', synonyms: LAST },
    { key: 'phone', label: 'Téléphone', synonyms: PHONE },
    { key: 'email', label: 'Email', synonyms: EMAIL },
    { key: 'birthday', label: 'Date de naissance', synonyms: ['date de naissance', 'naissance', 'anniversaire', 'birthday', 'birth date', 'date naissance', 'ddn', 'تاريخ الميلاد'] },
    { key: 'last_visit', label: 'Dernière visite', synonyms: ['derniere visite', 'dernier passage', 'dernier rdv', 'last visit', 'derniere venue', 'اخر زيارة'] },
    { key: 'visits_count', label: 'Nombre de visites', synonyms: ['nombre de visites', 'nb visites', 'visites', 'nb passages', 'passages', 'visits', 'عدد الزيارات'] },
    { key: 'notes', label: 'Notes', synonyms: NOTES },
  ],
  services: [
    { key: 'name', label: 'Prestation', required: true, synonyms: ['prestation', 'service', 'nom de la prestation', 'nom du service', 'soin', 'designation', 'libelle', 'intitule', 'article', 'produit', 'nom', 'name', 'الخدمة'] },
    { key: 'price', label: 'Prix (DA)', required: true, synonyms: ['prix', 'tarif', 'prix ttc', 'prix ht', 'montant', 'cout', 'price', 'amount', 'prix da', 'السعر', 'الثمن'] },
    { key: 'duration', label: 'Durée', synonyms: ['duree', 'temps', 'duree min', 'duree minutes', 'minutes', 'min', 'duration', 'time', 'المدة'] },
    { key: 'category', label: 'Catégorie', synonyms: ['categorie', 'famille', 'type', 'rubrique', 'groupe', 'category', 'الفئة'] },
    { key: 'description', label: 'Description', synonyms: ['description', 'details', 'detail', 'الوصف'] },
  ],
  staff: [
    { key: 'full_name', label: 'Nom complet', synonyms: ['employe', 'employee', 'collaboratrice', 'collaborateur', 'coiffeuse', 'coiffeur', 'estheticienne', 'praticienne', 'personnel', 'staff', ...NAME] },
    { key: 'first_name', label: 'Prénom', synonyms: FIRST },
    { key: 'last_name', label: 'Nom de famille', synonyms: LAST },
    { key: 'phone', label: 'Téléphone', synonyms: PHONE },
    { key: 'email', label: 'Email', synonyms: EMAIL },
    { key: 'title', label: 'Poste / spécialité', synonyms: ['poste', 'fonction', 'role', 'specialite', 'specialites', 'metier', 'title', 'job', 'الوظيفة'] },
  ],
  appointments: [
    { key: 'date', label: 'Date', required: true, synonyms: ['date', 'date du rdv', 'date rdv', 'date rendez vous', 'jour', 'date de debut', 'debut', 'start', 'start date', 'التاريخ'] },
    { key: 'time', label: 'Heure', synonyms: ['heure', 'heure de debut', 'heure debut', 'horaire', 'creneau', 'start time', 'time', 'hour', 'الساعة', 'الوقت'] },
    { key: 'client_name', label: 'Cliente', synonyms: ['client', 'cliente', 'nom client', 'nom cliente', 'nom du client', 'nom de la cliente', 'customer', 'nom', 'name', 'الزبونة', 'الزبون'] },
    { key: 'client_phone', label: 'Téléphone cliente', synonyms: ['telephone client', 'tel client', 'telephone cliente', ...PHONE] },
    { key: 'service', label: 'Prestation', required: true, synonyms: ['prestation', 'service', 'soin', 'prestations', 'services', 'motif', 'الخدمة'] },
    { key: 'staff', label: 'Collaboratrice', synonyms: ['employe', 'employee', 'collaboratrice', 'collaborateur', 'coiffeuse', 'coiffeur', 'praticienne', 'estheticienne', 'staff', 'avec', 'ressource', 'agenda'] },
    { key: 'price', label: 'Prix (DA)', synonyms: ['prix', 'tarif', 'montant', 'total', 'price', 'amount', 'السعر'] },
    { key: 'duration', label: 'Durée', synonyms: ['duree', 'temps', 'duration', 'minutes', 'المدة'] },
    { key: 'status', label: 'Statut', synonyms: ['statut', 'etat', 'status', 'state', 'الحالة'] },
    { key: 'notes', label: 'Notes', synonyms: NOTES },
  ],
}

/* ---------------- En-têtes et correspondances ---------------- */

export function normalizeHeader(h: Cell): string {
  return String(h ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[_\-./()'’:#*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** Ligne d'en-tête : la première des 15 premières lignes qui ressemble le plus à des titres connus */
export function findHeaderRow(rows: Cell[][]): number {
  const all = Object.values(FIELDS).flat().flatMap((f) => f.synonyms)
  let best = 0
  let bestScore = -1
  for (let i = 0; i < Math.min(rows.length, 15); i++) {
    const cells = (rows[i] || []).filter((c) => c !== null && String(c).trim() !== '')
    if (cells.length < 2) continue
    const textCells = cells.filter((c) => typeof c === 'string' && !/^\d/.test(c))
    const known = cells.filter((c) => all.includes(normalizeHeader(c))).length
    const score = known * 3 + textCells.length
    if (score > bestScore) {
      bestScore = score
      best = i
    }
  }
  return best
}

function headerScore(header: string, field: FieldDef): number {
  if (!header) return 0
  let best = 0
  field.synonyms.forEach((syn, rank) => {
    const s = normalizeHeader(syn)
    let score = 0
    if (header === s) score = 100 - rank * 0.1
    else if (s.length >= 3 && (` ${header} `.includes(` ${s} `) || header.startsWith(s))) score = 60 - rank * 0.1
    best = Math.max(best, score)
  })
  return best
}

/** Correspondance automatique colonne -> champ ; chaque colonne ne sert qu'une fois */
export function autoMap(kind: ImportKind, headers: Cell[]): Record<string, number> {
  const norm = headers.map(normalizeHeader)
  const candidates: { field: string; col: number; score: number }[] = []
  for (const field of FIELDS[kind]) {
    norm.forEach((h, col) => {
      const score = headerScore(h, field)
      if (score > 0) candidates.push({ field: field.key, col, score })
    })
  }
  candidates.sort((a, b) => b.score - a.score)
  const map: Record<string, number> = {}
  const used = new Set<number>()
  for (const c of candidates) {
    if (c.field in map || used.has(c.col)) continue
    map[c.field] = c.col
    used.add(c.col)
  }
  // « Nom » seul à côté d'une colonne « Prénom » = nom de famille, pas nom complet
  if ((kind === 'clients' || kind === 'staff') && map.full_name !== undefined && map.first_name !== undefined && map.last_name === undefined) {
    if (norm[map.full_name] === 'nom' || norm[map.full_name] === 'name') {
      map.last_name = map.full_name
      delete map.full_name
    }
  }
  return map
}

/** Type de données le plus probable d'après les en-têtes */
export function guessKind(headers: Cell[]): ImportKind {
  const norm = headers.map(normalizeHeader)
  const has = (...words: string[]) => norm.some((h) => words.some((w) => h === w || h.includes(w)))
  if (has('date', 'heure', 'rdv', 'rendez') && has('prestation', 'service', 'soin', 'client')) return 'appointments'
  if (has('prix', 'tarif', 'price', 'montant') && has('duree', 'prestation', 'service', 'soin', 'designation', 'libelle')) return 'services'
  if (has('poste', 'fonction', 'employe', 'collaborat', 'staff', 'specialite')) return 'staff'
  return 'clients'
}

/* ---------------- Conversion des valeurs ---------------- */

const pad = (n: number) => String(n).padStart(2, '0')
const isoDate = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`

export function toText(v: Cell): string {
  if (v === null || v === undefined) return ''
  if (v instanceof Date) return isoDate(v)
  return String(v).replace(/\s+/g, ' ').trim()
}

/** « 1 500 DA », « 1.500,00 », 1500 -> 1500 */
export function toPrice(v: Cell): number | null {
  if (typeof v === 'number') return v >= 0 ? Math.round(v * 100) / 100 : null
  const s = toText(v).toLowerCase().replace(/da|dzd|dinars?|€|eur|د\.?ج/g, '').replace(/\s/g, '')
  const m = s.match(/\d[\d.,]*/)
  if (!m) return null
  let n = m[0]
  // 1.500,00 ou 1,500.00 : le dernier séparateur suivi de 1-2 chiffres est la décimale
  const dec = n.match(/[.,](\d{1,2})$/)
  if (dec) n = n.slice(0, -dec[0].length).replace(/[.,]/g, '') + '.' + dec[1]
  else n = n.replace(/[.,]/g, '')
  const value = Number(n)
  return Number.isFinite(value) ? value : null
}

/** « 1h30 », « 90 min », « 01:30 », 1.5 (heures), 45 -> minutes */
export function toMinutes(v: Cell): number | null {
  if (v instanceof Date) return v.getHours() * 60 + v.getMinutes() || null
  if (typeof v === 'number') {
    if (v > 0 && v < 1) return Math.round(v * 1440) // fraction de journée Excel
    if (v > 0 && v <= 8 && !Number.isInteger(v)) return Math.round(v * 60) // 1.5 = 1h30
    if (v > 0 && v <= 8) return v * 60 // 2 = 2 heures
    return v > 0 ? Math.round(v) : null
  }
  const s = toText(v).toLowerCase().replace(/\s/g, '')
  if (!s) return null
  let m = s.match(/^(\d{1,2}):(\d{2})(?::\d{2})?$/)
  if (m) return Number(m[1]) * 60 + Number(m[2])
  m = s.match(/^(\d+(?:[.,]\d+)?)(h|heures?|hr?s?)(\d{1,2})?/)
  if (m) return Math.round(Number(m[1].replace(',', '.')) * 60) + Number(m[3] || 0)
  m = s.match(/^(\d+)(?:min|mn|minutes?|m)?$/)
  if (m) return Number(m[1]) || null
  return null
}

/** Date (et heure éventuelle) au format AAAA-MM-JJ / HH:MM */
export function toDate(v: Cell): { date: string; time: string | null } | null {
  if (v instanceof Date) {
    const time = v.getHours() || v.getMinutes() ? `${pad(v.getHours())}:${pad(v.getMinutes())}` : null
    return { date: isoDate(v), time }
  }
  if (typeof v === 'number') return null
  const s = toText(v)
  if (!s) return null
  let y: number, mo: number, d: number
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/)
  if (m) [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])]
  else {
    m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/)
    if (!m) return null
    ;[d, mo, y] = [Number(m[1]), Number(m[2]), Number(m[3])]
    if (y < 100) y += 2000
  }
  const date = new Date(y, mo - 1, d)
  if (date.getMonth() !== mo - 1 || date.getDate() !== d) return null
  const rest = s.slice(m[0].length)
  return { date: isoDate(date), time: toTime(rest) }
}

/** « 14h30 », « 9h », « 14:30:00 », fraction Excel -> HH:MM */
export function toTime(v: Cell): string | null {
  if (v instanceof Date) return `${pad(v.getHours())}:${pad(v.getMinutes())}`
  if (typeof v === 'number') {
    if (v >= 0 && v < 1) {
      const mins = Math.round(v * 1440)
      return `${pad(Math.floor(mins / 60))}:${pad(mins % 60)}`
    }
    return null
  }
  const s = toText(v).toLowerCase()
  const m = s.match(/(\d{1,2})\s*(?:h|:)\s*(\d{2})?/)
  if (!m) return null
  const h = Number(m[1])
  const min = Number(m[2] || 0)
  if (h > 23 || min > 59) return null
  return `${pad(h)}:${pad(min)}`
}

/** Téléphone tel qu'il est stocké, en rajoutant le 0 qu'Excel enlève aux nombres */
export function toPhoneText(v: Cell): string {
  if (typeof v === 'number') {
    const s = String(Math.round(v))
    if (/^[5-7]\d{8}$/.test(s) || /^[2-4]\d{7}$/.test(s)) return '0' + s
    if (/^213\d{8,9}$/.test(s)) return '+' + s
    return s
  }
  return toText(v)
}

export function toStatus(v: Cell): 'cancelled' | 'no_show' | null {
  const s = normalizeHeader(v)
  if (!s) return null
  if (/annul|cancel|الغاء|ملغى/.test(s)) return 'cancelled'
  if (/absen|no show|noshow|lapin|pas venu|non venu|غائب/.test(s)) return 'no_show'
  return null
}

/* ---------------- Lignes du fichier -> enregistrements ---------------- */

export type Prepared = { line: number; data: Record<string, string | number | null>; problems: string[] }

function splitName(full: string) {
  const parts = full.split(' ').filter(Boolean)
  return { first: parts[0] || '', last: parts.slice(1).join(' ') }
}

export function prepareRows(kind: ImportKind, rows: Cell[][], headerRow: number, map: Record<string, number>): Prepared[] {
  const get = (row: Cell[], key: string): Cell => (map[key] === undefined || map[key] < 0 ? null : row[map[key]] ?? null)
  const out: Prepared[] = []

  rows.slice(headerRow + 1).forEach((row, i) => {
    if (!row || row.every((c) => c === null || String(c).trim() === '')) return
    const line = headerRow + i + 2
    const problems: string[] = []
    let data: Record<string, string | number | null> = {}

    if (kind === 'clients' || kind === 'staff') {
      const first = toText(get(row, 'first_name'))
      const last = toText(get(row, 'last_name'))
      const full = toText(get(row, 'full_name')) || [first, last].filter(Boolean).join(' ')
      const split = first ? { first, last } : splitName(full)
      const phone = toPhoneText(get(row, 'phone'))
      const email = toText(get(row, 'email')).toLowerCase()
      if (!full && !phone) problems.push('Ni nom ni téléphone')
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) problems.push('Email invalide (ignoré)')
      data = { full_name: full || null, first_name: split.first || null, last_name: split.last || null, phone: phone || null, email: /@/.test(email) ? email : null }
      if (kind === 'clients') {
        const birth = toDate(get(row, 'birthday'))
        const last = toDate(get(row, 'last_visit'))
        const visits = get(row, 'visits_count')
        data.birthday = birth?.date || null
        data.last_visit = last?.date || null
        data.visits_count = typeof visits === 'number' ? Math.max(0, Math.round(visits)) : Number(toText(visits)) || null
        data.notes = toText(get(row, 'notes')) || null
      } else {
        if (!full) problems.push('Nom manquant')
        data.title = toText(get(row, 'title')) || null
      }
    }

    if (kind === 'services') {
      const name = toText(get(row, 'name'))
      const price = toPrice(get(row, 'price'))
      const duration = toMinutes(get(row, 'duration'))
      if (!name) problems.push('Nom de prestation manquant')
      if (price === null) problems.push('Prix manquant ou illisible')
      if (map.duration !== undefined && get(row, 'duration') !== null && duration === null) problems.push('Durée illisible (30 min par défaut)')
      data = {
        name: name || null,
        price,
        duration: duration && duration > 0 && duration < 720 ? duration : 30,
        category: toText(get(row, 'category')) || 'Autres',
        description: toText(get(row, 'description')) || null,
      }
    }

    if (kind === 'appointments') {
      const d = toDate(get(row, 'date'))
      const time = toTime(get(row, 'time')) || d?.time || null
      const service = toText(get(row, 'service'))
      const duration = toMinutes(get(row, 'duration'))
      if (!d) problems.push('Date manquante ou illisible')
      if (!time) problems.push('Heure manquante ou illisible')
      if (!service) problems.push('Prestation manquante')
      data = {
        date: d?.date || null,
        time,
        client_name: toText(get(row, 'client_name')) || null,
        client_phone: toPhoneText(get(row, 'client_phone')) || null,
        service: service || null,
        staff: toText(get(row, 'staff')) || null,
        price: toPrice(get(row, 'price')),
        duration: duration && duration > 0 && duration < 720 ? duration : null,
        status: toStatus(get(row, 'status')),
        notes: toText(get(row, 'notes')) || null,
      }
      if (!data.client_name && !data.client_phone) problems.push('Cliente inconnue (nom et téléphone vides)')
    }

    out.push({ line, data, problems })
  })
  return out
}

/** Problèmes qui empêchent l'import de la ligne (les autres sont de simples avertissements) */
export function isBlocking(problem: string) {
  return !/ignoré|par défaut|inconnue/.test(problem)
}
