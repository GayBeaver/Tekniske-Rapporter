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
}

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

export const HOUSE_TYPES = [
  'Bindingsværkshuse før 1900',
  'Murermesterhuse 1900–1960',
  'Funkishuse 1930–1950',
  'Parcelhuse 1960–1975',
  'Enfamiliehuse 1975–2000',
  'Huse efter 2000',
  'Rækkehuse',
  'Fritidshuse',
  'Landejendomme',
]
