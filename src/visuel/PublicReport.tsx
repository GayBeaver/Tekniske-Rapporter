import { useCallback, useEffect, useMemo, useState } from 'react'
import { REPORT_LABEL, VURDERING_LABEL, type Vurdering } from '../lib/types'
import { VURDERING_FORKLARING } from '../lib/reportTexts'
import { formatDate } from '../lib/format'
import type { VisuelSkade, VisuelSnapshot, VisuelSvar } from './types'
import { MarkedImage } from './Marker'
import { ZoomViewer, type ZoomItem } from './ZoomViewer'
import './visuel.css'
import { VurderingIkon } from '../components/VurderingIkon'

/**
 * Køberens side: /r/<kode>. Kræver ikke login og bruger hverken den lokale database eller synk.
 * Navigationen ligger i adressens #, så et link til én skade (#skade-12) kan deles.
 */

const VURDERINGER: Vurdering[] = ['kritisk', 'alvorlig', 'mindre_alvorlig', 'mulig']
type Fane = 'overblik' | 'skader' | 'bygninger' | 'om'
type Fotos = VisuelSvar['fotos']

async function hent(kode: string): Promise<VisuelSvar> {
  const url = import.meta.env.VITE_SUPABASE_URL as string
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string
  const res = await fetch(`${url}/functions/v1/visuel`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: key, Authorization: `Bearer ${key}` },
    body: JSON.stringify({ kode }),
  })
  const body = await res.json().catch(() => ({}))
  if (!res.ok) throw new Error(body.error || 'Rapporten kunne ikke hentes. Prøv igen om lidt.')
  return body as VisuelSvar
}

