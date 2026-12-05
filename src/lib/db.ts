import Dexie, { type Table } from 'dexie'
import type { Case, CaseBuilding, CaseRoom, Company, Damage, DamagePhoto, DamageText, HiddenStandardText, Membership, PhotoBlob, PhraseText, Profile } from './types'

/** Tabeller der synkroniseres med serveren gennem udbakken. */
export type SyncTable = 'cases' | 'case_buildings' | 'case_rooms' | 'damages' | 'damage_photos' | 'damage_texts' | 'hidden_standard_texts' | 'phrase_texts'

/** Én ændring, der venter på at blive sendt til serveren. */
export interface OutboxItem {
  seq?: number
  table: SyncTable
  op: 'upsert' | 'delete'
  rowId: string
  payload?: Record<string, unknown>
  createdAt: number
  lastError?: string
}

/** Små nøgle/værdi-data: valgt firma, cache af profil, tidspunkt for sidste synk. */
export interface MetaRow {
  key: string
  value: unknown
}

class LocalDB extends Dexie {
  cases!: Table<Case, string>
  outbox!: Table<OutboxItem, number>
  meta!: Table<MetaRow, string>
  companies!: Table<Company, string>
  memberships!: Table<Membership, [string, string]>
  profiles!: Table<Profile, string>
  case_buildings!: Table<CaseBuilding, string>
  case_rooms!: Table<CaseRoom, string>
  damages!: Table<Damage, string>
  damage_photos!: Table<DamagePhoto, string>
  damage_texts!: Table<DamageText, string>
  photo_blobs!: Table<PhotoBlob, string>
  hidden_standard_texts!: Table<HiddenStandardText, string>
  phrase_texts!: Table<PhraseText, string>

  constructor() {
    super('tekniske-rapporter')
    this.version(1).stores({
      cases: 'id, company_id, status, updated_at, inspection_date',
      outbox: '++seq, rowId',
      meta: 'key',
      companies: 'id',
      memberships: '[company_id+user_id], user_id, company_id',
      profiles: 'id',
    })
    // Skaderegistrering
    this.version(2).stores({
      case_buildings: 'id, case_id, company_id',
      case_rooms: 'id, case_id, building_id, company_id',
      damages: 'id, case_id, building_id, room_id, company_id',
      damage_photos: 'id, damage_id, case_id, company_id',
      damage_texts: 'id, company_id',
      photo_blobs: 'id, uploaded',
    })
    // Egne skadestekster
    this.version(3).stores({
      hidden_standard_texts: 'id, company_id',
      phrase_texts: 'id, company_id',
    })
  }
}

export const db = new LocalDB()

export async function getMeta<T>(key: string): Promise<T | undefined> {
  return (await db.meta.get(key))?.value as T | undefined
}

export async function setMeta(key: string, value: unknown) {
  await db.meta.put({ key, value })
}

/** Sletter alle lokale data, fx ved log ud eller mistet tablet. */
export async function wipeLocalData() {
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })
}
