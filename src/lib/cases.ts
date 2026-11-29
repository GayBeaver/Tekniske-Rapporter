import { db } from './db'
import type { Case } from './types'
import { requestSync } from './sync'

/** Alle ændringer skrives først lokalt og lægges i udbakken. Synk sender dem senere. */

export function newCaseId() {
  return crypto.randomUUID()
}

export async function saveCase(c: Case) {
  const now = new Date().toISOString()
  const row: Case = { ...c, updated_at: now }
  await db.transaction('rw', db.cases, db.outbox, async () => {
    await db.cases.put(row)
    // Kun den nyeste version af en sag behøver at ligge i udbakken.
    await db.outbox.where('rowId').equals(row.id).filter((o) => o.op === 'upsert').delete()
    await db.outbox.add({ table: 'cases', op: 'upsert', rowId: row.id, payload: toServer(row), createdAt: Date.now() })
  })
  requestSync()
  return row
}

export async function deleteDraft(c: Case) {
  if (c.status !== 'kladde') throw new Error('Kun kladder kan slettes')
  await db.transaction('rw', db.cases, db.outbox, async () => {
    await db.cases.delete(c.id)
    // Fjern ventende ændringer og bed serveren slette sagen (ingen effekt hvis den aldrig nåede serveren).
    await db.outbox.where('rowId').equals(c.id).delete()
    await db.outbox.add({ table: 'cases', op: 'delete', rowId: c.id, createdAt: Date.now() })
  })
  requestSync()
}

/** Felter som serveren selv styrer, sendes ikke med. */
function toServer(c: Case): Partial<Case> {
  const { created_by: _cb, updated_at: _u, ...rest } = c
  return rest
}
