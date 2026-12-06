import { useState } from 'react'
import { afloeb, bygningsnavn, erRettet, opvarmningsmiddel, retBygning, tag, vandforsyning, varme, withLitra, ydervaeg } from '../lib/bbr'
import { formatDate } from '../lib/format'
import { BYGNING_FORSLAG, type BbrBygning, type BbrData, type CaseBuilding, type RetFelt } from '../lib/types'

interface Props {
  bbr: BbrData | null | undefined
  loading: boolean
  error: string | null
  canFetch: boolean
  onFetch: () => void
  /** Hvad der blev udfyldt automatisk, sidst BBR blev hentet. */
  udfyldt?: string[]
  /** Sagens bygninger, så litra er den samme som under skader og i rapporten. */
  buildings?: CaseBuilding[]
  locked?: boolean
  onChange?: (bbr: BbrData) => void
  onAddEgen?: (navn: string) => void
}

const FELTER: { felt: RetFelt; label: string }[] = [
  { felt: 'byg026Opfoerelsesaar', label: 'Opført' },
  { felt: 'byg027OmTilbygningsaar', label: 'Ombygget' },
  { felt: 'byg038SamletBygningsareal', label: 'Samlet m²' },
  { felt: 'byg039BygningensSamledeBoligAreal', label: 'Bolig m²' },
  { felt: 'byg041BebyggetAreal', label: 'Bebygget m²' },
]

