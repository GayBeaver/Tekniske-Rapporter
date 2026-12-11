import { useEffect, useMemo, useState, type ChangeEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import QRCode from 'qrcode'
import { useAuth } from '../auth/AuthProvider'
import { CaseSteps } from '../components/CaseSteps'
import { db } from '../lib/db'
import { damageNumbers, sortedBuildings, sortedRooms } from '../lib/damages'
import { formatDate } from '../lib/format'
import { manglerIndhold } from '../lib/rapport'
import { supabase } from '../lib/supabase'
import { usePhotoUrls } from '../lib/usePhotoUrls'
import { fetchPublicReport, GYLDIG_MAANEDER, newLink, publish, publicUrl, setStatus, uploadForside, type PublicReport, type PublishProgress } from '../lib/visuel'
import { VURDERING_LABEL, type Damage } from '../lib/types'
import { forsidePath, VISUEL_BUCKET, type VisuelIndstillinger } from '../visuel/types'
import { VurderingIkon } from '../components/VurderingIkon'
import { erImporteret } from '../lib/pdfImport'

/**
 * Publicering af den visuelle rapport: vælg forsidefoto og hvilke fotos køberen ser,
 * publicér, del linket (kopiér, QR-kode) og træk det tilbage igen.
 */
export function VisuelPage() {
  const { id: caseId } = useParams()
  const navigate = useNavigate()
  const { activeCompany } = useAuth()
  const online = useOnline()

  const data = useLiveQuery(async () => {
    if (!caseId) return null
    const c = await db.cases.get(caseId)
    if (!c) return null
    const [buildings, rooms, damages, photos] = await Promise.all([
      db.case_buildings.where('case_id').equals(caseId).toArray(),
      db.case_rooms.where('case_id').equals(caseId).toArray(),
      db.damages.where('case_id').equals(caseId).toArray(),
      db.damage_photos.where('case_id').equals(caseId).toArray(),
    ])
    return { c, buildings: sortedBuildings(buildings), rooms: sortedRooms(rooms), damages, photos: photos.sort((a, b) => a.sort - b.sort) }
  }, [caseId])
  const photoUrls = usePhotoUrls(data?.photos)

  const [report, setReport] = useState<PublicReport | null | undefined>(undefined)
  const [ind, setInd] = useState<VisuelIndstillinger>({ forside: null, skjulte: [] })
  const [dirty, setDirty] = useState(false)
  const [busy, setBusy] = useState(false)
  const [progress, setProgress] = useState<PublishProgress | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [forsideUrl, setForsideUrl] = useState<string | null>(null)

  useEffect(() => {
    if (!caseId || !online) return
    fetchPublicReport(caseId).then(
      (r) => {
        setReport(r)
        if (r) setInd({ forside: r.indstillinger.forside ?? null, skjulte: r.indstillinger.skjulte ?? [] })
      },
      (e: Error) => {
        setReport(null)
        setError(e.message)
      },
    )
  }, [caseId, online])

  // Vis det uploadede forsidefoto, hvis der er et.
  useEffect(() => {
    if (ind.forside !== 'upload' || forsideUrl || !activeCompany || !caseId || !online) return
    void supabase.storage
      .from(VISUEL_BUCKET)
      .createSignedUrl(forsidePath(activeCompany.id, caseId), 600)
      .then(({ data }) => data?.signedUrl && setForsideUrl(data.signedUrl))
  }, [ind.forside, forsideUrl, activeCompany, caseId, online])

  const url = report ? publicUrl(report.kode) : null
  useEffect(() => {
    setQr(null)
    if (url) void QRCode.toDataURL(url, { margin: 1, width: 600, color: { dark: '#2a2521', light: '#ffffff' } }).then(setQr)
  }, [url])

  const numbers = useMemo(() => (data ? damageNumbers(data.buildings, data.rooms, data.damages) : new Map<string, number>()), [data])

  if (data === undefined) return <p className="muted">Indlæser…</p>
  if (!data || !activeCompany) return <p>Sagen findes ikke.</p>
  const { c, buildings, damages, photos } = data
  const imp = erImporteret(c)
  // En sag fra en færdig rapport (PDF) har sit indhold fra PDF'en, så der mangler ikke noget.
  const mangler = imp ? [] : manglerIndhold(c.rapport, buildings, c.house_type)
  const skjulte = new Set(ind.skjulte ?? [])
  const synlige = photos.filter((p) => !skjulte.has(p.id))
  const aktiv = report?.status === 'aktiv' && (!report.udloeber || new Date(report.udloeber) > new Date())
  const sorted = [...damages].sort((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0))

  function change(next: VisuelIndstillinger) {
    setInd(next)
    setDirty(true)
    setInfo(null)
  }
  function toggleFoto(id: string) {
    const s = new Set(ind.skjulte ?? [])
    if (s.has(id)) s.delete(id)
    else s.add(id)
    change({ ...ind, skjulte: [...s], forside: ind.forside === id && s.has(id) ? null : ind.forside })
  }

  async function run(fn: () => Promise<void>) {
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      await fn()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
      setProgress(null)
    }
  }

  const onPublish = () =>
    run(async () => {
      const r = await publish(c.id, activeCompany, ind, report ?? null, setProgress)
      setReport(r)
      setDirty(false)
      setInfo(report ? 'Den visuelle rapport er opdateret. Linket er det samme som før.' : 'Den visuelle rapport er publiceret. Kopiér linket og send det til sælger eller mægler.')
    })

  const onUpload = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0]
    e.target.value = ''
    if (!file) return
    void run(async () => {
      await uploadForside(activeCompany.id, c.id, file)
      setForsideUrl(URL.createObjectURL(file))
      change({ ...ind, forside: 'upload' })
    })
  }

  const onCopy = async () => {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setInfo('Linket er kopieret.')
    } catch {
      window.prompt('Kopiér linket:', url)
    }
  }

  const onRevoke = () => {
    if (!report || !window.confirm('Træk den visuelle rapport tilbage? Linket holder op med at virke med det samme. Du kan publicere igen senere.')) return
    void run(async () => {
      setReport(await setStatus(report, 'tilbagekaldt'))
      setInfo('Linket virker ikke længere.')
    })
  }

  const onNewLink = () => {
    if (!report || !window.confirm('Lav et nyt link? Det gamle link holder op med at virke, og du skal sende det nye til alle, der skal se rapporten.')) return
    void run(async () => {
      setReport(await newLink(report))
      setInfo('Der er lavet et nyt link. Det gamle virker ikke længere.')
    })
  }

  return (
    <>
      <CaseSteps caseId={c.id} current="visuel" />
    <div className="visuel-page">
      <div className="page-head">
        <button type="button" className="btn big" onClick={() => navigate(imp ? `/sager/${c.id}/skader` : `/sager/${c.id}`)}>
          {imp ? 'Tilbage til fotos' : 'Tilbage til sagen'}
        </button>
        <div>
          <h1>Visuel rapport</h1>
          <p className="muted" style={{ margin: 0 }}>
            {c.address_text}
          </p>
        </div>
      </div>

      {!online && <p className="notice warn">Der skal være net for at publicere og se status for den visuelle rapport.</p>}
      {error && <p className="notice err">{error}</p>}
      {info && <p className="notice ok">{info}</p>}

      <section className="card">
        <div className="card-head">
          <h2>Link til køber og mægler</h2>
          {report && <span className={`status-pill ${aktiv ? 'ok' : 'warn'}`}>{aktiv ? 'Aktiv' : report.status === 'tilbagekaldt' ? 'Trukket tilbage' : 'Udløbet'}</span>}
        </div>
        {report === undefined && online && <p className="muted">Henter status…</p>}
        {report === null && (
          <p className="muted">
            Ikke publiceret endnu. Når du publicerer, laves et link, som alle med linket kan åbne uden at logge ind. Ejerens navn og sælgeroplysningerne kommer ikke med.
          </p>
        )}
        {report && (
          <>
            <div className="visuel-link">
              <input readOnly value={url ?? ''} onFocus={(e) => e.target.select()} aria-label="Link til den visuelle rapport" disabled={!aktiv} />
              <button type="button" className="btn" onClick={() => void onCopy()} disabled={!aktiv}>
                Kopiér
              </button>
              <a className="btn" href={url ?? '#'} target="_blank" rel="noreferrer" aria-disabled={!aktiv}>
                Åbn
              </a>
            </div>
            <p className="muted small">
              Publiceret {formatDate(report.publiceret_at)}
              {report.udloeber ? ` · virker til ${formatDate(report.udloeber)}` : ''} · {report.visninger} visning{report.visninger === 1 ? '' : 'er'}
              {report.sidst_vist ? ` (senest ${formatDate(report.sidst_vist)})` : ''}
            </p>
            {aktiv && qr && (
              <div className="visuel-qr">
                <img src={qr} alt="QR-kode til den visuelle rapport" />
                <div>
                  <p className="small">QR-koden kan sættes i salgsopstillingen eller vises til køberen ved fremvisning.</p>
                  <a className="btn small" href={qr} download={`visuel-rapport-${(c.address_text ?? 'sag').replace(/[^\wæøåÆØÅ-]+/g, '-')}.png`}>
                    Hent QR-kode
                  </a>
                </div>
              </div>
            )}
          </>
        )}
        <div className="row-gap" style={{ marginTop: '0.75rem' }}>
          <button type="button" className="btn primary big" onClick={() => void onPublish()} disabled={busy || !online}>
            {progress ? `Sender fotos ${progress.done}/${progress.total}…` : busy ? 'Arbejder…' : report ? (aktiv ? 'Opdatér visuel rapport' : 'Publicér igen') : 'Publicér visuel rapport'}
          </button>
          {report && aktiv && (
            <button type="button" className="btn danger" onClick={onRevoke} disabled={busy}>
              Træk tilbage
            </button>
          )}
          {report && (
            <button type="button" className="btn" onClick={onNewLink} disabled={busy || !online}>
              Lav nyt link
            </button>
          )}
        </div>
        {dirty && report && aktiv && <p className="notice warn small" style={{ marginTop: '0.75rem' }}>Du har ændret valg. Køberen ser først ændringerne, når du trykker "Opdatér visuel rapport".</p>}
        <p className="muted small" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
          Køberen ser rapporten, som den var, da du sidst publicerede. Retter du i sagen bagefter, så tryk "Opdatér". Linket virker i {GYLDIG_MAANEDER} måneder fra seneste publicering.
          {c.status !== 'indberettet' && !imp && ' Indtil sagen er indberettet, står der "Udkast" på siden.'}
        </p>
        {mangler.length > 0 && (
          <p className="notice warn small" style={{ marginTop: '0.75rem', marginBottom: 0 }}>
            Rapporten mangler stadig: {mangler.map((m) => m.titel.toLowerCase()).join(', ')}.
          </p>
        )}
      </section>

      <section className="card">
        <h2>Forsidefoto</h2>
        <p className="muted small">Billedet øverst på køberens side. Brug fx et foto af husets facade.</p>
        <div className="visuel-cover-row">
          <div className="visuel-cover-preview">
            {ind.forside === 'upload' && forsideUrl ? (
              <img src={forsideUrl} alt="" />
            ) : ind.forside && photoUrls[ind.forside] ? (
              <img src={photoUrls[ind.forside]!} alt="" />
            ) : (
              <span className="muted small">Intet forsidefoto</span>
            )}
          </div>
          <div className="row-gap">
            <label className="btn">
              Tag eller vælg foto
              <input type="file" accept="image/*" capture="environment" onChange={onUpload} hidden disabled={busy || !online} />
            </label>
            {ind.forside && (
              <button type="button" className="btn" onClick={() => change({ ...ind, forside: null })}>
                Fjern
              </button>
            )}
          </div>
        </div>
        {synlige.length > 0 && <p className="small" style={{ marginBottom: '0.4rem' }}>Eller vælg et af skadefotoene:</p>}
        <div className="visuel-thumbs">
          {synlige.map((p) => (
            <button key={p.id} type="button" className={`visuel-thumb ${ind.forside === p.id ? 'on' : ''}`} onClick={() => change({ ...ind, forside: p.id })} aria-pressed={ind.forside === p.id}>
              {photoUrls[p.id] ? <img src={photoUrls[p.id]!} alt="" /> : <span className="muted small">…</span>}
            </button>
          ))}
        </div>
      </section>

      <section className="card">
        <h2>Fotos køberen ser</h2>
        <p className="muted small">
          Alle fotos vises som udgangspunkt. Fjern markeringen ved fotos, der ikke skal med i den visuelle udgave, fx fordi de viser personlige ting. PDF-rapporten
          påvirkes ikke. {synlige.length} af {photos.length} fotos vises.
        </p>
        {sorted.filter((d) => photos.some((p) => p.damage_id === d.id)).length === 0 && <p className="muted">Der er ingen fotos på skaderne endnu.</p>}
        {sorted.map((d) => (
          <FotoGruppe key={d.id} d={d} nr={numbers.get(d.id)} photos={photos.filter((p) => p.damage_id === d.id)} urls={photoUrls} skjulte={skjulte} toggle={toggleFoto} />
        ))}
      </section>
    </div>
    </>
  )
}

