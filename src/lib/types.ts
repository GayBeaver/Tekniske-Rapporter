import type { ImportInfo } from './pdfImport'

export type Role = 'admin' | 'fagperson'
export type ReportType = 'tilstandsrapport' | 'byggeteknisk'
export type CaseStatus = 'kladde' | 'i_gang' | 'klar' | 'indberettet' | 'arkiveret'

export interface Company {
  id: string
  name: string
  cvr: string | null
  address: string | null
  postnr: string | null
  city: string | null
  phone: string | null
  email: string | null
}

export interface Profile {
  id: string
  full_name: string | null
  title: string | null
  phone: string | null
  email: string | null
}

export interface Membership {
  company_id: string
  user_id: string
  role: Role
}

export interface Case {
  id: string
  company_id: string
  report_type: ReportType
  status: CaseStatus
  lobenummer: string | null
  inspection_date: string | null
  owner_name: string | null
  address_text: string | null
  postnr: string | null
  city: string | null
  kommunekode: string | null
  bfe_nr: string | null
  dar_adresse_id: string | null
  house_type: string | null
  jordstykke_id?: string | null
  bbr?: BbrData | null
  saelger?: SaelgerData | null
  rapport?: RapportData | null
  assigned_to: string | null
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface BbrBygning {
  id_lokalId: string
  status?: string | null
  byg007Bygningsnummer?: number | string | null
  byg021BygningensAnvendelse?: string | null
  byg026Opfoerelsesaar?: number | null
  byg027OmTilbygningsaar?: number | null
  byg032YdervaeggensMateriale?: string | null
  byg036AsbestholdigtMateriale?: string | null
  byg033Tagdaekningsmateriale?: string | null
  byg038SamletBygningsareal?: number | null
  byg039BygningensSamledeBoligAreal?: number | null
  byg041BebyggetAreal?: number | null
  byg054AntalEtager?: number | null
  byg056Varmeinstallation?: string | null
  byg057Opvarmningsmiddel?: string | null
  byg058SupplerendeVarme?: string | null
  byg030Vandforsyning?: string | null
  byg031Afloebsforhold?: string | null
  /** Bygning som fagpersonen selv har tilføjet, fordi den mangler i BBR. id_lokalId begynder med "egen-". */
  egen?: boolean
  /** Navn på en egen bygning, fx "Carport" (BBR-bygninger har anvendelsen i stedet). */
  navn?: string | null
  /** BBR's oprindelige værdier for de felter, fagpersonen har rettet (fx areal og opførelsesår). */
  fra_bbr?: Partial<Record<RetFelt, number | null>>
}

/** Felter fra BBR, som fagpersonen kan rette på sagen. */
export const RET_FELTER = [
  'byg026Opfoerelsesaar',
  'byg027OmTilbygningsaar',
  'byg041BebyggetAreal',
  'byg038SamletBygningsareal',
  'byg039BygningensSamledeBoligAreal',
] as const
export type RetFelt = (typeof RET_FELTER)[number]

/** BBR-data som de var, da de blev hentet. Gemmes på sagen, så de kan bruges offline. */
export interface BbrData {
  hentet: string
  kommunekode: string | null
  bfe_nr: string | null
  alle_bfe?: number[]
  advarsel?: string | null
  bygninger: BbrBygning[]
}

export const STATUS_LABEL: Record<CaseStatus, string> = {
  kladde: 'Kladde',
  i_gang: 'I gang',
  klar: 'Klar til indberetning',
  indberettet: 'Indberettet',
  arkiveret: 'Arkiveret',
}

export const REPORT_LABEL: Record<ReportType, string> = {
  tilstandsrapport: 'Tilstandsrapport',
  byggeteknisk: 'Byggeteknisk rapport',
}

/** Kort forklaring, så man kan se forskel, når rapporttypen vælges. */
export const REPORT_BESKRIVELSE: Record<ReportType, string> = {
  tilstandsrapport:
    'Huseftersynsordningen. Indberettes til Erhvervsstyrelsen, gyldig i 6 måneder, med sælgeroplysninger og oplysninger til ejerskifteforsikring.',
  byggeteknisk:
    'Byggeteknisk gennemgang uden for huseftersynsordningen, fx for en køber. Ingen gyldighedsperiode og ingen sælgeroplysninger.',
}

// Hustyperne står i src/lib/hustyper.ts.

// ---- Skaderegistrering (se docs/datamodel-skader.md) ----

export type Vurdering = 'kritisk' | 'alvorlig' | 'mindre_alvorlig' | 'mulig'
export type Placering = 'udvendig' | 'indvendig'
export type Bygningsdel = 'tag' | 'ydervaegge' | 'fundament_sokkel' | 'doere_vinduer_porte'

export const VURDERING_LABEL: Record<Vurdering, string> = {
  kritisk: 'Kritisk',
  alvorlig: 'Alvorlig',
  mindre_alvorlig: 'Mindre alvorlig',
  mulig: 'Mulig skade',
}

export const BYGNINGSDEL_LABEL: Record<Bygningsdel, string> = {
  tag: 'Tag',
  ydervaegge: 'Ydervægge',
  fundament_sokkel: 'Fundament og sokkel',
  doere_vinduer_porte: 'Døre, vinduer og porte',
}

export const ETAGER = ['Kælder', 'Krybekælder', 'Stueplan', '1. sal', '2. sal', 'Tagetage', 'Tagrum']
export const RUM_FORSLAG = [
  'Entré', 'Gang', 'Stue', 'Køkken', 'Alrum', 'Værelse', 'Badeværelse', 'Toilet', 'Bryggers',
  'Teknikrum', 'Fyrrum', 'Kælderrum', 'Tagrum', 'Hanebåndsloft', 'Skunk', 'Indvendige generelle forhold',
]
export const BYGNING_FORSLAG = ['Beboelse', 'Garage', 'Carport', 'Udhus', 'Udestue', 'Vaskehus', 'Overdækket terrasse']

/** Felter alle skade-tabeller har. Synkroniseres som sager. */
interface CaseChild {
  id: string
  case_id: string
  company_id: string
  sort: number
  created_at: string
  updated_at: string
}

export interface CaseBuilding extends CaseChild {
  litra: string | null
  navn: string
  bbr_bygning_id: string | null
}

export interface CaseRoom extends CaseChild {
  building_id: string
  etage: string
  navn: string
}

export interface Damage extends CaseChild {
  building_id: string
  placering: Placering
  bygningsdel: Bygningsdel | null
  room_id: string | null
  vurdering: Vurdering
  skade: string
  risiko: string | null
  bemaerkning: string | null
  skadestekst_id: string | null
  created_by?: string | null
}

export interface DamagePhoto extends CaseChild {
  damage_id: string
  storage_path: string
  tekst: string | null
  taget: string | null
  /** Oversigtsfoto (taget langt fra) eller nærfoto. null = ikke angivet. */
  slags?: 'oversigt' | 'naer' | null
  /** Hvor skaden sidder på et oversigtsfoto (0-1 af billedets bredde/højde). */
  markering?: { x: number; y: number } | null
}

/** Billedfilen ligger lokalt, indtil den er sendt (og bagefter som cache til brug uden net). */
export interface PhotoBlob {
  id: string
  blob: Blob
  uploaded: boolean
}

export interface DamageText {
  id: string
  company_id: string
  user_id: string | null
  placering: Placering
  kategori: string
  vurdering: Vurdering
  skade: string
  risiko: string | null
  bemaerkning: string | null
  brugt: number
  /** Standardteksten, den er kopieret fra. Kopien erstatter standardteksten i biblioteket. */
  standard_id?: string | null
  created_by?: string | null
  created_at: string
  updated_at: string
}

/** En standardtekst, som firmaet har valgt at skjule. */
export interface HiddenStandardText {
  id: string
  company_id: string
  standard_id: string
  created_by?: string | null
  created_at: string
  updated_at: string
}

export type PhraseKind = 'risiko' | 'bemaerkning'

/** Egne risiko- og bemærkningstekster. */
export interface PhraseText {
  id: string
  company_id: string
  user_id: string | null
  slags: PhraseKind
  tekst: string
  created_by?: string | null
  created_at: string
  updated_at: string
}

/** Sælgers svar på spørgeskemaet (se src/lib/saelger.ts). */
export interface SaelgerData {
  svar: Record<string, string>
  uddyb: Record<string, string>
  yderligere?: string | null
  til_stede?: boolean
  navn?: string | null
  dato?: string | null
  /** Sælgers underskrift som PNG (data-URL) */
  underskrift?: string | null
}

// ---- Rapportens indhold (se src/lib/rapport.ts) ----

/** Valgte standardformuleringer for én bygningsdel. `ingen` = bygningen har ikke denne del (vises som "-"). */
export interface MaterialValg {
  valgt: string[]
  fritekst?: string | null
  ingen?: boolean
}

/** En bygningsdel eller et rum, der ikke kunne besigtiges, var gjort utilgængeligt eller afviger fra BBR. */
export interface Afgraensning {
  id: string
  building_id: string | null
  del: string
  tekst: string
}

export interface TagLevetid {
  id: string
  del: 'Tagbelægning' | 'Undertag' | 'Inddækninger'
  type: string
  /** Årstal for oplægning. null = ukendt. */
  etableret: number | null
  /** Statistisk levetid i år. */
  levetid: number | null
}

export interface RapportData {
  undtaget: { id: string; navn: string; tekst: string }[]
  ikke_besigtiget: Afgraensning[]
  utilgaengelig: Afgraensning[]
  /** Bygninger med termoruder */
  termoruder: string[]
  bbr_afvigelser: Afgraensning[]
  /** Dato for BBR-ejermeddelelse */
  bbr_meddelelse?: string | null
  tidligere_rapport?: string | null
  andre_bygningsoplysninger?: string | null
  verdenshjoerner?: string | null
  energimaerke?: { nr?: string | null; fra?: string | null; til?: string | null } | null
  oevrige?: string | null
  /** Materialer pr. bygning (case_buildings.id) og bygningsdel */
  materialer: Record<string, Record<string, MaterialValg>>
  /** Tagets restlevetid for beboelsesbygningen */
  tag_levetid: TagLevetid[]
  /** Sagen er lavet ud fra en færdig rapport (PDF). Se src/lib/pdfImport. */
  importeret?: ImportInfo | null
}
