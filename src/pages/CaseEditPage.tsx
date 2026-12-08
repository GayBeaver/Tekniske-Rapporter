import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { db } from '../lib/db'
import { deleteDraft, newCaseId, saveCase } from '../lib/cases'
import { udfyldFraBbr } from '../lib/bbrUdfyld'
import { HustypeBeskrivelse } from '../components/HustypeBeskrivelse'
import { useCompanyMembers } from '../lib/members'
import { getAddressDetails, type AddressHit } from '../lib/address'
import { fetchBbr, fletBbr, nyEgenBygning, withLitra } from '../lib/bbr'
import { AddressSearch } from '../components/AddressSearch'
import { BbrCard } from '../components/BbrCard'
import { status as saelgerStatus } from '../lib/saelger'
import { findHustype, foreslaaHustype, HOUSE_TYPE_NAMES } from '../lib/hustyper'
import { manglerIndhold } from '../lib/rapport'
import { newId, nextSort, saveBuilding, sortedBuildings } from '../lib/damages'
import { CaseSteps } from '../components/CaseSteps'
import { SaveStatus } from '../components/SaveStatus'
import { useAutosave } from '../hooks/useAutosave'
import { REPORT_BESKRIVELSE, REPORT_LABEL, STATUS_LABEL, type Case, type CaseStatus, type ReportType } from '../lib/types'

