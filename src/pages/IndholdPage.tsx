import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { saveCase } from '../lib/cases'
import { sortedBuildings } from '../lib/damages'
import { withLitra } from '../lib/bbr'
import {
  BEMAERKNING_TEKSTER,
  bygningUdfyldt,
  DEL_FORSLAG,
  IKKE_BESIGTIGET_FORSLAG,
  MATERIAL_KATEGORIER,
  materialerFraBbr,
  materialTekst,
  medStandard,
  nyAfgraensning,
  OEVRIGE_FORSLAG,
  RETNINGER,
  standardLevetid,
  TAG_LEVETID,
  tagFraBbr,
  UNDTAGET_FORSLAG,
  VERDENSHJOERNE_FORSLAG,
  type TagDel,
} from '../lib/rapport'
import { BYGNING_FORSLAG, type Afgraensning, type Case, type CaseBuilding, type MaterialValg, type RapportData } from '../lib/types'

type Fane = 'tag' | 'bemaerkninger' | 'materialer'

/** Rapportens indhold: tagets restlevetid, bemærkninger og materialer pr. bygning. */
export function IndholdPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [c, setC] = useState<Case | null>(null)
  const [r, setR] = useState<RapportData>(medStandard(null))
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)
  const [fane, setFane] = useState<Fane>('bemaerkninger')
  const buildings = useLiveQuery(async () => (id ? sortedBuildings(await db.case_buildings.where('case_id').equals(id).toArray()) : []), [id])
  const rooms = useLiveQuery(async () => (id ? await db.case_rooms.where('case_id').equals(id).toArray() : []), [id])

  useEffect(() => {
    if (!id) return
    void db.cases.get(id).then((row) => {
      if (!row) return setMissing(true)
      setC(row)
      setR(medStandard(row.rapport))
    })
  }, [id])

  if (missing) return <p>Sagen findes ikke.</p>
  if (!c || !buildings) return <p className="muted">Indlæser…</p>
  const locked = c.status === 'indberettet'
  const update = (patch: Partial<RapportData>) => {
    setR((prev) => ({ ...prev, ...patch }))
    setDirty(true)
  }

  async function save(andBack: boolean) {
    setBusy(true)
    const saved = await saveCase({ ...c!, rapport: r })
    setC(saved)
    setDirty(false)
    setBusy(false)
    if (andBack) navigate(`/sager/${c!.id}`)
  }

  const delForslag = [...new Set([...DEL_FORSLAG, ...(rooms ?? []).map((x) => x.navn).filter(Boolean)])]
  const bbrBygninger = c.bbr?.bygninger ?? []

  return (
    <div className="case-form indhold">
      <div className="page-head">
        <div>
          <h1>Bemærkninger, materialer og tag</h1>
          <p className="muted small" style={{ margin: 0 }}>
            {c.address_text}
          </p>
        </div>
        <div className="row-gap">
          <button type="button" className="btn big" onClick={() => (!dirty || window.confirm('Luk uden at gemme?')) && navigate(`/sager/${c.id}`)}>
            {locked ? 'Tilbage' : 'Annuller'}
          </button>
          {!locked && (
            <button type="button" className="btn primary big" disabled={busy} onClick={() => void save(true)}>
              Gem
            </button>
          )}
        </div>
      </div>
      {locked && <p className="notice">Sagen er indberettet og kan ikke længere rettes.</p>}

      <div className="segmented fane" role="tablist">
        {(
          [
            ['bemaerkninger', 'Bemærkninger'],
            ['materialer', 'Materialer'],
            ['tag', 'Tagets restlevetid'],
          ] as [Fane, string][]
        ).map(([k, t]) => (
          <button type="button" key={k} role="tab" aria-selected={fane === k} className={fane === k ? 'on' : ''} onClick={() => setFane(k)}>
            {t}
          </button>
        ))}
      </div>

      <datalist id="del-forslag">
        {delForslag.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>
      <datalist id="ikke-besigtiget-forslag">
        {IKKE_BESIGTIGET_FORSLAG.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>

      <fieldset disabled={locked} className="saelger-fields">
        {fane === 'bemaerkninger' && <Bemaerkninger r={r} update={update} buildings={buildings} />}
        {fane === 'materialer' &&
          (buildings.length === 0 ? (
            <p className="notice">
              Der er ingen bygninger på sagen endnu. Opret dem under <Link to={`/sager/${c.id}/skader`}>skader</Link> først.
            </p>
          ) : (
            <Materialer r={r} update={update} buildings={buildings} bbr={bbrBygninger} />
          ))}
        {fane === 'tag' && <TagLevetidEditor r={r} update={update} c={c} />}
      </fieldset>

      {!locked && (
        <div className="row-gap saelger-save">
          <span className="spacer" />
          <button type="button" className="btn big" disabled={busy || !dirty} onClick={() => void save(false)}>
            Gem og bliv her
          </button>
          <button type="button" className="btn primary big" disabled={busy} onClick={() => void save(true)}>
            Gem
          </button>
        </div>
      )}
    </div>
  )
}

const bygNavn = (b: CaseBuilding) => [b.litra, b.navn].filter(Boolean).join(' – ')

// ---------------------------------------------------------------- Bemærkninger

function Bemaerkninger({ r, update, buildings }: { r: RapportData; update: (p: Partial<RapportData>) => void; buildings: CaseBuilding[] }) {
  const T = BEMAERKNING_TEKSTER
  const first = buildings[0]?.id ?? null
  return (
    <>
      <section className="card">
        <h2>{T.undtaget.titel}</h2>
        <p className="muted small">{T.undtaget.tekst}</p>
        <datalist id="bygning-forslag">
          {BYGNING_FORSLAG.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        <datalist id="undtaget-forslag">
          {UNDTAGET_FORSLAG.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        {r.undtaget.length === 0 && <p className="muted">{T.undtaget.ingen}</p>}
        {r.undtaget.map((u, i) => (
          <div key={u.id} className="afg-row">
            <input
              aria-label="Bygning"
              placeholder="Bygning, fx Drivhus"
              list="bygning-forslag"
              value={u.navn}
              onChange={(e) => update({ undtaget: r.undtaget.map((x, j) => (j === i ? { ...x, navn: e.target.value } : x)) })}
            />
            <input
              aria-label="Begrundelse"
              placeholder="Begrundelse"
              list="undtaget-forslag"
              value={u.tekst}
              onChange={(e) => update({ undtaget: r.undtaget.map((x, j) => (j === i ? { ...x, tekst: e.target.value } : x)) })}
            />
            <button type="button" className="btn" aria-label="Fjern" onClick={() => update({ undtaget: r.undtaget.filter((_, j) => j !== i) })}>
              Fjern
            </button>
          </div>
        ))}
        <button
          type="button"
          className="btn"
          onClick={() => update({ undtaget: [...r.undtaget, { id: crypto.randomUUID(), navn: '', tekst: UNDTAGET_FORSLAG[0] }] })}
        >
          + Undtag en bygning
        </button>
      </section>

      <AfgList
        titel={T.ikke_besigtiget.titel}
        tekst={T.ikke_besigtiget.tekst}
        ingen={T.ikke_besigtiget.ingen}
        rows={r.ikke_besigtiget}
        buildings={buildings}
        withDel
        tekstList="ikke-besigtiget-forslag"
        onChange={(rows) => update({ ikke_besigtiget: rows })}
        addLabel="+ Tilføj bygningsdel"
        first={first}
      />
      <AfgList
        titel={T.utilgaengelig.titel}
        tekst={T.utilgaengelig.tekst}
        ingen={T.utilgaengelig.ingen}
        rows={r.utilgaengelig}
        buildings={buildings}
        withDel
        onChange={(rows) => update({ utilgaengelig: rows })}
        addLabel="+ Tilføj bygningsdel"
        first={first}
      />

      <section className="card">
        <h2>{T.termoruder.titel}</h2>
        <p className="muted small">{T.termoruder.tekst} Markér de bygninger, der har termoruder.</p>
        {buildings.length === 0 && <p className="muted">Ingen bygninger på sagen endnu.</p>}
        <div className="chips">
          {buildings.map((b) => {
            const on = r.termoruder.includes(b.id)
            return (
              <button
                type="button"
                key={b.id}
                className={on ? 'chip on' : 'chip'}
                aria-pressed={on}
                onClick={() => update({ termoruder: on ? r.termoruder.filter((x) => x !== b.id) : [...r.termoruder, b.id] })}
              >
                {bygNavn(b)}
              </button>
            )
          })}
        </div>
      </section>

      <AfgList
        titel={T.bbr.titel}
        tekst={T.bbr.tekst}
        ingen={T.bbr.ingen}
        rows={r.bbr_afvigelser}
        buildings={buildings}
        onChange={(rows) => update({ bbr_afvigelser: rows })}
        addLabel="+ Tilføj afvigelse"
        first={first}
      />

      <section className="card grid2">
        <h2 className="span2">Følgende materiale forelå</h2>
        <label>
          BBR-ejermeddelelse, dato
          <input type="date" value={r.bbr_meddelelse ?? ''} onChange={(e) => update({ bbr_meddelelse: e.target.value || null })} />
        </label>
        <label>
          Tidligere tilstandsrapport (løbenummer)
          <input
            value={r.tidligere_rapport ?? ''}
            placeholder="Tom = ingen tidligere rapporter"
            onChange={(e) => update({ tidligere_rapport: e.target.value || null })}
          />
        </label>
        <label className="span2">
          Andre bygningsoplysninger
          <textarea
            rows={2}
            value={r.andre_bygningsoplysninger ?? ''}
            placeholder="Fx: Der forelå ikke tegninger eller beskrivelse ved besigtigelsen."
            onChange={(e) => update({ andre_bygningsoplysninger: e.target.value || null })}
          />
        </label>
        <div className="span2 row-gap">
          <button type="button" className="link" onClick={() => update({ andre_bygningsoplysninger: 'Der forelå ikke tegninger eller beskrivelse ved besigtigelsen.' })}>
            Ingen tegninger
          </button>
        </div>
      </section>

      <section className="card grid2">
        <h2 className="span2">Øvrige oplysninger</h2>
        <label className="span2">
          Verdenshjørner
          <input
            value={r.verdenshjoerner ?? ''}
            placeholder={VERDENSHJOERNE_FORSLAG('nord')}
            onChange={(e) => update({ verdenshjoerner: e.target.value || null })}
          />
        </label>
        <div className="span2 chips">
          <span className="small muted">Facaden mod vej vender mod:</span>
          {RETNINGER.map((x) => (
            <button type="button" key={x} className="chip" onClick={() => update({ verdenshjoerner: VERDENSHJOERNE_FORSLAG(x) })}>
              {x}
            </button>
          ))}
        </div>
        <label>
          Energimærke, nr.
          <input
            inputMode="numeric"
            value={r.energimaerke?.nr ?? ''}
            onChange={(e) => update({ energimaerke: { ...r.energimaerke, nr: e.target.value || null } })}
          />
        </label>
        <div className="grid2 inner">
          <label>
            Gyldigt fra
            <input type="date" value={r.energimaerke?.fra ?? ''} onChange={(e) => update({ energimaerke: { ...r.energimaerke, fra: e.target.value || null } })} />
          </label>
          <label>
            Gyldigt til
            <input type="date" value={r.energimaerke?.til ?? ''} onChange={(e) => update({ energimaerke: { ...r.energimaerke, til: e.target.value || null } })} />
          </label>
        </div>
        <label className="span2">
          Andre oplysninger
          <textarea rows={3} value={r.oevrige ?? ''} onChange={(e) => update({ oevrige: e.target.value || null })} />
        </label>
        <div className="span2 forslag">
          {OEVRIGE_FORSLAG.map((x) => (
            <button
              type="button"
              key={x}
              className="link small"
              onClick={() => update({ oevrige: [r.oevrige, x].filter(Boolean).join('\n') })}
            >
              + {x.length > 70 ? x.slice(0, 70) + '…' : x}
            </button>
          ))}
        </div>
      </section>
    </>
  )
}

function AfgList({
  titel,
  tekst,
  ingen,
  rows,
  buildings,
  withDel,
  tekstList,
  onChange,
  addLabel,
  first,
}: {
  titel: string
  tekst: string
  ingen: string
  rows: Afgraensning[]
  buildings: CaseBuilding[]
  withDel?: boolean
  tekstList?: string
  onChange: (rows: Afgraensning[]) => void
  addLabel: string
  first: string | null
}) {
  const set = (i: number, patch: Partial<Afgraensning>) => onChange(rows.map((x, j) => (j === i ? { ...x, ...patch } : x)))
  return (
    <section className="card">
      <h2>{titel}</h2>
      <p className="muted small">{tekst}</p>
      {rows.length === 0 && <p className="muted">{ingen}</p>}
      {rows.map((a, i) => (
        <div key={a.id} className={withDel ? 'afg-row afg-3' : 'afg-row'}>
          <select aria-label="Bygning" value={a.building_id ?? ''} onChange={(e) => set(i, { building_id: e.target.value || null })}>
            <option value="">Hele ejendommen</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {bygNavn(b)}
              </option>
            ))}
          </select>
          {withDel && <input aria-label="Bygningsdel eller rum" placeholder="Bygningsdel eller rum" list="del-forslag" value={a.del} onChange={(e) => set(i, { del: e.target.value })} />}
          <input aria-label="Beskrivelse" placeholder="Beskrivelse" list={tekstList} value={a.tekst} onChange={(e) => set(i, { tekst: e.target.value })} />
          <button type="button" className="btn" onClick={() => onChange(rows.filter((_, j) => j !== i))}>
            Fjern
          </button>
        </div>
      ))}
      <button type="button" className="btn" onClick={() => onChange([...rows, nyAfgraensning(first)])}>
        {addLabel}
      </button>
    </section>
  )
}