function useHash() {
  const [hash, setHash] = useState(() => window.location.hash.slice(1))
  useEffect(() => {
    const on = () => setHash(window.location.hash.slice(1))
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  const go = useCallback((h: string) => {
    if (h === window.location.hash.slice(1)) return
    window.location.hash = h
  }, [])
  return [hash, go] as const
}

export function PublicReport({ kode }: { kode: string }) {
  const [svar, setSvar] = useState<VisuelSvar | null>(null)
  const [fejl, setFejl] = useState<string | null>(null)

  useEffect(() => {
    // Siden skal ikke kunne findes via søgemaskiner.
    const meta = document.createElement('meta')
    meta.name = 'robots'
    meta.content = 'noindex, nofollow'
    document.head.appendChild(meta)
    hent(kode).then(setSvar, (e: Error) => setFejl(e.message))
    return () => meta.remove()
  }, [kode])

  useEffect(() => {
    if (svar) document.title = `${svar.snapshot.rapport.adresse} – visuel ${REPORT_LABEL[svar.snapshot.rapport.type].toLowerCase()}`
  }, [svar])

  if (fejl)
    return (
      <div className="vr vr-center">
        <div className="vr-msg">
          <h1>Rapporten kan ikke vises</h1>
          <p>{fejl}</p>
          <p className="vr-muted">Kontakt den, der har sendt dig linket, for at få et nyt.</p>
        </div>
      </div>
    )
  if (!svar)
    return (
      <div className="vr vr-center">
        <div className="vr-spinner" aria-label="Henter rapporten" />
      </div>
    )
  return <Rapport s={svar.snapshot} fotos={svar.fotos} udloeber={svar.udloeber} />
}

function Rapport({ s, fotos, udloeber }: { s: VisuelSnapshot; fotos: Fotos; udloeber: string | null }) {
  const [hash, go] = useHash()
  const skadeNr = /^skade-(\d+)$/.exec(hash)?.[1]
  const aaben = skadeNr ? s.skader.find((d) => d.nr === Number(skadeNr)) : undefined
  const fane: Fane = aaben ? 'skader' : (['overblik', 'skader', 'bygninger', 'om'] as Fane[]).find((f) => f === hash) ?? 'overblik'
  const [filter, setFilter] = useState<Set<Vurdering>>(new Set())
  const bygningNavn = useMemo(() => new Map(s.bygninger.map((b) => [b.id, b.navn])), [s.bygninger])
  const flereBygninger = s.bygninger.length > 1
  const tael = (v: Vurdering) => s.skader.filter((d) => d.vurdering === v).length
  const forside = s.forside ? fotos[s.forside === 'upload' ? 'forside' : s.forside] : undefined

  useEffect(() => {
    if (!aaben) window.scrollTo({ top: 0 })
  }, [fane, aaben])

  const visSkader = (v?: Vurdering) => {
    setFilter(v ? new Set([v]) : new Set())
    go('skader')
  }

  return (
    <div className="vr">
      <header className="vr-top">
        <div className="vr-wrap vr-top-in">
          <span className="vr-firm">{s.firma.navn}</span>
          <span className="vr-kind">Visuel {REPORT_LABEL[s.rapport.type].toLowerCase()}</span>
        </div>
      </header>

      <section className={`vr-hero ${forside ? 'has-photo' : ''}`} style={forside ? { backgroundImage: `url("${forside.stor}")` } : undefined}>
        <div className="vr-wrap vr-hero-in">
          <h1>{s.rapport.adresse}</h1>
          <p>
            {[s.rapport.postnr, s.rapport.by].filter(Boolean).join(' ')}
            {s.rapport.besigtiget ? ` · Besigtiget ${formatDate(s.rapport.besigtiget)}` : ''}
          </p>
        </div>
      </section>

      {!s.rapport.indberettet && (
        <div className="vr-wrap">
          <p className="vr-draft">Udkast. Rapporten er endnu ikke indberettet til Erhvervsstyrelsen, og indholdet kan ændre sig.</p>
        </div>
      )}

      <nav className="vr-tabs" aria-label="Afsnit">
        <div className="vr-wrap vr-tabs-in">
          {(
            [
              ['overblik', 'Overblik'],
              ['skader', `Skader (${s.skader.length})`],
              ['bygninger', 'Bygninger'],
              ['om', 'Om rapporten'],
            ] as [Fane, string][]
          ).map(([f, t]) => (
            <button key={f} type="button" className={fane === f ? 'on' : ''} aria-current={fane === f ? 'page' : undefined} onClick={() => go(f)}>
              {t}
            </button>
          ))}
        </div>
      </nav>

      <main className="vr-wrap vr-main">
        {fane === 'overblik' && <Overblik s={s} fotos={fotos} tael={tael} visSkader={visSkader} aabn={(d) => go(`skade-${d.nr}`)} bygningNavn={bygningNavn} flere={flereBygninger} />}
        {fane === 'skader' && <Skader s={s} fotos={fotos} filter={filter} setFilter={setFilter} aabn={(d) => go(`skade-${d.nr}`)} bygningNavn={bygningNavn} flere={flereBygninger} />}
        {fane === 'bygninger' && <Bygninger s={s} />}
        {fane === 'om' && <Om s={s} udloeber={udloeber} />}
      </main>

      <footer className="vr-foot">
        <div className="vr-wrap">
          <Kontakt s={s} />
          <p className="vr-muted vr-small">
            Den visuelle rapport er et supplement. Den officielle {REPORT_LABEL[s.rapport.type].toLowerCase()}
            {s.rapport.lobenummer ? ` (løbenummer ${s.rapport.lobenummer})` : ''} er den gældende. Opdateret {formatDate(s.lavet)}.
          </p>
          <p className="vr-muted vr-small">
            <a href="/privatliv">Privatlivspolitik</a>
          </p>
        </div>
      </footer>

      {aaben && (
        <SkadeDetalje
          d={aaben}
          fotos={fotos}
          bygning={flereBygninger ? bygningNavn.get(aaben.bygning_id) : undefined}
          forrige={s.skader[s.skader.indexOf(aaben) - 1]}
          naeste={s.skader[s.skader.indexOf(aaben) + 1]}
          go={(d) => go(`skade-${d.nr}`)}
          luk={() => go('skader')}
        />
      )}
    </div>
  )
}

// ---------------------------------------------------------------- Overblik

function Overblik({
  s,
  fotos,
  tael,
  visSkader,
  aabn,
  bygningNavn,
  flere,
}: {
  s: VisuelSnapshot
  fotos: Fotos
  tael: (v: Vurdering) => number
  visSkader: (v?: Vurdering) => void
  aabn: (d: VisuelSkade) => void
  bygningNavn: Map<string, string>
  flere: boolean
}) {
  const vigtige = s.skader.filter((d) => d.vurdering === 'kritisk' || d.vurdering === 'alvorlig').slice(0, 4)
  return (
    <>
      <h2 className="vr-h">Skader i rapporten</h2>
      <div className="vr-counts">
        {VURDERINGER.map((v) => (
          <button key={v} type="button" className={`vr-count v-${v}`} onClick={() => visSkader(v)} disabled={!tael(v)}>
            <strong>{tael(v)}</strong>
            <span>{VURDERING_LABEL[v]}</span>
          </button>
        ))}
      </div>
      {s.skader.length === 0 && <p className="vr-muted">Der er ikke registreret skader.</p>}

      {vigtige.length > 0 && (
        <>
          <h2 className="vr-h">Det bør du se først</h2>
          <div className="vr-list">
            {vigtige.map((d) => (
              <SkadeKort key={d.id} d={d} fotos={fotos} bygning={flere ? bygningNavn.get(d.bygning_id) : undefined} onClick={() => aabn(d)} />
            ))}
          </div>
          {s.skader.length > vigtige.length && (
            <button type="button" className="vr-btn" onClick={() => visSkader()}>
              Se alle {s.skader.length} skader
            </button>
          )}
        </>
      )}

      {(s.noegletal.length > 0 || s.rapport.hustype) && (
        <>
          <h2 className="vr-h">Om huset</h2>
          <dl className="vr-facts">
            {s.rapport.hustype && (
              <div>
                <dt>Hustype</dt>
                <dd>{s.rapport.hustype}</dd>
              </div>
            )}
            {s.noegletal.map((n) => (
              <div key={n.label}>
                <dt>{n.label}</dt>
                <dd>{n.vaerdi}</dd>
              </div>
            ))}
          </dl>
          {s.noegletal.length > 0 && (
            <p className="vr-muted vr-small">{s.kilde === 'pdf' ? 'Tallene kommer fra rapporten.' : 'Tallene kommer fra Bygnings- og Boligregistret (BBR).'}</p>
          )}
        </>
      )}
    </>
  )
}

// ---------------------------------------------------------------- Skader

function Skader({
  s,
  fotos,
  filter,
  setFilter,
  aabn,
  bygningNavn,
  flere,
}: {
  s: VisuelSnapshot
  fotos: Fotos
  filter: Set<Vurdering>
  setFilter: (f: Set<Vurdering>) => void
  aabn: (d: VisuelSkade) => void
  bygningNavn: Map<string, string>
  flere: boolean
}) {
  const [bygning, setBygning] = useState('')
  const [sted, setSted] = useState<'' | 'udvendig' | 'indvendig'>('')
  const toggle = (v: Vurdering) => {
    const n = new Set(filter)
    if (n.has(v)) n.delete(v)
    else n.add(v)
    setFilter(n)
  }
  const vist = s.skader.filter((d) => (!filter.size || filter.has(d.vurdering)) && (!bygning || d.bygning_id === bygning) && (!sted || d.placering === sted))
  return (
    <>
      <div className="vr-filters">
        <div className="vr-chips" role="group" aria-label="Vurdering">
          {VURDERINGER.map((v) => (
            <button key={v} type="button" className={`vr-chip v-${v} ${filter.has(v) ? 'on' : ''}`} aria-pressed={filter.has(v)} onClick={() => toggle(v)}>
              {VURDERING_LABEL[v]}
            </button>
          ))}
        </div>
        <div className="vr-chips" role="group" aria-label="Placering">
          {(
            [
              ['', 'Alle'],
              ['udvendig', 'Udvendigt'],
              ['indvendig', 'Indvendigt'],
            ] as const
          ).map(([k, t]) => (
            <button key={k} type="button" className={`vr-chip ${sted === k ? 'on' : ''}`} aria-pressed={sted === k} onClick={() => setSted(k)}>
              {t}
            </button>
          ))}
          {flere && (
            <select value={bygning} onChange={(e) => setBygning(e.target.value)} aria-label="Bygning">
              <option value="">Alle bygninger</option>
              {s.bygninger.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.navn}
                </option>
              ))}
            </select>
          )}
        </div>
      </div>
      <p className="vr-muted vr-small">
        Viser {vist.length} af {s.skader.length} skader. Tryk på en skade for at se fotos og forklaring.
      </p>
      <div className="vr-list">
        {vist.map((d) => (
          <SkadeKort key={d.id} d={d} fotos={fotos} bygning={flere ? bygningNavn.get(d.bygning_id) : undefined} onClick={() => aabn(d)} />
        ))}
      </div>
    </>
  )
}

