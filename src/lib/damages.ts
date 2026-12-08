import { db, type SyncTable } from './db'
import { requestSync } from './sync'
import type { CaseBuilding, CaseRoom, Damage, DamagePhoto, DamageText, Bygningsdel, HiddenStandardText, PhraseText } from './types'

/**
 * Gem og slet bygninger, rum, skader, fotos og egne skadestekster lokalt.
 * Som for sager skrives alt først i IndexedDB og lægges i udbakken. Synk sender det senere.
 */

type Row = { id: string; updated_at: string } & Record<string, unknown>

/** Felter som serveren selv styrer, sendes ikke med. */
function toServer(row: Row) {
  const { created_by: _cb, updated_at: _u, ...rest } = row
  return rest
}

/**
 * Læg en ændring i udbakken. Ligger rækken der allerede, opdateres den på sin plads,
 * så rækkefølgen bevares (en bygning skal nå serveren før dens skader).
 */
async function queueUpsert(table: SyncTable, row: Row) {
  const payload = toServer(row)
  const existing = await db.outbox
    .where('rowId')
    .equals(row.id)
    .filter((o) => o.op === 'upsert')
    .first()
  if (existing) await db.outbox.update(existing.seq!, { payload, lastError: undefined })
  else await db.outbox.add({ table, op: 'upsert', rowId: row.id, payload, createdAt: Date.now() })
}

async function queueDelete(table: SyncTable, id: string, payload?: Record<string, unknown>) {
  await db.outbox.where('rowId').equals(id).delete()
  await db.outbox.add({ table, op: 'delete', rowId: id, payload, createdAt: Date.now() })
}

const CHILD_TABLES = [db.case_buildings, db.case_rooms, db.damages, db.damage_photos, db.damage_texts, db.photo_blobs, db.outbox]
const TEXT_TABLES = [db.damage_texts, db.hidden_standard_texts, db.phrase_texts, db.outbox]

async function put<T extends { id: string; updated_at: string }>(table: SyncTable, row: T): Promise<T> {
  const saved = { ...row, updated_at: new Date().toISOString() }
  await db.transaction('rw', [db.table(table), db.outbox], async () => {
    await db.table(table).put(saved)
    await queueUpsert(table, saved as unknown as Row)
  })
  requestSync()
  return saved
}

export const saveBuilding = (b: CaseBuilding) => put('case_buildings', b)
export const saveRoom = (r: CaseRoom) => put('case_rooms', r)
export const saveDamage = (d: Damage) => put('damages', d)
export const savePhoto = (p: DamagePhoto) => put('damage_photos', p)
export const saveDamageText = (t: DamageText) => put('damage_texts', t)

/** Fjern fotos lokalt og bed serveren slette både række og fil. */
async function dropPhotos(photos: DamagePhoto[]) {
  for (const p of photos) {
    await db.damage_photos.delete(p.id)
    await db.photo_blobs.delete(p.id)
    await queueDelete('damage_photos', p.id, { storage_path: p.storage_path })
  }
}

/** Ventende ændringer til rækker, der alligevel slettes, skal ikke sendes. */
async function dropPending(ids: string[]) {
  if (ids.length) await db.outbox.where('rowId').anyOf(ids).delete()
}

export async function deletePhoto(p: DamagePhoto) {
  await db.transaction('rw', CHILD_TABLES, () => dropPhotos([p]))
  requestSync()
}

export async function deleteDamage(d: Damage) {
  await db.transaction('rw', CHILD_TABLES, async () => {
    await dropPhotos(await db.damage_photos.where('damage_id').equals(d.id).toArray())
    await db.damages.delete(d.id)
    await queueDelete('damages', d.id)
  })
  requestSync()
}

export async function deleteRoom(r: CaseRoom) {
  await db.transaction('rw', CHILD_TABLES, async () => {
    const damages = await db.damages.where('room_id').equals(r.id).toArray()
    const ids = damages.map((d) => d.id)
    await dropPhotos(await db.damage_photos.where('damage_id').anyOf(ids).toArray())
    await dropPending(ids)
    await db.damages.bulkDelete(ids)
    await db.case_rooms.delete(r.id)
    await queueDelete('case_rooms', r.id) // serveren sletter rummets skader med
  })
  requestSync()
}

