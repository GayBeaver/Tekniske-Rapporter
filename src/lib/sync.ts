import { db, getMeta, setMeta, type OutboxItem, type SyncTable } from './db'
import { supabase } from './supabase'

/**
 * Synkronisering:
 * 1. Send udbakken (lokale ændringer) til Supabase i rækkefølge.
 * 2. Hent sager, bygninger, rum, skader, fotos og egne skadestekster for det aktive firma, der er ændret siden sidst.
 * 3. Fjern lokale rækker, der er slettet på serveren (medmindre de har lokale ændringer).
 * Fotos: billedfilen sendes til Supabase Storage lige før foto-rækken.
 * Konflikter: seneste gemte version vinder. Planen er at låse en sag til én fagperson ad gangen.
 * Fejler én ændring, sendes resten alligevel; den fejlende prøves igen næste gang og vises på siden Synkronisering.
 * Tjek for slettede rækker (som henter alle id'er) køres kun hvert 10. minut eller ved "Synkronisér nu", for at spare data.
 */

type Listener = (s: SyncState) => void
export interface SyncState {
  running: boolean
  lastSync: number | null
  pending: number
  error: string | null
  /** Antal ændringer der fejlede i seneste forsøg */
  failed: number
  /** Fremdrift mens udbakken sendes */
  progress: { done: number; total: number; photo: boolean } | null
}

let state: SyncState = { running: false, lastSync: null, pending: 0, error: null, failed: 0, progress: null }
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

const ID_CHECK_EVERY = 10 * 60_000
const lastIdCheck = new Map<string, number>()

/** full: tjek også for rækker slettet på serveren, uanset hvornår det sidst blev gjort. */
export async function runSync(opts: { full?: boolean } = {}) {
  if (state.running || !activeCompany) return
  emit({ pending: await db.outbox.count() })
  if (!navigator.onLine) return
  const { data } = await supabase.auth.getSession()
  if (!data.session) return

  emit({ running: true, error: null })
  try {
    const failed = await pushOutbox()
    emit({ failed })
    for (const t of PULL_TABLES) await pullTable(t, activeCompany, Boolean(opts.full))
    if (failed) throw new Error(`${failed} ændring${failed > 1 ? 'er' : ''} kunne ikke sendes. Se siden Synkronisering.`)
    emit({ lastSync: Date.now() })
  } catch (e) {
    emit({ error: e instanceof Error ? e.message : String(e) })
  } finally {
    emit({ running: false, progress: null, pending: await db.outbox.count() })
  }
}

/** Fjern én ændring fra udbakken, fx hvis den bliver ved med at fejle. Ændringen når aldrig serveren. */
export async function discardOutboxItem(seq: number) {
  await db.outbox.delete(seq)
  emit({ pending: await db.outbox.count() })
}

const PULL_TABLES: SyncTable[] = ['cases', 'case_buildings', 'case_rooms', 'damages', 'damage_photos', 'damage_texts', 'hidden_standard_texts', 'phrase_texts']
export const FOTO_BUCKET = 'fotos'

export function migrationHint(err: string) {
  return /column|schema cache|relation|bucket/i.test(err)
    ? ' Databasen mangler en opdatering: kør de nyeste filer i supabase/migrations i Supabase.'
    : ''
}

/** Send udbakken. Returnerer antallet af ændringer, der fejlede. */
async function pushOutbox() {
  const items = await db.outbox.orderBy('seq').toArray()
  let failed = 0
  let done = 0
  for (const item of items) {
    emit({ progress: { done, total: items.length, photo: item.table === 'damage_photos' && item.op === 'upsert' } })
    let err: string | null
    try {
      err = await pushItem(item)
    } catch (e) {
      err = e instanceof Error ? e.message : String(e)
    }
    if (err) {
      // Mistet net midt i: stop og prøv igen senere i stedet for at markere alt som fejl.
      if (!navigator.onLine || /failed to fetch|network|load failed/i.test(err)) throw new Error('Forbindelsen blev afbrudt. Prøver igen senere.')
      await db.outbox.update(item.seq!, { lastError: err })
      failed++
    } else {
      await db.outbox.delete(item.seq!)
    }
    done++
  }
  return failed
}

async function pushItem(item: OutboxItem): Promise<string | null> {
  if (item.op === 'upsert') {
    if (item.table === 'damage_photos') {
      const local = await db.photo_blobs.get(item.rowId)
      if (local && !local.uploaded) {
        const path = item.payload!.storage_path as string
        const up = await supabase.storage
          .from(FOTO_BUCKET)
          .upload(path, local.blob, { upsert: true, contentType: local.blob.type || 'image/jpeg' })
        if (up.error) return up.error.message
        await db.photo_blobs.update(item.rowId, { uploaded: true })
      }
    }
    const res = await supabase.from(item.table).upsert(item.payload!)
    return res.error?.message ?? null
  }
  const res = await supabase.from(item.table).delete().eq('id', item.rowId)
  if (res.error) return res.error.message
  if (item.table === 'damage_photos' && item.payload?.storage_path) {
    // Fejl her ignoreres: en efterladt fil skader ikke, og rækken er væk.
    await supabase.storage.from(FOTO_BUCKET).remove([item.payload.storage_path as string])
  }
  return null
}

interface Row {
  id: string
  updated_at: string
}

async function pullTable(table: SyncTable, companyId: string, full: boolean) {
  const key = `lastPull:${table}:${companyId}`
  // Sager brugte tidligere nøglen uden tabelnavn.
  const since =
    (await getMeta<string>(key)) ??
    (table === 'cases' ? await getMeta<string>(`lastPull:${companyId}`) : undefined) ??
    '1970-01-01T00:00:00Z'
  const local = db.table<Row, string>(table)

  const { data, error } = await supabase
    .from(table)
    .select('*')
    .eq('company_id', companyId)
    .gt('updated_at', since)
    .order('updated_at')
  if (error) throw new Error(`${error.message}.${migrationHint(error.message)}`)

  const pendingIds = new Set((await db.outbox.toArray()).map((o) => o.rowId))
  const rows = (data as Row[]).filter((r) => !pendingIds.has(r.id))
  if (rows.length) await local.bulkPut(rows)
  const newest = data?.length ? (data[data.length - 1] as Row).updated_at : since
  await setMeta(key, newest)

  // Find rækker slettet på serveren (henter alle id'er, så det sker sjældnere).
  const checkKey = `${table}:${companyId}`
  if (!full && Date.now() - (lastIdCheck.get(checkKey) ?? 0) < ID_CHECK_EVERY) return
  lastIdCheck.set(checkKey, Date.now())
  const ids = await supabase.from(table).select('id').eq('company_id', companyId)
  if (ids.error) throw new Error(ids.error.message)
  const serverIds = new Set(ids.data.map((r) => r.id as string))
  const localIds = (await local.where('company_id').equals(companyId).primaryKeys()) as string[]
  const gone = localIds.filter((id) => !serverIds.has(id) && !pendingIds.has(id))
  if (gone.length) {
    await local.bulkDelete(gone)
    if (table === 'damage_photos') await db.photo_blobs.bulkDelete(gone)
  }
}

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => requestSync(0))
  setInterval(() => requestSync(0), 60_000)
}
