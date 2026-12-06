import type { Bygningsdel, DamageText, HiddenStandardText, Placering, PhraseKind, PhraseText, Role, Vurdering } from './types'
import { VURDERING_LABEL } from './types'

/** En tekst fra biblioteket: enten standardbiblioteket i appen eller firmaets/brugerens egne. */
export interface LibraryText {
  id: string
  kilde: 'standard' | 'firma' | 'mine'
  placering: Placering
  kategori: string
  vurdering: Vurdering
  skade: string
  risiko: string | null
  bemaerkning: string | null
  brugt: number
  /** Kun egne tekster: standardteksten, de er kopieret fra. */
  standard_id?: string | null
}

export interface Seed {
  skadestekster: Omit<LibraryText, 'kilde'>[]
  risikotekster: { tekst: string; brugt: number }[]
  bemaerkningstekster: { tekst: string; brugt: number }[]
}

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

let seed: Promise<Seed> | null = null
/** Standardbiblioteket hentes først, når det skal bruges (det fylder ca. 200 kB). */
export function loadSeed() {
  seed ??= import('../../supabase/seed/skadestekster.json').then((m) => m.default as unknown as Seed)
  return seed
}

const UDV: Record<Bygningsdel, string> = {
  tag: 'Tag',
  ydervaegge: 'Ydervægge',
  fundament_sokkel: 'Fundament og sokkel',
  doere_vinduer_porte: 'Døre, vinduer og porte',
}

// Samme regler som scripts/skadestekster/byg.py, så rum havner i samme kategori som i biblioteket.
const RUM: [RegExp, string][] = [
  [/bad|toilet/, 'Badeværelse og toilet'],
  [/køkken/, 'Køkken'],
  [/bryggers|teknik|fyrrum|vaskerum/, 'Bryggers og teknikrum'],
  [/krybekælder/, 'Krybekælder'],
  [/kælder/, 'Kælder'],
  [/tagrum|loft|skunk|hanebånd/, 'Tagrum og loft'],
  [/generel|indvendig/, 'Indvendige generelle forhold'],
]

export function kategoriFor(placering: Placering, bygningsdel: Bygningsdel | null, etage = '', rum = '') {
  if (placering === 'udvendig') return bygningsdel ? UDV[bygningsdel] : ''
  const t = `${etage} ${rum}`.toLowerCase()
  // Rummets navn vejer tungest; etagen bruges kun hvis navnet ikke siger noget (fx "Værelse" i kælderen).
  for (const [rx, k] of RUM) if (rx.test(rum.toLowerCase())) return k
  for (const [rx, k] of RUM) if (rx.test(t)) return k
  return 'Øvrige rum'
}

export function ownTexts(rows: DamageText[], userId: string): LibraryText[] {
  return rows.map((r) => ({ ...r, kilde: r.user_id === userId ? 'mine' : 'firma' }))
}

/** Kategorierne i fast rækkefølge, som de står i rapporten. */
export const KATEGORIER: Record<Placering, string[]> = {
  udvendig: Object.values(UDV),
  indvendig: [...new Set(RUM.map(([, k]) => k)), 'Øvrige rum'],
}

export function standardTexts(s: Seed): LibraryText[] {
  return s.skadestekster.map((t) => ({ ...t, kilde: 'standard' as const }))
}

/**
 * Standardtekster, som brugeren ikke skal se: dem firmaet har skjult, og dem en egen tekst erstatter
 * (en kopi med standard_id). Private kopier erstatter kun for ejeren, fordi andre ikke kan se dem.
 */
export function hiddenStandardIds(own: { standard_id?: string | null }[], hidden: HiddenStandardText[]) {
  const ids = new Set(hidden.map((h) => h.standard_id))
  for (const t of own) if (t.standard_id) ids.add(t.standard_id)
  return ids
}

/** Hele biblioteket, som det skal bruges på en skade: egne tekster og de standardtekster, der stadig er synlige. */
export function visibleLibrary(standard: LibraryText[], own: LibraryText[], hidden: HiddenStandardText[]) {
  const skip = hiddenStandardIds(own, hidden)
  return [...own, ...standard.filter((t) => !skip.has(t.id))]
}

/** Må brugeren rette/slette teksten? Samme regel som i databasen (0004 og 0007). */
export function canEditOwn(t: { user_id: string | null; created_by?: string | null }, userId: string, role: Role | null) {
  if (t.user_id) return t.user_id === userId
  return role === 'admin' || (t.created_by ?? userId) === userId
}

/** Risiko- eller bemærkningstekster: egne først, så standard, uden dubletter. */
export function phraseOptions(s: Seed | null, own: PhraseText[], kind: PhraseKind) {
  const mine = own.filter((p) => p.slags === kind).map((p) => p.tekst)
  const std = s ? s[kind === 'risiko' ? 'risikotekster' : 'bemaerkningstekster'].map((p) => p.tekst) : []
  return { own: [...new Set(mine)].sort((a, b) => a.localeCompare(b, 'da')), standard: std.filter((t) => !mine.includes(t)) }
}

// ---- Import og eksport (CSV med semikolon, som Excel bruger på dansk) ----

export const CSV_COLUMNS = ['placering', 'kategori', 'vurdering', 'skade', 'risiko', 'bemaerkning'] as const
type CsvText = Pick<LibraryText, (typeof CSV_COLUMNS)[number]>