function SkadeKort({ d, fotos, bygning, onClick }: { d: VisuelSkade; fotos: Fotos; bygning?: string; onClick: () => void }) {
  // Nærfotoet viser skaden bedst i det lille billede.
  const f = d.fotos.find((x) => x.slags === 'naer' && fotos[x.id]) ?? d.fotos.find((x) => fotos[x.id])
  return (
    <button type="button" className={`vr-card v-${d.vurdering}`} onClick={onClick}>
      <div className="vr-thumb">{f ? <img src={fotos[f.id].lille} alt="" loading="lazy" /> : <span>Intet foto</span>}</div>
      <div className="vr-card-body">
        <div className="vr-card-top">
          <span className="vr-badge">
            <VurderingIkon v={d.vurdering} title={false} />
            {VURDERING_LABEL[d.vurdering]}
          </span>
          <span className="vr-muted vr-small">Nr. {d.nr}</span>
        </div>
        <div className="vr-where">{[bygning, d.sted].filter(Boolean).join(' · ')}</div>
        <p className="vr-clamp">{d.skade}</p>
        {d.fotos.length > 1 && <span className="vr-muted vr-small">{d.fotos.length} fotos</span>}
      </div>
    </button>
  )
}

function SkadeDetalje({
  d,
  fotos,
  bygning,
  forrige,
  naeste,
  go,
  luk,
}: {
  d: VisuelSkade
  fotos: Fotos
  bygning?: string
  forrige?: VisuelSkade
  naeste?: VisuelSkade
  go: (d: VisuelSkade) => void
  luk: () => void
}) {
  const [zoom, setZoom] = useState<number | null>(null)
  const [delt, setDelt] = useState(false)
  const billeder = d.fotos.filter((f) => fotos[f.id])
  const label = (f: VisuelSkade['fotos'][number]) => (f.slags === 'oversigt' ? 'Her sidder skaden' : f.slags === 'naer' ? 'Tæt på skaden' : 'Foto')
  const items: ZoomItem[] = billeder.map((f) => ({ src: fotos[f.id].stor, label: label(f), tekst: f.tekst, markering: f.markering }))

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (zoom !== null) return
      if (e.key === 'Escape') luk()
      if (e.key === 'ArrowRight' && naeste) go(naeste)
      if (e.key === 'ArrowLeft' && forrige) go(forrige)
    }
    window.addEventListener('keydown', onKey)
    document.body.classList.add('vr-lock')
    return () => {
      window.removeEventListener('keydown', onKey)
      document.body.classList.remove('vr-lock')
    }
  }, [zoom, luk, go, forrige, naeste])

  useEffect(() => {
    setDelt(false)
    setZoom(null)
  }, [d.id])

  async function del() {
    const url = window.location.href
    const title = `Skade nr. ${d.nr}: ${VURDERING_LABEL[d.vurdering]}`
    if (navigator.share) {
      await navigator.share({ title, url }).catch(() => {})
      return
    }
    await navigator.clipboard?.writeText(url)
    setDelt(true)
  }

  return (
    <div className="vr-sheet" role="dialog" aria-modal="true" aria-label={`Skade nr. ${d.nr}`}>
      <div className="vr-sheet-bar">
        <button type="button" className="vr-btn ghost" onClick={luk}>
          ← Alle skader
        </button>
        <span className="vr-muted vr-small">Nr. {d.nr}</span>
        <button type="button" className="vr-btn ghost" onClick={() => void del()}>
          {delt ? 'Link kopieret' : 'Del skaden'}
        </button>
      </div>
      <div className="vr-sheet-body">
        {billeder.length > 0 ? (
          <div className={`vr-photos ${billeder.length === 1 ? 'one' : ''}`}>
            {billeder.map((f, i) => (
              <figure key={f.id} className={`vr-ph ${f.slags ?? ''}`}>
                <figcaption>
                  <strong>{label(f)}</strong>
                  {f.tekst ? ` · ${f.tekst}` : ''}
                </figcaption>
                <button type="button" onClick={() => setZoom(i)} aria-label={`${label(f)}: tryk for at zoome`}>
                  <MarkedImage src={fotos[f.id].stor} alt={f.tekst ?? label(f)} markering={f.markering} pulse />
                  <span className="vr-zoomhint">Tryk for at zoome</span>
                </button>
              </figure>
            ))}
          </div>
        ) : (
          <div className="vr-nophoto">Der er ikke fotos til denne skade.</div>
        )}

        <div className="vr-detail">
          <div className={`vr-detail-head v-${d.vurdering}`}>
            <span className="vr-badge">
            <VurderingIkon v={d.vurdering} title={false} />
            {VURDERING_LABEL[d.vurdering]}
          </span>
            <span className="vr-where">{[bygning, d.placering === 'udvendig' ? 'Udvendigt' : 'Indvendigt', d.sted].filter(Boolean).join(' · ')}</span>
          </div>
          <h3>Skaden</h3>
          <p>{d.skade}</p>
          {d.risiko && (
            <>
              <h3>Hvad kan der ske?</h3>
              <p>{d.risiko}</p>
            </>
          )}
          {d.bemaerkning && (
            <>
              <h3>Bemærkning</h3>
              <p>{d.bemaerkning}</p>
            </>
          )}
          <div className={`vr-explain v-${d.vurdering}`}>
            <strong>Hvad betyder "{VURDERING_LABEL[d.vurdering].toLowerCase()}"?</strong>
            <p>{VURDERING_FORKLARING[d.vurdering]}</p>
          </div>
        </div>
      </div>
      <div className="vr-sheet-nav">
        <button type="button" className="vr-btn" disabled={!forrige} onClick={() => forrige && go(forrige)}>
          ← Forrige
        </button>
        <button type="button" className="vr-btn" disabled={!naeste} onClick={() => naeste && go(naeste)}>
          Næste →
        </button>
      </div>
      {zoom !== null && items.length > 0 && <ZoomViewer items={items} start={zoom} onClose={() => setZoom(null)} />}
    </div>
  )
}