export function CaseEditPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { activeCompany, session } = useAuth()
  const members = useCompanyMembers(activeCompany?.id)
  const [c, setC] = useState<Case | null>(null)
  const [notFound, setNotFound] = useState(false)
  const [bbrLoading, setBbrLoading] = useState(false)
  const [bbrError, setBbrError] = useState<string | null>(null)
  const [bbrUdfyldt, setBbrUdfyldt] = useState<string[]>([])
  const damageCount = useLiveQuery(() => (id ? db.damages.where('case_id').equals(id).count() : Promise.resolve(0)), [id])
  const buildings = useLiveQuery(async () => (id ? sortedBuildings(await db.case_buildings.where('case_id').equals(id).toArray()) : []), [id])

  const deleted = useRef(false)
  const cRef = useRef(c)
  cRef.current = c
  const locked = c?.status === 'indberettet'
  // Sagen gemmes af sig selv. En ny sag gemmes ved første ændring og får så sin egen adresse i appen.
  const auto = useAutosave(
    c,
    async (v) => {
      if (deleted.current) return
      await saveCase(v)
      if (!id) navigate(`/sager/${v.id}`, { replace: true })
    },
    Boolean(c) && !locked,
  )

  useEffect(() => {
    if (!activeCompany || !session) return
    if (!id) {
      const now = new Date().toISOString()
      setC({
        id: newCaseId(),
        company_id: activeCompany.id,
        report_type: 'tilstandsrapport',
        status: 'kladde',
        lobenummer: null,
        inspection_date: now.slice(0, 10),
        owner_name: '',
        address_text: '',
        postnr: '',
        city: '',
        kommunekode: null,
        bfe_nr: null,
        dar_adresse_id: null,
        house_type: null,
        assigned_to: session.user.id,
        created_by: session.user.id,
        created_at: now,
        updated_at: now,
      })
    } else {
      // Er det den nye sag, der lige har fået sin adresse, beholdes det, der står i formularen.
      if (cRef.current?.id === id) return
      void db.cases.get(id).then((row) => (row ? setC(row) : setNotFound(true)))
    }
  }, [id, activeCompany, session])

  if (notFound) return <p>Sagen findes ikke, eller den er slettet.</p>
  if (!c) return <p className="muted">Indlæser…</p>

  const set = <K extends keyof Case>(k: K, v: Case[K]) => setC({ ...c, [k]: v })
  const text = (k: keyof Case) => ({
    value: (c[k] as string | null) ?? '',
    onChange: (e: { target: { value: string } }) => set(k, (e.target.value || null) as never),
    disabled: locked,
  })

  async function loadBbr(husnummerId: string) {
    if (!navigator.onLine) {
      setBbrError('BBR kan kun hentes med net. Tryk "Hent BBR", når du er online igen.')
      return
    }
    setBbrLoading(true)
    setBbrError(null)
    setBbrUdfyldt([])
    try {
      const hentet = await fetchBbr(husnummerId)
      const cur = cRef.current
      if (!cur) return
      // Rettelser og egne bygninger fra sidst beholdes, når BBR hentes igen.
      const bbr = fletBbr(hentet, cur.bbr)
      const med = { ...cur, bbr, bfe_nr: bbr.bfe_nr ?? cur.bfe_nr, kommunekode: bbr.kommunekode ?? cur.kommunekode }
      // Sagen skal ligge lokalt, før dens bygninger oprettes (serveren skal have sagen før bygningerne).
      if (!(await db.cases.get(med.id))) await saveCase(med)
      const { patch, udfyldt } = await udfyldFraBbr(med, bbr)
      setC((prev) =>
        prev && {
          ...prev,
          ...patch,
          bbr,
          bfe_nr: bbr.bfe_nr ?? prev.bfe_nr,
          kommunekode: bbr.kommunekode ?? prev.kommunekode,
        },
      )
      setBbrUdfyldt(udfyldt)
    } catch (e) {
      setBbrError(e instanceof Error ? e.message : String(e))
    } finally {
      setBbrLoading(false)
    }
  }

  async function onAddressSelect(hit: AddressHit) {
    const d = await getAddressDetails(hit)
    setC((prev) =>
      prev && {
        ...prev,
        address_text: d.adresse,
        postnr: d.postnr ?? prev.postnr,
        city: d.by ?? prev.city,
        kommunekode: d.kommunekode ?? null,
        dar_adresse_id: d.husnummerId,
        jordstykke_id: d.jordstykkeId,
        bfe_nr: null,
        bbr: null,
      },
    )
    void loadBbr(d.husnummerId)
  }

  /** En bygning, der mangler i BBR: får sin egen række med areal og årstal og oprettes på sagen. */
  async function addEgenBygning(navn: string) {
    const cur = cRef.current
    if (!cur) return
    const egen = nyEgenBygning(navn)
    const bbr = cur.bbr ?? { hentet: new Date().toISOString(), kommunekode: cur.kommunekode, bfe_nr: cur.bfe_nr, bygninger: [] }
    const next = { ...cur, bbr: { ...bbr, bygninger: [...bbr.bygninger, egen] } }
    setC(next)
    if (!(await db.cases.get(next.id))) await saveCase(next)
    const eksisterende = await db.case_buildings.where('case_id').equals(next.id).toArray()
    const brugt = new Set(eksisterende.map((b) => b.litra))
    let litra = 'A'
    while (brugt.has(litra)) litra = String.fromCharCode(litra.charCodeAt(0) + 1)
    const now = new Date().toISOString()
    await saveBuilding({
      id: newId(),
      case_id: next.id,
      company_id: next.company_id,
      litra,
      navn,
      bbr_bygning_id: egen.id_lokalId,
      sort: nextSort(eksisterende),
      created_at: now,
      updated_at: now,
    })
  }

  /** Gem det sidste og gå til et andet trin på sagen. */
  async function go(path: string) {
    await auto.flush()
    navigate(`/sager/${c!.id}${path}`)
  }

  async function onDelete() {
    if (!window.confirm('Slet kladden? Det kan ikke fortrydes.')) return
    deleted.current = true
    await auto.flush()
    await deleteDraft(c!)
    navigate('/')
  }

  return (
    <>
      {id && <CaseSteps caseId={c.id} current="sag" beforeNavigate={auto.flush} />}
    <form onSubmit={(e) => e.preventDefault()} className="case-form wide">
      <div className="page-head">
        <h1>{id ? c.address_text || 'Sag' : 'Ny sag'}</h1>
        {!locked && <SaveStatus state={auto.state} />}
      </div>
      {locked && <p className="notice">Sagen er indberettet og kan ikke længere rettes.</p>}
      {!id && <p className="notice">Sagen gemmes af sig selv, så snart du begynder at skrive.</p>}

      <div className="cols">
        <div className="col">
          <section className="card">
            <h2>Rapporttype</h2>
            <div className="type-choice" role="radiogroup" aria-label="Rapporttype">
              {(Object.keys(REPORT_LABEL) as ReportType[]).map((t) => (
                <button
                  type="button"
                  key={t}
                  role="radio"
                  aria-checked={c.report_type === t}
                  className={`type-option type-${t} ${c.report_type === t ? 'on' : ''}`}
                  onClick={() => set('report_type', t)}
                  disabled={locked}
                >
                  <span className="type-option-title">{REPORT_LABEL[t]}</span>
                  <span className="type-option-text">{REPORT_BESKRIVELSE[t]}</span>
                </button>
              ))}
            </div>
          </section>

          <section className="card grid2">
            <h2 className="span2">Ejendom</h2>
            <label className="span2">
              Adresse
              <AddressSearch
                value={c.address_text ?? ''}
                onChange={(v) => setC((prev) => prev && { ...prev, address_text: v, dar_adresse_id: null })}
                onSelect={(hit) => void onAddressSelect(hit)}
                disabled={locked}
                autoFocus={!id}
              />
              {!c.dar_adresse_id && (c.address_text ?? '').length > 0 && (
                <small className="muted">Vælg adressen fra listen, så udfyldes postnr., kommune, BFE og BBR automatisk.</small>
              )}
            </label>
            <label>
              Postnr.
              <input {...text('postnr')} inputMode="numeric" pattern="[0-9]{4}" maxLength={4} />
            </label>
            <label>
              By
              <input {...text('city')} />
            </label>
            <label>
              Kommunenr.
              <input {...text('kommunekode')} inputMode="numeric" maxLength={4} />
            </label>
            <label>
              BFE-nr.
              <input {...text('bfe_nr')} inputMode="numeric" />
            </label>
            <label className="span2">
              Hustype
              <select {...text('house_type')}>
                <option value="">Vælg hustype …</option>
                {c.house_type && !HOUSE_TYPE_NAMES.includes(c.house_type) && <option value={c.house_type}>{c.house_type}</option>}
                {HOUSE_TYPE_NAMES.map((h) => (
                  <option key={h}>{h}</option>
                ))}
              </select>
              <HustypeHint c={c} locked={locked} onPick={(h) => set('house_type', h)} />
            </label>
            <div className="span2">
              <HustypeBeskrivelse houseType={c.house_type} />
            </div>
          </section>

          <section className="card grid2">
            <h2 className="span2">Sag</h2>
            <label>
              Besigtigelsesdato
              <input type="date" {...text('inspection_date')} />
            </label>
            <label>
              Løbenummer
              <input {...text('lobenummer')} placeholder="Tildeles ved indberetning" />
            </label>
            <label>
              Ejer / sælger
              <input {...text('owner_name')} autoComplete="off" />
            </label>
            <label>
              Fagperson
              <select {...text('assigned_to')}>
                <option value="">Ingen</option>
                {members.map((m) => (
                  <option key={m.user_id} value={m.user_id}>
                    {m.profile?.full_name || m.profile?.email || 'Ukendt bruger'}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Status
              <select
                value={c.status}
                onChange={(e) => set('status', e.target.value as CaseStatus)}
                disabled={locked}
              >
                {(Object.keys(STATUS_LABEL) as CaseStatus[])
                  .filter((s) => s !== 'indberettet' || c.status === 'indberettet')
                  .map((s) => (
                    <option key={s} value={s}>
                      {STATUS_LABEL[s]}
                    </option>
                  ))}
              </select>
            </label>
          </section>
        </div>

        <div className="col">
          <BbrCard
            bbr={c.bbr}
            loading={bbrLoading}
            error={bbrError}
            canFetch={Boolean(c.dar_adresse_id) && !locked}
            onFetch={() => c.dar_adresse_id && void loadBbr(c.dar_adresse_id)}
            udfyldt={bbrUdfyldt}
            buildings={buildings ?? []}
            locked={locked}
            onChange={(bbr) => setC((prev) => prev && { ...prev, bbr })}
            onAddEgen={(navn) => void addEgenBygning(navn)}
          />

          {c.report_type === 'tilstandsrapport' && <SaelgerCard c={c} onOpen={() => void go('/saelger')} />}

          <section className="card">
            <div className="card-head">
              <h2>Bemærkninger, materialer og tag</h2>
              <button type="button" className={c.rapport ? 'btn' : 'btn primary'} onClick={() => void go('/indhold')}>
                {c.rapport ? 'Åbn' : 'Udfyld'}
              </button>
            </div>
            <IndholdStatus c={c} buildings={buildings ?? []} />
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Bygningsdele og skader</h2>
              <div className="row-gap">
                <button type="button" className="btn" onClick={() => void go('/rapport')}>
                  Rapport (PDF)
                </button>
                <button type="button" className="btn primary" onClick={() => void go('/skader')}>
                  {damageCount ? 'Åbn skader' : locked ? 'Se skader' : 'Registrér skader'}
                </button>
              </div>
            </div>
            <p className="muted" style={{ margin: 0 }}>
              {damageCount ? `${damageCount} skade${damageCount > 1 ? 'r' : ''} registreret.` : 'Ingen skader registreret endnu.'}
            </p>
          </section>

          {id && (
            <section className="card">
              <div className="card-head">
                <h2>Visuel rapport</h2>
                <button type="button" className="btn" onClick={() => void go('/visuel')}>
                  Åbn
                </button>
              </div>
              <p className="muted" style={{ margin: 0 }}>
                Del rapporten med fotos som et link, som køber og mægler kan åbne på mobilen.
              </p>
            </section>
          )}
        </div>
      </div>

      {id && c.status === 'kladde' && (
        <button type="button" className="btn danger" onClick={() => void onDelete()}>
          Slet kladde
        </button>
      )}
    </form>
    </>
  )
}

function SaelgerCard({ c, onOpen }: { c: Case; onOpen: () => void }) {
  const st = saelgerStatus(c.saelger)
  const started = st.besvaret > 0
  return (
    <section className="card">
      <div className="card-head">
        <h2>Sælgeroplysninger</h2>
        <button type="button" className={started ? 'btn' : 'btn primary'} onClick={onOpen}>
          {started ? 'Åbn' : 'Udfyld'}
        </button>
      </div>
      <p className="muted" style={{ margin: 0 }}>
        {started ? `${st.besvaret} af ${st.ialt} spørgsmål besvaret` : 'Ikke udfyldt endnu.'}
        {started && (st.underskrevet ? ' · underskrevet af sælger' : ' · mangler underskrift')}
      </p>
    </section>
  )
}

function HustypeHint({ c, locked, onPick }: { c: Case; locked: boolean; onPick: (h: string) => void }) {
  const forslag = foreslaaHustype(c.bbr?.bygninger.length ? withLitra(c.bbr.bygninger)[0] : undefined)
  const gammel = c.house_type && !HOUSE_TYPE_NAMES.includes(c.house_type) ? findHustype(c.house_type)?.navn : undefined
  if (locked) return null
  if (gammel)
    return (
      <span className="small muted">
        Hustypen har fået nyt navn.{' '}
        <button type="button" className="link" onClick={() => onPick(gammel)}>
          Skift til "{gammel}"
        </button>
      </span>
    )
  if (forslag && forslag !== c.house_type)
    return (
      <span className="small muted">
        Forslag ud fra BBR:{' '}
        <button type="button" className="link" onClick={() => onPick(forslag)}>
          {forslag}
        </button>
      </span>
    )
  return null
}

function IndholdStatus({ c, buildings }: { c: Case; buildings: import('../lib/types').CaseBuilding[] }) {
  const mangler = manglerIndhold(c.rapport, buildings, c.house_type)
  if (!mangler.length) return <p className="ok-text" style={{ margin: 0 }}>Alt er udfyldt.</p>
  return (
    <p className="muted" style={{ margin: 0 }}>
      Mangler: {mangler.map((m) => m.titel.toLowerCase()).join(', ')}.
    </p>
  )
}
