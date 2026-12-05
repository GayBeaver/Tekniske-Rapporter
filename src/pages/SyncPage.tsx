import { useEffect, useState } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db, type OutboxItem, type SyncTable } from '../lib/db'
import { discardOutboxItem, migrationHint, runSync, subscribeSync, type SyncState } from '../lib/sync'
import { formatBytes, requestPersistentStorage, storageInfo } from '../lib/storage'

const TABLE_LABEL: Record<SyncTable, [string, string]> = {
  cases: ['sag', 'sager'],
  case_buildings: ['bygning', 'bygninger'],
  case_rooms: ['rum', 'rum'],
  damages: ['skade', 'skader'],
  damage_photos: ['foto', 'fotos'],
  damage_texts: ['skadetekst', 'skadetekster'],
  hidden_standard_texts: ['skjult standardtekst', 'skjulte standardtekster'],
  phrase_texts: ['tekst', 'tekster'],
}

function describe(item: OutboxItem) {
  const p = item.payload ?? {}
  const what = TABLE_LABEL[item.table][0]
  const detail = (p.address_text ?? p.skade ?? p.navn ?? p.tekst ?? '') as string
  const verb = item.op === 'delete' ? 'Sletning af' : 'Ændring af'
  return `${verb} ${what}${detail ? `: ${detail.length > 70 ? detail.slice(0, 70) + '…' : detail}` : ''}`
}

/** Synkronisering: hvad venter på at blive sendt, hvad fejler, og hvor meget ligger på enheden. */
export function SyncPage() {
  const [sync, setSync] = useState<SyncState | null>(null)
  const [online, setOnline] = useState(navigator.onLine)
  const [store, setStore] = useState<Awaited<ReturnType<typeof storageInfo>> | null>(null)
  useEffect(() => {
    const unsub = subscribeSync(setSync)
    const on = () => setOnline(navigator.onLine)
    window.addEventListener('online', on)
    window.addEventListener('offline', on)
    void storageInfo().then(setStore)
    return () => {
      unsub()
      window.removeEventListener('online', on)
      window.removeEventListener('offline', on)
    }
  }, [])

  const outbox = useLiveQuery(async () => {
    const items = await db.outbox.orderBy('seq').toArray()
    const photoIds = items.filter((i) => i.table === 'damage_photos' && i.op === 'upsert').map((i) => i.rowId)
    const blobs = await db.photo_blobs.bulkGet(photoIds)
    const photoBytes = blobs.reduce((sum, b) => sum + (b && !b.uploaded ? b.blob.size : 0), 0)
    return { items, photoBytes }
  }, [])

  if (!outbox || !sync) return <p className="muted">Indlæser…</p>
  const counts = new Map<SyncTable, number>()
  for (const i of outbox.items) counts.set(i.table, (counts.get(i.table) ?? 0) + 1)
  const errors = outbox.items.filter((i) => i.lastError)
  const pct = sync.progress && sync.progress.total ? Math.round((sync.progress.done / sync.progress.total) * 100) : 0

  let headline = 'Alt er sendt til serveren.'
  if (!online) headline = outbox.items.length ? 'Du er offline. Ændringerne sendes, når der er net igen.' : 'Du er offline. Der er intet, der venter.'
  else if (sync.running) headline = 'Sender ændringer…'
  else if (outbox.items.length) headline = `${outbox.items.length} ændring${outbox.items.length > 1 ? 'er' : ''} venter på at blive sendt.`

  return (
    <div className="sync-page">
      <div className="page-head">
        <div>
          <h1>Synkronisering</h1>
          <p className="muted small" style={{ margin: 0 }}>
            {sync.lastSync ? `Sidst synkroniseret kl. ${new Date(sync.lastSync).toLocaleTimeString('da-DK', { hour: '2-digit', minute: '2-digit' })}` : 'Ikke synkroniseret endnu i denne session'}
          </p>
        </div>
        <button type="button" className="btn primary big" disabled={!online || sync.running} onClick={() => void runSync({ full: true })}>
          Synkronisér nu
        </button>
      </div>

      <section className="card">
        <h2>{headline}</h2>
        {sync.running && sync.progress && (
          <>
            <div className="sync-progress" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
              <span style={{ width: `${pct}%` }} />
            </div>
            <p className="muted small">
              {sync.progress.done} af {sync.progress.total} sendt{sync.progress.photo ? ' · sender foto' : ''}
            </p>
          </>
        )}
        {outbox.items.length > 0 && (
          <ul className="sync-counts">
            {[...counts].map(([t, n]) => (
              <li key={t}>
                {n} {TABLE_LABEL[t][n > 1 ? 1 : 0]}
                {t === 'damage_photos' && outbox.photoBytes > 0 ? ` (${formatBytes(outbox.photoBytes)})` : ''}
              </li>
            ))}
          </ul>
        )}
        {sync.error && !errors.length && <p className="notice err" style={{ marginTop: '0.75rem' }}>{sync.error}</p>}
      </section>

      {errors.length > 0 && (
        <section className="card">
          <h2>Fejl ({errors.length})</h2>
          <p className="muted small">
            Disse ændringer blev afvist af serveren. De prøves igen ved næste synkronisering, og de andre ændringer sendes stadig. Bliver en ændring ved med at fejle, kan du kassere den.
          </p>
          <ul className="sync-errors">
            {errors.map((i) => (
              <li key={i.seq}>
                <div className="what">
                  <strong>{describe(i)}</strong>
                  <div className="why">
                    {i.lastError}
                    {migrationHint(i.lastError!)}
                  </div>
                </div>
                <button
                  type="button"
                  className="btn small danger"
                  onClick={() =>
                    window.confirm('Kassér ændringen? Den bliver ikke sendt til serveren, og kan ikke hentes tilbage.') && void discardOutboxItem(i.seq!)
                  }
                >
                  Kassér
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="card">
        <h2>Lager på enheden</h2>
        {store?.persisted ? (
          <p className="ok-text" style={{ margin: 0 }}>
            ✓ Fast lager er slået til. Browseren sletter ikke data, der ikke er sendt.
          </p>
        ) : (
          <>
            <p style={{ marginTop: 0 }}>
              Fast lager er ikke slået til. Browseren kan i sjældne tilfælde rydde data, der ikke er sendt endnu, fx når enheden mangler plads. Læg appen på
              hjemmeskærmen (iPad: Del → Føj til hjemmeskærm), så får den normalt fast lager.
            </p>
            <button type="button" className="btn" onClick={() => void requestPersistentStorage().then(() => storageInfo().then(setStore))}>
              Bed om fast lager
            </button>
          </>
        )}
        {store?.usage != null && (
          <p className="muted small" style={{ marginBottom: 0 }}>
            Appen bruger {formatBytes(store.usage)}
            {store.quota ? ` af ${formatBytes(store.quota)}` : ''}.
          </p>
        )}
      </section>
    </div>
  )
}