// ---------------------------------------------------------------- Bygninger

function Bygninger({ s }: { s: VisuelSnapshot }) {
  const nu = new Date().getFullYear()
  return (
    <>
      {s.bygninger.map((b) => (
        <section key={b.id} className="vr-box">
          <h2 className="vr-h">{[b.litra, b.navn].filter(Boolean).join(' – ')}</h2>
          {b.data.length > 0 && (
            <dl className="vr-facts">
              {b.data.map((n) => (
                <div key={n.label}>
                  <dt>{n.label}</dt>
                  <dd>{n.vaerdi}</dd>
                </div>
              ))}
            </dl>
          )}
          {b.materialer.length > 0 && (
            <>
              <h3>Materialer og konstruktion</h3>
              <dl className="vr-mat">
                {b.materialer.map((m) => (
                  <div key={m.titel}>
                    <dt>{m.titel}</dt>
                    <dd>{m.tekst}</dd>
                  </div>
                ))}
              </dl>
            </>
          )}
        </section>
      ))}

      {s.tag_levetid.length > 0 && (
        <section className="vr-box">
          <h2 className="vr-h">Tagets restlevetid</h2>
          <p className="vr-muted vr-small">Beregnet ud fra statistisk levetid. Den faktiske levetid afhænger af vedligeholdelse og udførelse.</p>
          {s.tag_levetid.map((t, i) => {
            const slut = t.etableret && t.levetid ? t.etableret + t.levetid : null
            const pct = slut && t.etableret ? Math.min(100, Math.max(0, ((nu - t.etableret) / (slut - t.etableret)) * 100)) : null
            return (
              <div key={i} className="vr-life">
                <div>
                  <strong>{t.del}</strong>
                  {t.type ? ` – ${t.type}` : ''}
                </div>
                {pct !== null && slut ? (
                  <>
                    <div className="vr-life-bar">
                      <div className={nu > slut ? 'over' : ''} style={{ width: `${pct}%` }} />
                    </div>
                    <div className="vr-muted vr-small">
                      Lagt {t.etableret} · {nu > slut ? `levetid udløbet ${slut}` : `forventes udskiftet omkring ${slut}`}
                    </div>
                  </>
                ) : (
                  <div className="vr-muted vr-small">Oplægningsåret er ukendt.</div>
                )}
              </div>
            )
          })}
        </section>
      )}

      <section className="vr-box">
        <h2 className="vr-h">Bemærkninger</h2>
        {s.bemaerkninger.map((b) => (
          <div key={b.titel} className="vr-bem">
            <h3>{b.titel}</h3>
            {b.linjer.map((l, i) => (
              <p key={i}>{l}</p>
            ))}
          </div>
        ))}
      </section>
    </>
  )
}