export async function deleteBuilding(b: CaseBuilding) {
  await db.transaction('rw', CHILD_TABLES, async () => {
    const damages = await db.damages.where('building_id').equals(b.id).toArray()
    const rooms = await db.case_rooms.where('building_id').equals(b.id).toArray()
    const ids = damages.map((d) => d.id)
    await dropPhotos(await db.damage_photos.where('damage_id').anyOf(ids).toArray())
    await dropPending([...ids, ...rooms.map((r) => r.id)])
    await db.damages.bulkDelete(ids)
    await db.case_rooms.bulkDelete(rooms.map((r) => r.id))
    await db.case_buildings.delete(b.id)
    await queueDelete('case_buildings', b.id) // serveren sletter rum og skader med
  })
  requestSync()
}

export const saveHiddenText = (h: HiddenStandardText) => put('hidden_standard_texts', h)
export const savePhrase = (p: PhraseText) => put('phrase_texts', p)

/** Slet rækker i bibliotekets tabeller (egne tekster, skjulte standardtekster, egne risiko/bemærkninger). */
async function deleteRows(table: 'damage_texts' | 'hidden_standard_texts' | 'phrase_texts', ids: string[]) {
  if (!ids.length) return
  await db.transaction('rw', TEXT_TABLES, async () => {
    for (const id of ids) {
      await db.table(table).delete(id)
      await queueDelete(table, id)
    }
  })
  requestSync()
}

export const deleteDamageText = (t: DamageText) => deleteRows('damage_texts', [t.id])
export const deletePhrase = (p: PhraseText) => deleteRows('phrase_texts', [p.id])
export const deleteHiddenTexts = (rows: HiddenStandardText[]) => deleteRows('hidden_standard_texts', rows.map((r) => r.id))

/** Fjerner alt under en sag lokalt (bruges når en kladde slettes). Serveren sletter selv med. */
export async function dropCaseChildren(caseId: string) {
  const photos = await db.damage_photos.where('case_id').equals(caseId).toArray()
  await dropPhotos(photos)
  const tables = [db.damages, db.case_rooms, db.case_buildings] as const
  for (const t of tables) {
    const ids = (await t.where('case_id').equals(caseId).primaryKeys()) as string[]
    await dropPending(ids)
    await t.bulkDelete(ids)
  }
}

// ---- Rækkefølge og nummerering ----

export const BYGNINGSDELE: Bygningsdel[] = ['tag', 'ydervaegge', 'doere_vinduer_porte', 'fundament_sokkel']

const bySort = <T extends { sort: number; created_at: string }>(a: T, b: T) =>
  a.sort - b.sort || a.created_at.localeCompare(b.created_at)

/** Skaderne i rapportens rækkefølge: bygning for bygning, først uden på (fast rækkefølge), så rum for rum. */
export function orderDamages(buildings: CaseBuilding[], rooms: CaseRoom[], damages: Damage[]) {
  const out: Damage[] = []
  for (const b of [...buildings].sort(bySort)) {
    const mine = damages.filter((d) => d.building_id === b.id)
    for (const del of BYGNINGSDELE) out.push(...mine.filter((d) => d.placering === 'udvendig' && d.bygningsdel === del).sort(bySort))
    for (const r of rooms.filter((r) => r.building_id === b.id).sort(bySort))
      out.push(...mine.filter((d) => d.placering === 'indvendig' && d.room_id === r.id).sort(bySort))
  }
  return out
}

/** Skadenummer (1, 2, 3 …) fortløbende gennem hele rapporten, som i Husweb. */
export function damageNumbers(buildings: CaseBuilding[], rooms: CaseRoom[], damages: Damage[]) {
  return new Map(orderDamages(buildings, rooms, damages).map((d, i) => [d.id, i + 1]))
}

export function sortedRooms(rooms: CaseRoom[]) {
  return [...rooms].sort(bySort)
}
export function sortedBuildings(buildings: CaseBuilding[]) {
  return [...buildings].sort(bySort)
}

export function nextSort(rows: { sort: number }[]) {
  return rows.reduce((m, r) => Math.max(m, r.sort), 0) + 1
}

export function newId() {
  return crypto.randomUUID()
}