// ---------------------------------------------------------------- Materialer

function Materialer({
  r,
  update,
  buildings,
  bbr,
}: {
  r: RapportData
  update: (p: Partial<RapportData>) => void
  buildings: CaseBuilding[]
  bbr: NonNullable<Case['bbr']>['bygninger']
}) {
  const [bid, setBid] = useState(buildings[0].id)
  const b = buildings.find((x) => x.id === bid) ?? buildings[0]
  const m = r.materialer[b.id] ?? {}
  const bbrRow = b.bbr_bygning_id ? bbr.find((x) => x.id_lokalId === b.bbr_bygning_id) : undefined
  const setKat = (kid: string, v: MaterialValg) => update({ materialer: { ...r.materialer, [b.id]: { ...m, [kid]: v } } })
  const andre = buildings.filter((x) => x.id !== b.id && r.materialer[x.id])

  function fraBbr() {
    if (!bbrRow) return
    const f = materialerFraBbr(bbrRow)
    const next = { ...m }
    for (const [k, vals] of Object.entries(f)) {
      const cur = next[k] ?? { valgt: [] }
      next[k] = { ...cur, ingen: false, valgt: [...new Set([...cur.valgt, ...vals])] }
    }
    update({ materialer: { ...r.materialer, [b.id]: next } })
  }

  function kopier(fra: string) {
    if (Object.keys(m).length && !window.confirm('Erstat materialerne for denne bygning?')) return
    update({ materialer: { ...r.materialer, [b.id]: structuredClone(r.materialer[fra]) } })
  }

  return (
    <>
      <p className="notice">
        Materialerne kommer med i rapporten under "Oplysninger til ejerskifteforsikring". Tryk på de formuleringer, der passer, og skriv
        resten i fritekst. Markér "Findes ikke", hvis bygningen ikke har bygningsdelen (vises som "-").
      </p>
      <div className="segmented building-tabs">
        {buildings.map((x) => (
          <button type="button" key={x.id} className={x.id === b.id ? 'on' : ''} onClick={() => setBid(x.id)}>
            {bygNavn(x)} <span className="small">({bygningUdfyldt(r, x)}/{MATERIAL_KATEGORIER.length})</span>
          </button>
        ))}
      </div>
      <div className="row-gap">
        {bbrRow && (
          <button type="button" className="btn" onClick={fraBbr}>
            Udfyld tag og ydervægge fra BBR
          </button>
        )}
        {andre.length > 0 && (
          <select aria-label="Kopiér fra bygning" value="" onChange={(e) => e.target.value && kopier(e.target.value)} style={{ maxWidth: 280 }}>
            <option value="">Kopiér fra anden bygning …</option>
            {andre.map((x) => (
              <option key={x.id} value={x.id}>
                {bygNavn(x)}
              </option>
            ))}
          </select>
        )}
      </div>

      {MATERIAL_KATEGORIER.map((k) => {
        const v = m[k.id] ?? { valgt: [] }
        const tekst = materialTekst(k, v)
        return (
          <section key={k.id} className="card mat">
            <div className="card-head">
              <h2>{k.titel}</h2>
              <label className="toggle">
                <input type="checkbox" checked={Boolean(v.ingen)} onChange={(e) => setKat(k.id, { ...v, ingen: e.target.checked })} />
                Findes ikke
              </label>
            </div>
            {!v.ingen && (
              <>
                {k.grupper.map((g) => (
                  <div key={g.titel} className="mat-group">
                    <span className="mat-title">{g.titel}</span>
                    <div className="chips">
                      {g.valg.map((x) => {
                        const on = v.valgt.includes(x)
                        return (
                          <button
                            type="button"
                            key={x}
                            className={on ? 'chip on' : 'chip'}
                            aria-pressed={on}
                            onClick={() => setKat(k.id, { ...v, valgt: on ? v.valgt.filter((y) => y !== x) : [...v.valgt, x] })}
                          >
                            {x}
                          </button>
                        )
                      })}
                    </div>
                  </div>
                ))}
                <label>
                  Fritekst
                  <input value={v.fritekst ?? ''} onChange={(e) => setKat(k.id, { ...v, fritekst: e.target.value || null })} />
                </label>
              </>
            )}
            <p className="mat-preview small">
              <span className="muted">I rapporten:</span> {v.ingen ? '-' : tekst || <em className="muted">ikke udfyldt</em>}
            </p>
          </section>
        )
      })}
    </>
  )
}