function csvCell(v: string | null) {
  const s = v ?? ''
  return /[;"\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
}

export function toCsv(rows: CsvText[]) {
  const lines = [CSV_COLUMNS.join(';'), ...rows.map((r) => CSV_COLUMNS.map((c) => csvCell(r[c])).join(';'))]
  // BOM, så Excel læser æ, ø og å rigtigt.
  return '\ufeff' + lines.join('\r\n') + '\r\n'
}

/** Læser CSV med semikolon, komma eller tabulator, med eller uden anførselstegn. */
export function parseCsv(text: string): string[][] {
  const src = text.replace(/^\ufeff/, '')
  const first = src.split(/\r?\n/)[0] ?? ''
  const sep = [';', '\t', ','].reduce((best, s) => (first.split(s).length > first.split(best).length ? s : best), ';')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let quoted = false
  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') (cell += '"'), i++
      else if (ch === '"') quoted = false
      else cell += ch
    } else if (ch === '"' && cell === '') quoted = true
    else if (ch === sep) row.push(cell), (cell = '')
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++
      row.push(cell)
      if (row.some((c) => c.trim())) rows.push(row)
      row = []
      cell = ''
    } else cell += ch
  }
  row.push(cell)
  if (row.some((c) => c.trim())) rows.push(row)
  return rows
}

const VURDERING_ALIAS: Record<string, Vurdering> = Object.fromEntries(
  (Object.keys(VURDERING_LABEL) as Vurdering[]).flatMap((v) => [
    [v, v],
    [norm(VURDERING_LABEL[v]), v],
    [norm(VURDERING_LABEL[v] + ' skade'), v],
    [norm(v.replace('_', ' ')), v],
  ]),
)
VURDERING_ALIAS['mulig skade'] = 'mulig'
VURDERING_ALIAS['k3'] = 'kritisk'
VURDERING_ALIAS['k2'] = 'alvorlig'
VURDERING_ALIAS['k1'] = 'mindre_alvorlig'
VURDERING_ALIAS['uu'] = 'mulig'

export interface ImportResult {
  texts: CsvText[]
  errors: string[]
}

/**
 * Laver rækker fra en CSV-fil om til skadestekster. Første linje skal være overskrifter.
 * Kun "skade" er påkrævet. Mangler placering, gættes den ud fra kategorien.
 */
export function importRows(rows: string[][]): ImportResult {
  const errors: string[] = []
  if (rows.length < 2) return { texts: [], errors: ['Filen skal have en overskriftslinje og mindst én tekst.'] }
  const head = rows[0].map((h) => norm(h).replace(/ae/g, 'æ').replace(/ /g, ''))
  const col = (...names: string[]) => head.findIndex((h) => names.includes(h))
  const idx = {
    placering: col('placering', 'placeringen'),
    kategori: col('kategori', 'bygningsdel', 'rum'),
    vurdering: col('vurdering', 'karakter'),
    skade: col('skade', 'skadetekst', 'skadestekst', 'tekst'),
    risiko: col('risiko'),
    bemaerkning: col('bemærkning', 'bemaerkning'),
  }
  if (idx.skade < 0) return { texts: [], errors: ['Der mangler en kolonne, der hedder "skade".'] }
  const udv = new Set(KATEGORIER.udvendig.map(norm))
  const texts: CsvText[] = []
  rows.slice(1).forEach((r, i) => {
    const get = (k: keyof typeof idx) => (idx[k] >= 0 ? (r[idx[k]] ?? '').trim() : '')
    const linje = i + 2
    const skade = get('skade')
    if (!skade) return errors.push(`Linje ${linje}: ingen skadetekst, sprunget over.`)
    const kategori = get('kategori')
    const p = norm(get('placering'))
    const placering: Placering = p.startsWith('ud') ? 'udvendig' : p.startsWith('ind') ? 'indvendig' : udv.has(norm(kategori)) ? 'udvendig' : 'indvendig'
    const v = get('vurdering')
    const vurdering = v ? VURDERING_ALIAS[norm(v)] : 'alvorlig'
    if (!vurdering) return errors.push(`Linje ${linje}: ukendt vurdering "${v}", sprunget over.`)
    texts.push({
      placering,
      kategori: kategori || (placering === 'udvendig' ? 'Ydervægge' : 'Øvrige rum'),
      vurdering,
      skade,
      risiko: get('risiko') || null,
      bemaerkning: get('bemaerkning') || null,
    })
  })
  return { texts, errors }
}


/**
 * Forslag til en skade: egne tekster først, så standardtekster, mest brugte først.
 * Kun den valgte bygningsdels/rums tekster vises (`here`). Med søgning vises træf fra andre
 * kategorier for sig (`other`), så de ikke blandes med de relevante.
 * Er der ikke valgt sted endnu, søges i hele biblioteket.
 */
export function suggest(all: LibraryText[], kategori: string, placering: Placering | null, query: string, limit = 40) {
  const words = norm(query).split(' ').filter(Boolean)
  const rank = (t: LibraryText) => (t.kilde === 'standard' ? 0 : 1000) + t.brugt
  const match = (t: LibraryText) => words.every((w) => norm(`${t.skade} ${t.risiko ?? ''} ${t.bemaerkning ?? ''}`).includes(w))
  const byRank = (a: LibraryText, b: LibraryText) => rank(b) - rank(a)
  if (!kategori || !placering) {
    return { here: words.length ? all.filter(match).sort(byRank).slice(0, limit) : [], other: [] as LibraryText[] }
  }
  const mine = all.filter((t) => t.placering === placering && t.kategori === kategori)
  const here = mine.filter(match).sort(byRank).slice(0, limit)
  const other = words.length ? all.filter((t) => !(t.placering === placering && t.kategori === kategori) && match(t)).sort(byRank).slice(0, limit) : []
  return { here, other }
}