// ---------------------------------------------------------------- Om rapporten

function Om({ s, udloeber }: { s: VisuelSnapshot; udloeber: string | null }) {
  return (
    <>
      <section className="vr-box">
        <h2 className="vr-h">Sådan læser du vurderingerne</h2>
        {VURDERINGER.map((v) => (
          <div key={v} className={`vr-explain v-${v}`}>
            <strong>{VURDERING_LABEL[v]}</strong>
            <p>{VURDERING_FORKLARING[v]}</p>
          </div>
        ))}
      </section>

      {s.hustype && (
        <section className="vr-box">
          <h2 className="vr-h">Hustypen</h2>
          <p>
            <strong>{s.hustype.navn}</strong>
          </p>
          {s.hustype.kendetegn.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </section>
      )}

      {s.opmaerksomhed.length > 0 && (
        <section className="vr-box">
          <h2 className="vr-h">Opmærksomhedspunkter</h2>
          <p className="vr-muted vr-small">Generelle forhold ved huse af denne type og alder. De er ikke skader, men gode at kende.</p>
          {s.opmaerksomhed.map((p) => (
            <div key={p.titel} className="vr-bem">
              <h3>{p.titel}</h3>
              <p>{p.tekst}</p>
            </div>
          ))}
        </section>
      )}

      <section className="vr-box">
        <h2 className="vr-h">Om rapporten</h2>
        <dl className="vr-facts">
          <div>
            <dt>Rapport</dt>
            <dd>{REPORT_LABEL[s.rapport.type]}</dd>
          </div>
          <div>
            <dt>Løbenummer</dt>
            <dd>{s.rapport.lobenummer || 'Ikke indberettet endnu'}</dd>
          </div>
          {s.rapport.besigtiget && (
            <div>
              <dt>Besigtiget</dt>
              <dd>{formatDate(s.rapport.besigtiget)}</dd>
            </div>
          )}
          {s.rapport.gyldig_til && (
            <div>
              <dt>Gyldig til</dt>
              <dd>{formatDate(s.rapport.gyldig_til)}</dd>
            </div>
          )}
          {udloeber && (
            <div>
              <dt>Linket virker til</dt>
              <dd>{formatDate(udloeber)}</dd>
            </div>
          )}
        </dl>
        <p className="vr-small">
          Den visuelle rapport viser den bygningssagkyndiges registreringer med fotos, så de er lettere at forstå. Den erstatter ikke den officielle rapport.
          Ved tvivl er det den officielle rapport, der gælder.
        </p>
      </section>
    </>
  )
}

function Kontakt({ s }: { s: VisuelSnapshot }) {
  const tlf = s.fagperson?.telefon || s.firma.telefon
  const mail = s.fagperson?.email || s.firma.email
  return (
    <div className="vr-contact">
      <div>
        <div className="vr-muted vr-small">Rapporten er udarbejdet af</div>
        <strong>{s.fagperson?.navn || s.firma.navn}</strong>
        {s.fagperson?.navn && <div>{s.firma.navn}</div>}
        {s.firma.adresse && <div className="vr-muted vr-small">{s.firma.adresse}</div>}
      </div>
      <div className="vr-contact-btns">
        {tlf && (
          <a className="vr-btn" href={`tel:${tlf.replace(/\s/g, '')}`}>
            Ring {tlf}
          </a>
        )}
        {mail && (
          <a className="vr-btn" href={`mailto:${mail}`}>
            Skriv en e-mail
          </a>
        )}
      </div>
    </div>
  )
}