// ---------------------------------------------------------------- Tagets restlevetid

function TagLevetidEditor({ r, update, c }: { r: RapportData; update: (p: Partial<RapportData>) => void; c: Case }) {
  const rows = r.tag_levetid
  const set = (i: number, patch: Partial<RapportData['tag_levetid'][number]>) => update({ tag_levetid: rows.map((x, j) => (j === i ? { ...x, ...patch } : x)) })
  const main = c.bbr?.bygninger.length ? withLitra(c.bbr.bygninger)[0] : undefined
  const bbrTag = main ? tagFraBbr(main.byg033Tagdaekningsmateriale) : null
  const nu = new Date().getFullYear()

  const add = (del: TagDel, type = '', etableret: number | null = null) =>
    update({ tag_levetid: [...rows, { id: crypto.randomUUID(), del, type, etableret, levetid: type ? standardLevetid(del, type) : null }] })

  return (
    <section className="card">
      <h2>Tagets restlevetid – beboelsesbygningen</h2>
      <p className="muted small">
        Levetiden er et tabelopslag ud fra materiale og årstal. Standardlevetiden udfyldes automatisk og kan rettes. Lad årstal stå tomt, hvis det er
        ukendt.
      </p>
      {rows.length === 0 && bbrTag && (
        <p className="notice">
          BBR: {bbrTag}
          {main?.byg026Opfoerelsesaar ? `, bygningen er opført ${main.byg026Opfoerelsesaar}` : ''}.{' '}
          <button
            type="button"
            className="link"
            onClick={() => add('Tagbelægning', bbrTag, main?.byg027OmTilbygningsaar ?? main?.byg026Opfoerelsesaar ?? null)}
          >
            Brug som udgangspunkt
          </button>
        </p>
      )}
      {rows.map((t, i) => {
        const typer = TAG_LEVETID[t.del].map((x) => x.type)
        const udskift = t.etableret && t.levetid ? t.etableret + t.levetid : null
        return (
          <div key={t.id} className="tag-row">
            <select aria-label="Del" value={t.del} onChange={(e) => set(i, { del: e.target.value as TagDel, type: '', levetid: null })}>
              {(Object.keys(TAG_LEVETID) as TagDel[]).map((d) => (
                <option key={d}>{d}</option>
              ))}
            </select>
            <select aria-label="Type" value={t.type} onChange={(e) => set(i, { type: e.target.value, levetid: standardLevetid(t.del, e.target.value) ?? t.levetid })}>
              <option value="">Vælg type …</option>
              {t.type && !typer.includes(t.type) && <option>{t.type}</option>}
              {typer.map((x) => (
                <option key={x}>{x}</option>
              ))}
            </select>
            <label>
              Lagt år
              <input
                inputMode="numeric"
                value={t.etableret ?? ''}
                placeholder="Ukendt"
                onChange={(e) => set(i, { etableret: Number(e.target.value.replace(/\D/g, '')) || null })}
              />
            </label>
            <label>
              Levetid (år)
              <input inputMode="numeric" value={t.levetid ?? ''} onChange={(e) => set(i, { levetid: Number(e.target.value.replace(/\D/g, '')) || null })} />
            </label>
            <span className={`small ${udskift && udskift < nu ? 'err-text' : 'muted'}`}>
              {udskift ? (udskift < nu ? `Udløbet ${udskift}` : `Forventes udskiftet ${udskift}`) : 'Restlevetid kan ikke beregnes'}
            </span>
            <button type="button" className="btn" onClick={() => update({ tag_levetid: rows.filter((_, j) => j !== i) })}>
              Fjern
            </button>
          </div>
        )
      })}
      <div className="row-gap">
        {(Object.keys(TAG_LEVETID) as TagDel[]).map((d) => (
          <button type="button" key={d} className="btn" onClick={() => add(d)}>
            + {d}
          </button>
        ))}
      </div>
    </section>
  )
}
