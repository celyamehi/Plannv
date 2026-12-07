// Lecture des fichiers exportés par les logiciels de salon, dans le navigateur, sans bibliothèque :
// - .xlsx : archive zip de fichiers XML, décompressée avec DecompressionStream
// - .csv / .txt : séparateur détecté (; , tabulation), encodage UTF-8 ou Windows-1252
// Le résultat est une liste de feuilles, chacune un tableau de lignes de cellules.

export type Cell = string | number | Date | null
export type Sheet = { name: string; rows: Cell[][] }

export async function readSpreadsheet(file: File): Promise<Sheet[]> {
  const buffer = new Uint8Array(await file.arrayBuffer())
  const isZip = buffer[0] === 0x50 && buffer[1] === 0x4b
  if (isZip) return readXlsx(buffer)
  // Ancien format Excel 97-2003 (binaire OLE)
  if (buffer[0] === 0xd0 && buffer[1] === 0xcf) {
    throw new Error('Ancien format Excel (.xls) : ouvrez le fichier dans Excel et enregistrez-le en .xlsx ou .csv.')
  }
  return [{ name: file.name, rows: parseCsv(decodeText(buffer)) }]
}

/* ---------------- Texte / CSV ---------------- */

function decodeText(bytes: Uint8Array) {
  const utf8 = new TextDecoder('utf-8').decode(bytes)
  // Beaucoup de logiciels Windows exportent en Windows-1252 : les accents deviennent des « � » en UTF-8
  if (utf8.includes('�')) return new TextDecoder('windows-1252').decode(bytes)
  return utf8
}

export function parseCsv(input: string): Cell[][] {
  const text = input.replace(/^﻿/, '')
  const firstLine = text.split(/\r?\n/, 1)[0] || ''
  const counts = [';', ',', '\t'].map((s) => ({ s, n: countOutsideQuotes(firstLine, s) }))
  const sep = counts.sort((a, b) => b.n - a.n)[0].n > 0 ? counts[0].s : ';'

  const rows: Cell[][] = []
  let row: string[] = []
  let cur = ''
  let quoted = false
  for (let i = 0; i < text.length; i++) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cur += '"'
        i++
      } else if (ch === '"') quoted = false
      else cur += ch
    } else if (ch === '"' && cur === '') quoted = true
    else if (ch === sep) {
      row.push(cur)
      cur = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i++
      row.push(cur)
      rows.push(row.map(clean))
      row = []
      cur = ''
    } else cur += ch
  }
  if (cur !== '' || row.length) {
    row.push(cur)
    rows.push(row.map(clean))
  }
  return rows
}

function countOutsideQuotes(line: string, sep: string) {
  let n = 0
  let quoted = false
  for (const ch of line) {
    if (ch === '"') quoted = !quoted
    else if (ch === sep && !quoted) n++
  }
  return n
}

function clean(v: string): Cell {
  const t = v.trim()
  return t === '' ? null : t
}

/* ---------------- Zip ---------------- */

type ZipEntry = { name: string; method: number; compressedSize: number; offset: number }

function readZipEntries(buf: Uint8Array): Map<string, ZipEntry> {
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  // Fin du répertoire central : signature 0x06054b50, cherchée depuis la fin
  let eocd = -1
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) {
      eocd = i
      break
    }
  }
  if (eocd < 0) throw new Error('Fichier Excel illisible (archive incomplète).')
  const count = view.getUint16(eocd + 10, true)
  let p = view.getUint32(eocd + 16, true)
  const entries = new Map<string, ZipEntry>()
  const dec = new TextDecoder()
  for (let i = 0; i < count; i++) {
    if (view.getUint32(p, true) !== 0x02014b50) break
    const method = view.getUint16(p + 10, true)
    const compressedSize = view.getUint32(p + 20, true)
    const nameLen = view.getUint16(p + 28, true)
    const extraLen = view.getUint16(p + 30, true)
    const commentLen = view.getUint16(p + 32, true)
    const offset = view.getUint32(p + 42, true)
    const name = dec.decode(buf.subarray(p + 46, p + 46 + nameLen))
    entries.set(name.replace(/^\/+/, ''), { name, method, compressedSize, offset })
    p += 46 + nameLen + extraLen + commentLen
  }
  return entries
}

async function readZipText(buf: Uint8Array, entries: Map<string, ZipEntry>, path: string): Promise<string | null> {
  const e = entries.get(path.replace(/^\/+/, ''))
  if (!e) return null
  const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength)
  const nameLen = view.getUint16(e.offset + 26, true)
  const extraLen = view.getUint16(e.offset + 28, true)
  const start = e.offset + 30 + nameLen + extraLen
  const data = buf.slice(start, start + e.compressedSize)
  if (e.method === 0) return new TextDecoder().decode(data)
  if (e.method !== 8) throw new Error('Fichier Excel compressé dans un format non pris en charge.')
  if (typeof DecompressionStream === 'undefined') {
    throw new Error('Navigateur trop ancien pour lire les .xlsx : mettez-le à jour ou utilisez un fichier .csv.')
  }
  const stream = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw' as CompressionFormat))
  return new Response(stream).text()
}

