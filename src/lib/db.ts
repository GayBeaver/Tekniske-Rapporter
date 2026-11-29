import Dexie, { type Table } from 'dexie'
import type { Case, Company, Membership, Profile } from './types'

/** Én ændring, der venter på at blive sendt til serveren. */
export interface OutboxItem {
  seq?: number
  table: 'cases'
  op: 'upsert' | 'delete'
  rowId: string
  payload?: Partial<Case>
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
  await db.transaction('rw', [db.cases, db.outbox, db.meta, db.companies, db.memberships, db.profiles], async () => {
    await Promise.all([
      db.cases.clear(),
      db.outbox.clear(),
      db.meta.clear(),
      db.companies.clear(),
      db.memberships.clear(),
      db.profiles.clear(),
    ])
  })
}
