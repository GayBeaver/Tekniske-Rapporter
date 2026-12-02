import type { Bygningsdel, DamageText, Placering, Vurdering } from './types'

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
}

interface Seed {
  skadestekster: Omit<LibraryText, 'kilde'>[]
  risikotekster: { tekst: string; brugt: number }[]
  bemaerkningstekster: { tekst: string; brugt: number }[]
}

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

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * Forslag til en skade: egne tekster først, så standardtekster.
 * Uden søgning vises kategoriens tekster, mest brugte først. Med søgning søges i alle kategorier,
 * men kategoriens egne tekster står øverst.
 */
export function suggest(all: LibraryText[], kategori: string, placering: Placering, query: string, limit = 40) {
  const words = norm(query).split(' ').filter(Boolean)
  const rank = (t: LibraryText) => (t.kilde === 'standard' ? 0 : 1000) + (t.kategori === kategori ? 500 : 0) + t.brugt
  return all
    .filter((t) => t.placering === placering)
    .filter((t) => (words.length ? words.every((w) => norm(`${t.skade} ${t.risiko ?? ''}`).includes(w)) : t.kategori === kategori))
    .sort((a, b) => rank(b) - rank(a))
    .slice(0, limit)
}