/* ---------------- Xlsx ---------------- */

// Formats de nombre Excel qui sont des dates ou des heures
const DATE_FORMAT_IDS = new Set([14, 15, 16, 17, 18, 19, 20, 21, 22, 27, 30, 36, 45, 46, 47, 50, 57])

async function readXlsx(buf: Uint8Array): Promise<Sheet[]> {
  const entries = readZipEntries(buf)
  const parser = new DOMParser()
  const xml = async (path: string) => {
    const text = await readZipText(buf, entries, path)
    return text ? parser.parseFromString(text, 'application/xml') : null
  }

  const workbook = await xml('xl/workbook.xml')
  if (!workbook) throw new Error("Ce fichier n'est pas un classeur Excel.")
  const date1904 = workbook.getElementsByTagName('workbookPr')[0]?.getAttribute('date1904') === '1'

  // Chemin de chaque feuille
  const rels = await xml('xl/_rels/workbook.xml.rels')
  const targets = new Map<string, string>()
  for (const r of Array.from(rels?.getElementsByTagName('Relationship') || [])) {
    const target = r.getAttribute('Target') || ''
    targets.set(r.getAttribute('Id') || '', target.startsWith('/') ? target.slice(1) : 'xl/' + target)
  }

  // Textes partagés
  const shared: string[] = []
  const sst = await xml('xl/sharedStrings.xml')
  for (const si of Array.from(sst?.getElementsByTagName('si') || [])) {
    shared.push(Array.from(si.getElementsByTagName('t')).map((t) => t.textContent || '').join(''))
  }

  // Styles : quelles cellules sont des dates
  const dateStyles = new Set<number>()
  const styles = await xml('xl/styles.xml')
  if (styles) {
    const custom = new Map<number, string>()
    for (const f of Array.from(styles.getElementsByTagName('numFmt'))) {
      custom.set(Number(f.getAttribute('numFmtId')), f.getAttribute('formatCode') || '')
    }
    const cellXfs = styles.getElementsByTagName('cellXfs')[0]
    Array.from(cellXfs?.getElementsByTagName('xf') || []).forEach((xf, i) => {
      const id = Number(xf.getAttribute('numFmtId'))
      const code = (custom.get(id) || '').replace(/"[^"]*"|\[[^\]]*\]/g, '').toLowerCase()
      if (DATE_FORMAT_IDS.has(id) || /[dmyhs]/.test(code)) dateStyles.add(i)
    })
  }

  const sheets: Sheet[] = []
  for (const s of Array.from(workbook.getElementsByTagName('sheet'))) {
    const relId = s.getAttribute('r:id') || s.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') || ''
    const path = targets.get(relId)
    if (!path) continue
    const doc = await xml(path)
    if (!doc) continue
    const rows: Cell[][] = []
    for (const r of Array.from(doc.getElementsByTagName('row'))) {
      const rowIndex = Number(r.getAttribute('r') || rows.length + 1) - 1
      const row: Cell[] = []
      for (const c of Array.from(r.getElementsByTagName('c'))) {
        const ref = c.getAttribute('r') || ''
        const col = ref ? columnIndex(ref) : row.length
        row[col] = cellValue(c, shared, dateStyles, date1904)
      }
      rows[rowIndex] = Array.from(row, (v) => (v === undefined ? null : v))
    }
    sheets.push({ name: s.getAttribute('name') || `Feuille ${sheets.length + 1}`, rows: Array.from(rows, (r) => r || []) })
  }
  if (!sheets.length) throw new Error('Aucune feuille lisible dans ce fichier.')
  return sheets
}

function columnIndex(ref: string) {
  const letters = ref.match(/^[A-Z]+/i)?.[0].toUpperCase() || 'A'
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

function cellValue(c: Element, shared: string[], dateStyles: Set<number>, date1904: boolean): Cell {
  const type = c.getAttribute('t')
  const v = c.getElementsByTagName('v')[0]?.textContent ?? null
  if (type === 'inlineStr') {
    const text = Array.from(c.getElementsByTagName('t')).map((t) => t.textContent || '').join('')
    return text.trim() || null
  }
  if (v === null || v === '') return null
  if (type === 's') return (shared[Number(v)] || '').trim() || null
  if (type === 'str' || type === 'e') return v.trim() || null
  if (type === 'b') return v === '1' ? 'oui' : 'non'
  const n = Number(v)
  if (!Number.isFinite(n)) return v
  if (dateStyles.has(Number(c.getAttribute('s') || 0))) return excelDate(n, date1904)
  return n
}

/** Numéro de série Excel -> Date (heure locale, sans décalage de fuseau) */
export function excelDate(serial: number, date1904 = false): Date {
  const days = Math.floor(serial)
  const ms = Math.round((serial - days) * 86400000)
  const base = date1904 ? Date.UTC(1904, 0, 1) : Date.UTC(1899, 11, 30)
  const utc = new Date(base + days * 86400000 + ms)
  return new Date(utc.getUTCFullYear(), utc.getUTCMonth(), utc.getUTCDate(), utc.getUTCHours(), utc.getUTCMinutes(), utc.getUTCSeconds())
}