function FotoGruppe({
  d,
  nr,
  photos,
  urls,
  skjulte,
  toggle,
}: {
  d: Damage
  nr: number | undefined
  photos: { id: string; tekst: string | null }[]
  urls: Record<string, string | null>
  skjulte: Set<string>
  toggle: (id: string) => void
}) {
  if (!photos.length) return null
  return (
    <div className="visuel-group">
      <div className="visuel-group-head">
        <span className={`v-badge v-${d.vurdering}`}>
          <VurderingIkon v={d.vurdering} title={false} />
          {VURDERING_LABEL[d.vurdering]}
        </span>
        <strong>Nr. {nr}</strong>
        <span className="muted small visuel-ellipsis">{d.skade}</span>
      </div>
      <div className="visuel-thumbs">
        {photos.map((p) => {
          const vis = !skjulte.has(p.id)
          return (
            <label key={p.id} className={`visuel-thumb check ${vis ? 'on' : 'off'}`}>
              {urls[p.id] ? <img src={urls[p.id]!} alt={p.tekst ?? ''} /> : <span className="muted small">…</span>}
              <span className="visuel-check">
                <input type="checkbox" checked={vis} onChange={() => toggle(p.id)} /> Vis
              </span>
            </label>
          )
        })}
      </div>
    </div>
  )
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
