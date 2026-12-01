import { db, getMeta, setMeta } from './db'
import { supabase } from './supabase'
import type { Case } from './types'

/**
 * Synkronisering:
 * 1. Send udbakken (lokale ændringer) til Supabase i rækkefølge.
 * 2. Hent sager for det aktive firma, der er ændret siden sidst.
 * 3. Fjern lokale sager, der er slettet på serveren (medmindre de har lokale ændringer).
 * Konflikter: seneste gemte version vinder. Planen er at låse en sag til én fagperson ad gangen.
 */

type Listener = (s: SyncState) => void
export interface SyncState {
  running: boolean
  lastSync: number | null
  pending: number
  error: string | null
}

let state: SyncState = { running: false, lastSync: null, pending: 0, error: null }
const listeners = new Set<Listener>()
let activeCompany: string | null = null
let timer: ReturnType<typeof setTimeout> | null = null

function emit(patch: Partial<SyncState>) {
  state = { ...state, ...patch }
  listeners.forEach((l) => l(state))
}

export function subscribeSync(l: Listener) {
  listeners.add(l)
  l(state)
  return () => listeners.delete(l)
}

export function setSyncCompany(companyId: string | null) {
  activeCompany = companyId
  requestSync()
}

/** Kør synk lidt senere, så flere hurtige ændringer samles. */
export function requestSync(delay = 800) {
  if (timer) clearTimeout(timer)
  timer = setTimeout(() => void runSync(), delay)
}

export async function runSync() {
  if (state.running || !activeCompany) return
  emit({ pending: await db.outbox.count() })
  if (!navigator.onLine) return
  const { data } = await supabase.auth.getSession()
  if (!data.session) return

  emit({ running: true, error: null })
  try {
    await pushOutbox()
    await pullCases(activeCompany)
    emit({ lastSync: Date.now() })
  } catch (e) {
    emit({ error: e instanceof Error ? e.message : String(e) })
  } finally {
    emit({ running: false, pending: await db.outbox.count() })
  }
}

async function pushOutbox() {
  const items = await db.outbox.orderBy('seq').toArray()
  for (const item of items) {
    const res =
      item.op === 'upsert'
        ? await supabase.from(item.table).upsert(item.payload!)
        : await supabase.from(item.table).delete().eq('id', item.rowId)
    if (res.error) {
      await db.outbox.update(item.seq!, { lastError: res.error.message })
      const hint = /column|schema cache/i.test(res.error.message)
        ? ' Databasen mangler en opdatering: kør de nyeste filer i supabase/migrations i Supabase.'
        : ''
      throw new Error(`Kunne ikke sende ændring: ${res.error.message}.${hint}`)
    }
    await db.outbox.delete(item.seq!)
  }
}

async function pullCases(companyId: string) {
  const key = `lastPull:${companyId}`
  const since = (await getMeta<string>(key)) ?? '1970-01-01T00:00:00Z'

  const { data, error } = await supabase
    .from('cases')
    .select('*')
    .eq('company_id', companyId)
    .gt('updated_at', since)
    .order('updated_at')
  if (error) throw new Error(error.message)

  const pendingIds = new Set((await db.outbox.toArray()).map((o) => o.rowId))
  const rows = (data as Case[]).filter((r) => !pendingIds.has(r.id))
  if (rows.length) await db.cases.bulkPut(rows)
  const newest = data?.length ? (data[data.length - 1] as Case).updated_at : since
  await setMeta(key, newest)

  // Find sager slettet på serveren.
  const ids = await supabase.from('cases').select('id').eq('company_id', companyId)
  if (ids.error) throw new Error(ids.error.message)
  const serverIds = new Set(ids.data.map((r) => r.id as string))
  const localIds = await db.cases.where('company_id').equals(companyId).primaryKeys()
  const gone = localIds.filter((id) => !serverIds.has(id) && !pendingIds.has(id))
  if (gone.length) await db.cases.bulkDelete(gone)
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => requestSync(0))
  setInterval(() => requestSync(0), 60_000)
}