/** Bygningerne fra BBR med areal og opførelsesår, som kan rettes direkte i kortet. */
export function BbrCard({ bbr, loading, error, canFetch, onFetch, udfyldt, buildings = [], locked = false, onChange, onAddEgen }: Props) {
  const [adding, setAdding] = useState(false)
  const [navn, setNavn] = useState('')
  const rows = bbr ? withLitra(bbr.bygninger) : []
  const editable = Boolean(onChange) && !locked
  const litraOf = (b: BbrBygning & { litra: string }) => buildings.find((x) => x.bbr_bygning_id === b.id_lokalId)?.litra ?? b.litra

  const update = (id: string, fn: (b: BbrBygning) => BbrBygning) =>
    bbr && onChange?.({ ...bbr, bygninger: bbr.bygninger.map((b) => (b.id_lokalId === id ? fn(b) : b)) })
  const remove = (id: string) => bbr && onChange?.({ ...bbr, bygninger: bbr.bygninger.filter((b) => b.id_lokalId !== id) })

  function add() {
    if (!navn.trim()) return
    onAddEgen?.(navn.trim())
    setNavn('')
    setAdding(false)
  }

  return (
    <section className="card bbr-card">
      <div className="card-head">
        <h2>Bygninger</h2>
        {canFetch && (
          <button type="button" className="btn small" onClick={onFetch} disabled={loading}>
            {loading ? 'Henter…' : bbr ? 'Hent BBR igen' : 'Hent BBR'}
          </button>
        )}
      </div>
      {error && <p className="notice err">{error}</p>}
      {bbr?.advarsel && <p className="notice warn">{bbr.advarsel}</p>}
      {udfyldt && udfyldt.length > 0 && <p className="notice ok">Udfyldt fra BBR: {udfyldt.join(', ')}. Ret det, hvis noget ikke passer.</p>}
      {loading && !bbr && <p className="muted">Henter BBR …</p>}
      {!bbr && !loading && !error && (
        <p className="muted">
          {canFetch ? 'Vælg adressen fra listen, så hentes BBR automatisk.' : 'Vælg en adresse fra søgningen, så hentes bygninger, areal og opførelsesår fra BBR.'}
        </p>
      )}
      {bbr && rows.length === 0 && <p className="muted">BBR har ingen bygninger registreret på adressen.</p>}
      {rows.map((b) => {
        const info = [
          b.byg054AntalEtager ? `${b.byg054AntalEtager} etage${b.byg054AntalEtager > 1 ? 'r' : ''}` : '',
          tag(b.byg033Tagdaekningsmateriale) && `Tag: ${tag(b.byg033Tagdaekningsmateriale)}`,
          ydervaeg(b.byg032YdervaeggensMateriale) && `Ydervægge: ${ydervaeg(b.byg032YdervaeggensMateriale)}`,
          varme(b.byg056Varmeinstallation) && `Varme: ${varme(b.byg056Varmeinstallation)}${b.byg057Opvarmningsmiddel ? ` (${opvarmningsmiddel(b.byg057Opvarmningsmiddel).toLowerCase()})` : ''}`,
          vandforsyning(b.byg030Vandforsyning) && `Vand: ${vandforsyning(b.byg030Vandforsyning)}`,
          afloeb(b.byg031Afloebsforhold) && `Afløb: ${afloeb(b.byg031Afloebsforhold)}`,
        ].filter(Boolean)
        return (
          <div key={b.id_lokalId} className="bbr-byg">
            <div className="bbr-byg-head">
              <span className="litra">{litraOf(b)}</span>
              <strong>{bygningsnavn(b)}</strong>
              {b.egen && <span className="small muted">ikke i BBR</span>}
              <span className="spacer" />
              {b.egen && editable && (
                <button
                  type="button"
                  className="link small"
                  onClick={() => window.confirm(`Fjern areal og årstal for "${bygningsnavn(b)}"? Bygningen og dens skader bliver på sagen.`) && remove(b.id_lokalId)}
                >
                  Fjern
                </button>
              )}
            </div>
            <div className="bbr-felter">
              {FELTER.map(({ felt, label }) => {
                const v = b[felt]
                const rettet = erRettet(b, felt)
                const fra = b.fra_bbr?.[felt]
                return (
                  <label key={felt} className={rettet ? 'rettet' : ''}>
                    <span className="small">{label}</span>
                      <input
                        inputMode="numeric"
                        value={v ?? ''}
                        disabled={!editable}
                        onChange={(e) => {
                          const t = e.target.value.replace(/\D/g, '').slice(0, 6)
                          update(b.id_lokalId, (x) => retBygning(x, felt, t ? Number(t) : null))
                        }}
                        aria-label={`${label} for ${bygningsnavn(b)}`}
                      />
                    {rettet && (
                      <span className="small muted">
                        {editable ? (
                          <button
                            type="button"
                            className="link small"
                            title="Brug BBR's værdi igen"
                            onClick={() => update(b.id_lokalId, (x) => retBygning(x, felt, fra ?? null))}
                          >
                            BBR: {fra ?? 'tom'} ↺
                          </button>
                        ) : (
                          <>BBR: {fra ?? 'tom'}</>
                        )}
                      </span>
                    )}
                  </label>
                )
              })}
            </div>
            {info.length > 0 && <p className="small muted bbr-info">{info.join(' · ')}</p>}
          </div>
        )
      })}
      {editable && onAddEgen && (
        adding ? (
          <form
            className="row-gap"
            onSubmit={(e) => {
              e.preventDefault()
              add()
            }}
          >
            <input list="bbr-bygning-forslag" value={navn} onChange={(e) => setNavn(e.target.value)} placeholder="Fx Carport" autoFocus aria-label="Navn på bygningen" />
            <datalist id="bbr-bygning-forslag">
              {BYGNING_FORSLAG.map((x) => (
                <option key={x} value={x} />
              ))}
            </datalist>
            <button type="submit" className="btn primary small" disabled={!navn.trim()}>
              Tilføj
            </button>
            <button type="button" className="btn small" onClick={() => setAdding(false)}>
              Annullér
            </button>
          </form>
        ) : (
          <button type="button" className="link" onClick={() => setAdding(true)}>
            + Tilføj bygning, der mangler i BBR
          </button>
        )
      )}
      {bbr && bbr.bygninger.some((b) => !b.egen) && <p className="muted small">Hentet {formatDate(bbr.hentet)} fra BBR via Datafordeleren. Rettede tal står i rapporten.</p>}
    </section>
  )
}
