import { useRef, useState, type DragEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthProvider'
import { VurderingIkon } from '../components/VurderingIkon'
import { formatDate } from '../lib/format'
import { findEksisterende, IkkeEnRapport, laesRapport, opretSagFraRapport, type ImportResultat } from '../lib/pdfImport'
import { BYGNINGSDEL_LABEL, REPORT_LABEL, VURDERING_LABEL, type Case, type Vurdering } from '../lib/types'

/**
 * Lav en visuel rapport ud fra en færdig tilstandsrapport eller byggeteknisk rapport (PDF, fx fra Husweb).
 * PDF'en læses i browseren. Bagefter oprettes en sag med skaderne, så der kan tages fotos og publiceres et link.
 */
export function ImportPage() {
  const { activeCompany, session } = useAuth()
  const navigate = useNavigate()
  const input = useRef<HTMLInputElement>(null)
  const [fil, setFil] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [res, setRes] = useState<ImportResultat | null>(null)
  const [findes, setFindes] = useState<Case | null>(null)
  const [over, setOver] = useState(false)

  async function laes(file: File | undefined) {
    if (!file || !activeCompany) return
    setBusy(true)
    setError(null)
    setRes(null)
    setFindes(null)
    setFil(file.name)
    try {
      const r = await laesRapport(file)
      setRes(r)
      setFindes((await findEksisterende(activeCompany.id, r.lobenummer)) ?? null)
    } catch (e) {
      setError(e instanceof IkkeEnRapport ? e.message : `Rapporten kunne ikke læses: ${e instanceof Error ? e.message : String(e)}`)
    } finally {
      setBusy(false)
    }
  }

  async function opret() {
    if (!res || !activeCompany || !fil) return
    setBusy(true)
    setError(null)
    try {
      const c = await opretSagFraRapport(res, { fil, companyId: activeCompany.id, userId: session?.user.id ?? null })
      navigate(`/sager/${c.id}/skader`, { replace: true })
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
      setBusy(false)
    }
  }

  function onDrop(e: DragEvent) {
    e.preventDefault()
    setOver(false)
    void laes(e.dataTransfer.files?.[0])
  }

  const antal = (v: Vurdering) => res?.skader.filter((s) => (s.vurdering ?? 'mulig') === v).length ?? 0

  return (
    <div className="import-page">
      <div className="page-head">
        <div>
          <h1>Visuel rapport fra PDF</h1>
          <p className="muted" style={{ margin: 0 }}>
            Har du allerede lavet rapporten, fx i Husweb? Upload PDF'en, tag fotos til skaderne, og send køberen et link.
          </p>
        </div>
        <Link to="/" className="btn big">
          Annuller
        </Link>
      </div>

      {!res && (
        <label
          className={`import-drop card ${over ? 'over' : ''} ${busy ? 'busy' : ''}`}
          onDragOver={(e) => {
            e.preventDefault()
            setOver(true)
          }}
          onDragLeave={() => setOver(false)}
          onDrop={onDrop}
        >
          <input ref={input} type="file" accept="application/pdf,.pdf" hidden disabled={busy} onChange={(e) => void laes(e.target.files?.[0]).then(() => (e.target.value = ''))} />
          <span className="import-drop-icon" aria-hidden="true">
            📄
          </span>
          {busy ? (
            <strong>Læser {fil}…</strong>
          ) : (
            <>
              <strong>Vælg tilstandsrapport eller byggeteknisk rapport (PDF)</strong>
              <span className="muted small">eller træk filen herind</span>
              <span className="btn primary big">Vælg PDF</span>
            </>
          )}
          <span className="muted small">PDF'en læses her på enheden. Den sendes ikke videre og gemmes ikke i appen.</span>
        </label>
      )}

      {error && <p className="notice err">{error}</p>}

      {res && (
        <>
          <section className="card import-preview">
            <div className="card-head">
              <div>
                <span className={`type-tag type-${res.type}`}>{REPORT_LABEL[res.type]}</span>
                <h2 style={{ margin: '0.35rem 0 0' }}>
                  {res.adresse}
                  {res.postnr ? `, ${res.postnr} ${res.by ?? ''}` : ''}
                </h2>
                <p className="muted small" style={{ margin: 0 }}>
                  {[res.lobenummer && `Løbenr. ${res.lobenummer}`, res.besigtiget && `Besigtiget ${formatDate(res.besigtiget)}`, res.fagperson.navn, res.fagperson.firma].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button type="button" className="btn" onClick={() => (setRes(null), setFindes(null), setFil(null))} disabled={busy}>
                Vælg en anden fil
              </button>
            </div>

            <div className="v-summary" style={{ margin: '0.75rem 0' }}>
              {(Object.keys(VURDERING_LABEL) as Vurdering[]).map((v) => (
                <span key={v} className={`v-badge v-${v}`}>
                  <VurderingIkon v={v} title={false} />
                  {VURDERING_LABEL[v]}: {antal(v)}
                </span>
              ))}
            </div>
            <p className="small" style={{ margin: 0 }}>
              <strong>{res.skader.length} skader</strong> i {res.bygninger.length} bygning{res.bygninger.length === 1 ? '' : 'er'}:{' '}
              {res.bygninger.map((b) => [b.litra, b.navn].filter(Boolean).join(' ')).join(', ')}. Desuden {res.bemaerkninger.length} bemærkninger
              {res.hustype ? ', hustypebeskrivelse' : ''}
              {res.tag_levetid.length ? ', tagets restlevetid' : ''} og materialer.
            </p>
          </section>

          {res.advarsler.length > 0 && (
            <div className="notice warn">
              {res.advarsler.map((a) => (
                <p key={a} style={{ margin: '0.2rem 0' }}>
                  {a}
                </p>
              ))}
            </div>
          )}

          {findes && (
            <div className="notice warn">
              <p style={{ marginTop: 0 }}>
                Der findes allerede en sag med løbenummer {findes.lobenummer}. Vil du hellere fortsætte på den?
              </p>
              <Link to={`/sager/${findes.id}/skader`} className="btn">
                Åbn den eksisterende sag
              </Link>
            </div>
          )}

          <div className="row-gap import-actions">
            <button type="button" className="btn primary big" onClick={() => void opret()} disabled={busy || !activeCompany}>
              {busy ? 'Opretter…' : findes ? 'Opret alligevel og tag fotos' : 'Opret og tag fotos'}
            </button>
            <span className="muted small">Bagefter tager du et oversigtsfoto og et nærfoto til hver skade og publicerer linket.</span>
          </div>

          <section className="card">
            <h2>Skaderne</h2>
            <ol className="import-skader">
              {res.skader.map((s) => {
                const v = s.vurdering ?? 'mulig'
                const b = res.bygninger[s.bygning]
                return (
                  <li key={s.nr}>
                    <span className="dmg-nr">{s.nr}</span>
                    <span className={`v-badge v-${v}`}>
                      <VurderingIkon v={v} title={false} />
                      {VURDERING_LABEL[v]}
                    </span>
                    <span>
                      <span className="muted small">
                        {b?.navn} · {s.placering === 'udvendig' ? (s.bygningsdel ? BYGNINGSDEL_LABEL[s.bygningsdel] : s.sted) : [s.etage, s.rum].filter(Boolean).join(' – ')}
                      </span>
                      <br />
                      {s.skade}
                    </span>
                  </li>
                )
              })}
            </ol>
          </section>
        </>
      )}
    </div>
  )
}
