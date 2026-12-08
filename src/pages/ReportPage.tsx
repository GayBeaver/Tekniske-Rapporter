import { useEffect, useState, type ReactNode } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { db } from '../lib/db'
import { anvendelse } from '../lib/bbr'
import { BYGNINGSDELE, damageNumbers, sortedBuildings, sortedRooms } from '../lib/damages'
import { formatDate } from '../lib/format'
import { usePhotoUrls } from '../lib/usePhotoUrls'
import { MarkedImage, sortBySlags } from '../visuel/Marker'
import { nummereret, SAELGER_INTRO_AFSNIT, tomSaelger, visUddyb } from '../lib/saelger'
import {
  brugtHus,
  gyldigTil,
  HVAD_KIGGES_EFTER,
  KORT_SIGT,
  materialerIntro,
  OM_ORDNINGEN,
  omRapporten,
  RAPPORTEN,
  skadesoversigtIntro,
  VURDERING_FORKLARING,
  VURDERING_IKON,
  VURDERING_TITEL,
  vurderingIntro,
} from '../lib/reportTexts'
import { findHustype, HUSTYPE_INTRO_AFSNIT, opmaerksomhedIntro, opmaerksomhedspunkter } from '../lib/hustyper'
import { BEMAERKNING_TEKSTER, manglerIndhold, MATERIAL_KATEGORIER, materialTekst, medStandard, RESTLEVETID_TEKST } from '../lib/rapport'
import { CaseSteps } from '../components/CaseSteps'
import {
  REPORT_LABEL,
  type Afgraensning,
  type BbrBygning,
  type Bygningsdel,
  type Case,
  type CaseBuilding,
  type Company,
  type Damage,
  type DamagePhoto,
  type Profile,
  type RapportData,
  type ReportType,
  type Vurdering,
} from '../lib/types'
import '../report.css'

/** Overskrifter for de udvendige bygningsdele, skrevet som i styrelsens skema. */
const DEL_TITEL: Record<Bygningsdel, string> = {
  tag: 'TAG',
  ydervaegge: 'YDERVÆGGE',
  doere_vinduer_porte: 'DØRE/VINDUER/PORTE',
  fundament_sokkel: 'FUNDAMENT/SOKKEL',
}

const MAANEDER = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december']
/** "15. juli 2026", som på forsiden af en byggeteknisk rapport. */
function langDato(iso: string | null | undefined) {
  if (!iso) return ''
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return `${d}. ${MAANEDER[m - 1]} ${y}`
}

/**
 * Rapporten som en side, der er lavet til at blive udskrevet eller gemt som PDF (A4).
 * Opbygning, rækkefølge og faste tekster følger styrelsens skema (Husweb-rapporterne, version 10.0),
 * så udkastet ligner den rapport, der dannes ved indberetning. Byggeteknisk rapport følger Husweb's byggetekniske udgave.
 * Bruger kun lokale data, så den virker også uden net (fotos skal dog være hentet én gang).
 */
export function ReportPage() {
  const { id: caseId } = useParams()
  const navigate = useNavigate()
  const { activeCompany } = useAuth()
  const [visFotos, setVisFotos] = useState(false)
  const data = useLiveQuery(async () => {
    if (!caseId) return null
    const c = await db.cases.get(caseId)
    if (!c) return null
    const [buildings, rooms, damages, photos, fagperson] = await Promise.all([
      db.case_buildings.where('case_id').equals(caseId).toArray(),
      db.case_rooms.where('case_id').equals(caseId).toArray(),
      db.damages.where('case_id').equals(caseId).toArray(),
      db.damage_photos.where('case_id').equals(caseId).toArray(),
      c.assigned_to ? db.profiles.get(c.assigned_to) : Promise.resolve(undefined),
    ])
    return { c, buildings: sortedBuildings(buildings), rooms: sortedRooms(rooms), damages, photos, fagperson }
  }, [caseId])
  const photoUrls = usePhotoUrls(visFotos ? data?.photos : undefined)

  const c = data?.c
  useEffect(() => {
    if (!c) return
    // Titlen bliver filnavnet, når rapporten gemmes som PDF.
    const old = document.title
    document.title = [REPORT_LABEL[c.report_type], c.address_text, c.lobenummer].filter(Boolean).join(' - ')
    return () => {
      document.title = old
    }
  }, [c])

  if (data === undefined) return <p className="muted">Indlæser…</p>
  if (!data || !c) return <p>Sagen findes ikke.</p>
  const { buildings, rooms, damages, photos, fagperson } = data
  const company = activeCompany
  const type = c.report_type
  const tilstand = type === 'tilstandsrapport'
  const bbrById = new Map((c.bbr?.bygninger ?? []).map((b) => [b.id_lokalId, b]))
  const numbers = damageNumbers(buildings, rooms, damages)
  const main = mainBbr(buildings, bbrById) ?? c.bbr?.bygninger[0]
  const draft = c.status !== 'indberettet'
  const photosOf = (d: Damage) =>
    visFotos ? sortBySlags(photos.filter((p) => p.damage_id === d.id).sort((a, b) => a.sort - b.sort)) : []
  const loading = visFotos && photos.length > 0 && photos.some((p) => photoUrls[p.id] === undefined)
  const rapport = medStandard(c.rapport)
  const mangler = manglerIndhold(c.rapport, buildings, c.house_type)
  const byggeaar = main?.byg026Opfoerelsesaar ?? null
  // Sidefod med rapport og adresse på hver side (kun ved udskrift); sidetal står i højre side.
  const fod = [draft ? 'Udkast' : null, REPORT_LABEL[type], c.address_text, c.lobenummer].filter(Boolean).join(' · ').replace(/["\\]/g, '')

  return (
    <>
      <CaseSteps caseId={c.id} current="rapport" />
      <div className="report-wrap">
        <div className="report-toolbar no-print">
          <button type="button" className="btn big" onClick={() => navigate(`/sager/${c.id}`)}>
            Tilbage til sagen
          </button>
          <button type="button" className="btn big" onClick={() => navigate(`/sager/${c.id}/visuel`)}>
            Visuel rapport (link)
          </button>
          <label className="check report-photos-toggle">
            <input type="checkbox" checked={visFotos} onChange={(e) => setVisFotos(e.target.checked)} />
            Vis fotos ved skaderne
          </label>
          <span className="spacer" />
          {loading && <span className="muted small">Henter fotos…</span>}
          <button type="button" className="btn primary big" onClick={() => window.print()} disabled={loading}>
            Gem som PDF / udskriv
          </button>
        </div>
        <p className="notice no-print report-tip">
          {tilstand ? (
            <>
              Dette er et <strong>udkast</strong> i samme opbygning som styrelsens skema. Den officielle tilstandsrapport dannes af
              Erhvervsstyrelsens system, når sagen indberettes.{' '}
            </>
          ) : (
            <>
              Byggeteknisk rapport i samme opbygning som Husweb: uden sælgeroplysninger, gyldighedsperiode og afsnittene om
              huseftersynsordningen.{' '}
            </>
          )}
          Vælg <strong>Gem som PDF</strong> som printer, og slå "Sidehoved og sidefod" fra.
        </p>

        <style>{`@page { @bottom-left { content: "${fod}"; font-size: 7.5pt; color: #555; } @bottom-right { content: counter(page) "/" counter(pages); font-size: 7.5pt; color: #555; } }`}</style>
        <article className={`report report-${type}`}>
          <Forside c={c} company={company} fagperson={fagperson} main={main} draft={draft} />

          <section className="r-section r-page-start">
            <h2 className="r-h">Det skal du vide om {RAPPORTEN[type]}</h2>
            <div className="r-cols">
              {omRapporten(type).map((t, i) => (
                <div key={i}>
                  <span className="r-icon" aria-hidden="true">
                    {IKONER[i]}
                  </span>
                  <p>{t}</p>
                </div>
              ))}
            </div>
            <div className="r-box-y">
              <h3 className="r-h3">Hvad kigger den bygningssagkyndige efter?</h3>
              {HVAD_KIGGES_EFTER.tekst.map((t) => (
                <div key={t}>{t}</div>
              ))}
              <p className="r-mt">
                <strong>{HVAD_KIGGES_EFTER.ikkeIntro}</strong>
                <br />
                {HVAD_KIGGES_EFTER.ikke.join(' • ')}
              </p>
            </div>
            <div className="r-box-g">
              <h3 className="r-h3">Når du køber et brugt hus</h3>
              {brugtHus(type).map((t) => (
                <p key={t}>{t}</p>
              ))}
            </div>
          </section>

          <HustypeSection c={c} r={rapport} byggeaar={byggeaar} type={type} />

          <BygningerSection type={type} buildings={buildings} bbrById={bbrById} />

          <BemaerkningerSection r={rapport} buildings={buildings} type={type} />

          {/* Skadesoversigt */}
          <section className="r-section r-page-start">
            <h2 className="r-h">Skadesoversigt</h2>
            <div className="r-box-t">
              {skadesoversigtIntro(type).map((t) => (
                <p key={t.tekst}>{t.fed ? <strong>{t.tekst}</strong> : t.tekst}</p>
              ))}
            </div>
            <div className="r-box-g">
              <h3 className="r-h3">Sådan fungerer vurderingssystemet</h3>
              {vurderingIntro(type).map((t) => (
                <p key={t}>{t}</p>
              ))}
              <div className="r-legend">
                {(Object.keys(VURDERING_TITEL) as Vurdering[]).map((v) => (
                  <div key={v} className="r-legend-row">
                    <VurderingIkon v={v} stor />
                    <div>
                      <strong>{VURDERING_TITEL[v]}</strong>
                      <div>{VURDERING_FORKLARING[v]}</div>
                    </div>
                  </div>
                ))}
              </div>
              <p>
                <strong>Kort sigt</strong> {KORT_SIGT.replace(/^Kort sigt /, '')}
              </p>
            </div>
            {damages.length === 0 && <p className="muted">Der er ikke registreret skader.</p>}
          </section>

          {buildings.map((b) => (
            <BuildingDamages
              key={b.id}
              b={b}
              rooms={rooms.filter((r) => r.building_id === b.id)}
              damages={damages.filter((d) => d.building_id === b.id)}
              numbers={numbers}
              photosOf={photosOf}
              photoUrls={photoUrls}
            />
          ))}

          {tilstand && <SaelgerSection c={c} />}

          {draft && mangler.length > 0 && (
            <section className="r-section r-missing no-print">
              <h2 className="r-h">Det mangler i udkastet</h2>
              <p>Udfyld disse oplysninger på sagen, før rapporten er komplet (afsnittet kommer ikke med, når rapporten gemmes som PDF):</p>
              <ul>
                {mangler.map((m) => (
                  <li key={m.titel}>
                    <strong>{m.titel}:</strong> {m.tekst}
                  </li>
                ))}
              </ul>
            </section>
          )}

          {tilstand &&
            OM_ORDNINGEN.map((sec) => (
              <section key={sec.titel} className={`r-section r-info ${sec.nySide ? 'r-page-start' : ''}`}>
                <h2 className="r-h r-h-info">{sec.titel}</h2>
                {sec.afsnit.map((a, j) => (
                  <div key={j} className="r-info-block">
                    {a.overskrift && <h3 className="r-h4">{a.overskrift}</h3>}
                    {a.tekst?.map((t) => (
                      <p key={t}>{t}</p>
                    ))}
                    {a.punkter && (
                      <ul>
                        {a.punkter.map((t) => (
                          <li key={t}>{t}</li>
                        ))}
                      </ul>
                    )}
                  </div>
                ))}
              </section>
            ))}

          <Udarbejdet c={c} company={company} fagperson={fagperson} tilstand={tilstand} />

          <MaterialerSection r={rapport} buildings={buildings} type={type} />
        </article>
      </div>
    </>
  )
}

// ---------------------------------------------------------------- Forside

function Forside({
  c,
  company,
  fagperson,
  main,
  draft,
}: {
  c: Case
  company: Company | null | undefined
  fagperson: Profile | undefined
  main: BbrBygning | undefined
  draft: boolean
}) {
  const tilstand = c.report_type === 'tilstandsrapport'
  return (
    <section className="r-cover">
      <div className="r-cover-top">
        <div className="r-company">{company?.name}</div>
        {draft && <div className="r-draft">Udkast – ikke indberettet</div>}
      </div>
      <div className="r-cover-panel">
        <svg className="r-cover-art" viewBox="0 0 200 130" aria-hidden="true">
          <path d="M30 70 L100 18 L170 70" fill="none" stroke="#2f2f2f" strokeWidth="9" strokeLinecap="round" strokeLinejoin="round" />
          <path d="M48 62 V112 H152 V62" fill="none" stroke="#2f2f2f" strokeWidth="7" strokeLinejoin="round" />
          <rect x="88" y="78" width="24" height="34" fill="none" stroke="#2f2f2f" strokeWidth="5" />
          <path d="M22 118 H178" stroke="var(--r-yellow)" strokeWidth="9" strokeLinecap="round" />
        </svg>
        <div className="r-cover-title">
          <h1 className="r-title">{REPORT_LABEL[c.report_type]}</h1>
          <div className="r-rule" />
        </div>
      </div>
      <div className="r-cover-info">
        <p className="r-address">
          {c.address_text}
          {c.postnr || c.city ? ` - ${[c.postnr, c.city].filter(Boolean).join(' ')}` : ''}
        </p>
        {tilstand ? (
          <div>
            <strong>GYLDIGHEDSPERIODE:</strong>{' '}
            {c.inspection_date ? `${formatDate(c.inspection_date)} - ${formatDate(gyldigTil(c.inspection_date))}` : '–'}
          </div>
        ) : (
          <div>
            <strong>BESIGTIGELSE:</strong> {langDato(c.inspection_date) || '–'}
          </div>
        )}
        <div>
          <strong>LØBENUMMER:</strong> {c.lobenummer || 'Tildeles ved indberetning'}
        </div>
      </div>

      <div className="r-boxes">
        <div className="r-box">
          <h2>Ejendomsinformation</h2>
          <Field label="Ejendomstype" value={c.house_type ?? (main ? anvendelse(main.byg021BygningensAnvendelse) : null)} />
          <Field label="Byggeår" value={main?.byg026Opfoerelsesaar ? String(main.byg026Opfoerelsesaar) : null} />
          <Field label="Kommune- og BFE nr." value={[c.kommunekode, c.bfe_nr].filter(Boolean).join('-') || null} />
          <Field label="Ejer / sælger" value={c.owner_name} />
        </div>
        <div className="r-box">
          <h2>Denne rapport er udarbejdet af:</h2>
          <FagpersonFields company={company} fagperson={fagperson} />
        </div>
      </div>
    </section>
  )
}

function FagpersonFields({ company, fagperson }: { company: Company | null | undefined; fagperson: Profile | undefined }) {
  return (
    <>
      <Field label="Bygningssagkyndig" value={fagpersonNavn(fagperson)} />
      <Field label="Firma" value={company?.name} />
      <Field label="Adresse" value={firmaAdresse(company)} />
      <Field label="Telefon" value={fagperson?.phone || company?.phone || null} />
      <Field label="E-mail" value={fagperson?.email || company?.email || null} />
    </>
  )
}

const fagpersonNavn = (p: Profile | undefined) => p?.full_name || p?.email || null
const firmaAdresse = (co: Company | null | undefined) =>
  [co?.address, [co?.postnr, co?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || null

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="r-field">
      <span>{label}:</span>
      <div>{value || '–'}</div>
    </div>
  )
}

/** Små stregikoner til "Det skal du vide om …" (egne tegninger). */
const IKONER: ReactNode[] = [
  <svg key="0" viewBox="0 0 24 24"><path d="M4 11 12 4l8 7v9H4z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /><path d="M9 15l2 2 4-4" fill="none" stroke="#fff" strokeWidth="2" strokeLinecap="round" /></svg>,
  <svg key="1" viewBox="0 0 24 24"><path d="M2 13 7 9l5 4v7H2zM12 13l5-4 5 4v7H12z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /></svg>,
  <svg key="2" viewBox="0 0 24 24"><path d="M2 12s4-6 10-6 10 6 10 6-4 6-10 6S2 12 2 12z" fill="none" stroke="#fff" strokeWidth="2" /><circle cx="12" cy="12" r="3" fill="#fff" /></svg>,
  <svg key="3" viewBox="0 0 24 24"><path d="M3 12V4h8l10 10-8 8z" fill="none" stroke="#fff" strokeWidth="2" strokeLinejoin="round" /><circle cx="7.5" cy="8.5" r="1.6" fill="#fff" /></svg>,
]

/** Vurderingen som lille hus med RØD/GUL/GRÅ/?, som i styrelsens skema. */
function VurderingIkon({ v, stor = false }: { v: Vurdering; stor?: boolean }) {
  return (
    <span className={`r-vi r-vi-${v} ${stor ? 'stor' : ''}`} title={VURDERING_TITEL[v]}>
      <svg viewBox="0 0 40 34" aria-hidden="true">
        <path d="M20 2 38 16H33V32H7V16H2z" />
      </svg>
      <span>{VURDERING_IKON[v]}</span>
    </span>
  )
}

// ---------------------------------------------------------------- Bygninger

function BygningerSection({ type, buildings, bbrById }: { type: ReportType; buildings: CaseBuilding[]; bbrById: Map<string, BbrBygning> }) {
  const tal = (n: number | null | undefined) => (n ? String(n) : '-')
  return (
    <section className="r-section r-page-start">
      <h2 className="r-h">Bygninger i {RAPPORTEN[type]}</h2>
      {buildings.length === 0 ? (
        <p className="muted">Der er ikke registreret bygninger på sagen.</p>
      ) : (
        <table className="r-table r-byg">
          <thead>
            <tr>
              <th rowSpan={2}>Litra</th>
              <th rowSpan={2}>Anvendelse</th>
              <th rowSpan={2}>Opført</th>
              <th colSpan={2}>Bebygget areal m2</th>
              <th rowSpan={2}>Etager udover kælder</th>
              <th rowSpan={2}>Udnyttet tagetage m2</th>
              <th colSpan={2}>Brutto etageareal m2</th>
            </tr>
            <tr className="r-byg-sub">
              <th>Total</th>
              <th>Kælder</th>
              <th>Bolig</th>
              <th>Erhverv</th>
            </tr>
          </thead>
          <tbody>
            {buildings.map((b) => {
              const r = b.bbr_bygning_id ? bbrById.get(b.bbr_bygning_id) : undefined
              return (
                <tr key={b.id}>
                  <td>{b.litra}</td>
                  <td>{b.navn || (r ? anvendelse(r.byg021BygningensAnvendelse) : '')}</td>
                  <td>{r?.byg026Opfoerelsesaar ?? '-'}</td>
                  <td>{tal(r?.byg041BebyggetAreal)}</td>
                  <td>-</td>
                  <td>{tal(r?.byg054AntalEtager)}</td>
                  <td>-</td>
                  <td>{tal(r?.byg039BygningensSamledeBoligAreal)}</td>
                  <td>-</td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}

// ---------------------------------------------------------------- Skader

function BuildingDamages({
  b,
  rooms,
  damages,
  numbers,
  photosOf,
  photoUrls,
}: {
  b: CaseBuilding
  rooms: ReturnType<typeof sortedRooms>
  damages: Damage[]
  numbers: Map<string, number>
  photosOf: (d: Damage) => DamagePhoto[]
  photoUrls: Record<string, string | null>
}) {
  const name = (b.navn || 'bygning').toUpperCase()
  const outside = BYGNINGSDELE.map((del) => ({
    title: (
      <>
        {name} - {DEL_TITEL[del]}
      </>
    ),
    key: del as string,
    rows: damages.filter((d) => d.placering === 'udvendig' && d.bygningsdel === del),
  })).filter((g) => g.rows.length)
  const inside = rooms
    .map((r) => ({
      title: (
        <>
          {name} <span className="r-sub-room">- {[r.etage, r.navn].filter(Boolean).join(' - ')}</span>
        </>
      ),
      key: r.id,
      rows: damages.filter((d) => d.room_id === r.id),
    }))
    .filter((g) => g.rows.length)
  if (!outside.length && !inside.length) return null
  const block = (heading: string, groups: typeof outside, nySide: boolean) =>
    groups.length > 0 && (
      <section className={`r-section r-damages ${nySide ? 'r-page-start' : ''}`}>
        <h2 className="r-band">{heading}</h2>
        {groups.map((g) => (
          <DamageTable key={g.key} title={g.title} rows={g.rows} numbers={numbers} photosOf={photosOf} photoUrls={photoUrls} />
        ))}
      </section>
    )
  return (
    <>
      {block(`Skader uden på ${name}`, outside, true)}
      {block(`Skader inde i ${name}`, inside, !outside.length)}
    </>
  )
}

function DamageTable({
  title,
  rows,
  numbers,
  photosOf,
  photoUrls,
}: {
  title: ReactNode
  rows: Damage[]
  numbers: Map<string, number>
  photosOf: (d: Damage) => DamagePhoto[]
  photoUrls: Record<string, string | null>
}) {
  const sorted = [...rows].sort((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0))
  return (
    <table className="r-table r-dmg">
      <colgroup>
        <col style={{ width: '6%' }} />
        <col style={{ width: '10%' }} />
        <col style={{ width: '29%' }} />
        <col style={{ width: '27%' }} />
        <col style={{ width: '28%' }} />
      </colgroup>
      <thead>
        <tr className="r-sub">
          <th colSpan={5}>{title}</th>
        </tr>
        <tr className="r-colhead">
          <th className="c-nr">Nr.</th>
          <th>Vurdering</th>
          <th>Skade</th>
          <th>Risiko</th>
          <th>Bemærkning</th>
        </tr>
      </thead>
      {sorted.map((d) => {
        const ph = photosOf(d)
        return (
          <tbody key={d.id} className="r-dmg-row">
            <tr>
              <td className="c-nr">{numbers.get(d.id)}</td>
              <td className="c-v">
                <VurderingIkon v={d.vurdering} />
              </td>
              <td>{d.skade}</td>
              <td>{d.risiko || '-'}</td>
              <td>{d.bemaerkning || '-'}</td>
            </tr>
            {ph.length > 0 && (
              <tr className="r-photos-row">
                <td />
                <td colSpan={4}>
                  <div className="r-photos">
                    {ph.map((p) => (
                      <figure key={p.id}>
                        {photoUrls[p.id] ? (
                          p.slags === 'oversigt' && p.markering ? (
                            <MarkedImage src={photoUrls[p.id]!} alt={p.tekst ?? ''} markering={p.markering} className="r-mk" />
                          ) : (
                            <img src={photoUrls[p.id]!} alt={p.tekst ?? ''} />
                          )
                        ) : (
                          <div className="r-photo-missing">Foto ikke hentet</div>
                        )}
                        {p.tekst && <figcaption>{p.tekst}</figcaption>}
                      </figure>
                    ))}
                  </div>
                </td>
              </tr>
            )}
          </tbody>
        )
      })}
    </table>
  )
}

/** Hovedbygningen: den første bygning med BBR-data (sorteret efter litra/rækkefølge). */
function mainBbr(buildings: CaseBuilding[], byId: Map<string, BbrBygning>) {
  for (const b of buildings) {
    const r = b.bbr_bygning_id ? byId.get(b.bbr_bygning_id) : undefined
    if (r) return r
  }
  return undefined
}

// ---------------------------------------------------------------- Sælgeroplysninger

function SaelgerSection({ c }: { c: Case }) {
  const s = c.saelger ?? tomSaelger()
  const empty = !c.saelger || Object.values(s.svar).every((v) => !v)
  return (
    <section className="r-section r-page-start r-saelger">
      <h2 className="r-h">Sælgeroplysninger</h2>
      {SAELGER_INTRO_AFSNIT.map((t) => (
        <p key={t}>{t}</p>
      ))}
      {empty ? (
        <p className="muted">Sælgeroplysningerne er ikke udfyldt.</p>
      ) : (
        <>
          {nummereret(s).map((a) => (
            <table key={a.titel} className="r-table r-sp">
              <colgroup>
                <col style={{ width: '9%' }} />
                <col />
                <col style={{ width: '40%' }} />
              </colgroup>
              <thead>
                <tr className="r-colhead">
                  <th colSpan={2}>{a.titel.toUpperCase()}</th>
                  <th>SVAR</th>
                </tr>
              </thead>
              <tbody>
                {a.spoergsmaal.map((q) => (
                  <tr key={q.id}>
                    <td>{q.nr}</td>
                    <td>{q.tekst}</td>
                    <td>
                      {s.svar[q.id] || '-'}
                      {visUddyb(q, s) && s.uddyb[q.id] && <div className="r-sp-uddyb">{s.uddyb[q.id]}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
          <table className="r-table r-sp">
            <thead>
              <tr className="r-colhead">
                <th>YDERLIGERE BEMÆRKNINGER</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{s.yderligere || '-'}</td>
              </tr>
            </tbody>
          </table>
        </>
      )}
      <div className="r-sign">
        <div>
          <span className="r-small">Dato</span>
          <div>{formatDate(s.dato) || '–'}</div>
        </div>
        <div>
          <span className="r-small">Underskrift – ejer/sælger</span>
          {s.underskrift ? <img src={s.underskrift} alt="" className="r-sign-img" /> : <div className="r-sign-line" />}
          <div>{s.navn || c.owner_name || ''}</div>
        </div>
        <div>
          <span className="r-small">Sælger var til stede</span>
          <div>{s.til_stede ? 'Ja' : 'Nej'}</div>
        </div>
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Udarbejdet af

function Udarbejdet({
  c,
  company,
  fagperson,
  tilstand,
}: {
  c: Case
  company: Company | null | undefined
  fagperson: Profile | undefined
  tilstand: boolean
}) {
  const linjer: [string, string | null | undefined][] = [
    ['Firma', company?.name],
    ['Beskikket bygningssagkyndig', fagpersonNavn(fagperson)],
    ['Adresse', firmaAdresse(company)],
    ['Telefon', fagperson?.phone || company?.phone],
    ['E-mail', fagperson?.email || company?.email],
    ['Den beskikkede bygningssagkyndige har en samarbejdsaftale med', null],
    ['Besigtigelsesdato', formatDate(c.inspection_date)],
  ]
  return (
    <section className={`r-section r-signoff ${tilstand ? '' : 'r-page-start'}`}>
      <div className="r-box-g">
        <h2 className="r-h3">Denne rapport er udarbejdet af:</h2>
        {linjer.map(([k, v]) => (
          <div key={k} className={k.startsWith('Den beskikkede') ? 'r-mt' : k === 'Besigtigelsesdato' ? 'r-mt' : ''}>
            {k}: {v || '–'}
          </div>
        ))}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Hustype, opmærksomhedspunkter og tag

function HustypeSection({ c, r, byggeaar, type }: { c: Case; r: RapportData; byggeaar: number | null; type: ReportType }) {
  const h = findHustype(c.house_type)
  const punkter = opmaerksomhedspunkter(r, byggeaar)
  const tag = r.tag_levetid.filter((t) => t.type)
  const nu = new Date().getFullYear()
  return (
    <>
      {h && (
        <section className="r-section r-page-start r-grey">
          <h2 className="r-h">Hustypebeskrivelse</h2>
          <div className="r-box-y r-box-white">
            {HUSTYPE_INTRO_AFSNIT.map((t) => (
              <p key={t}>{t}</p>
            ))}
          </div>
          <h3 className="r-h3">Kendetegn og byggeteknik</h3>
          <p className="r-hustype-navn">{h.navn}</p>
          {h.kendetegn.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </section>
      )}
      <section className="r-section r-page-start r-grey">
        <h2 className="r-h">Opmærksomhedspunkter</h2>
        <div className="r-box-y r-box-white">
          <h3 className="r-h3">Om opmærksomhedspunkter</h3>
          {opmaerksomhedIntro(type).map((t) => (
            <p key={t}>{t}</p>
          ))}
        </div>
        <div className="r-punkter">
          {punkter.map((p) => (
            <div key={p.titel} className="r-punkt">
              <span className="r-icon small" aria-hidden="true" />
              <div>
                <strong>{p.titel}</strong>
                <p>{p.tekst}</p>
              </div>
            </div>
          ))}
        </div>
      </section>
      {tag.length > 0 && (
        <section className="r-section r-page-start">
          <div className="r-box-g">
            <h2 className="r-h3">Tagets restlevetid</h2>
            {RESTLEVETID_TEKST.map((t, i) => (
              <p key={i} className={i === RESTLEVETID_TEKST.length - 1 || i === 3 ? 'r-strong' : ''}>
                {t}
              </p>
            ))}
          </div>
          {tag.map((t) => {
            const slut = t.etableret && t.levetid ? t.etableret + t.levetid : null
            return (
              <div key={t.id} className="r-tag">
                <div className="r-tag-title">
                  {t.del} - {t.type}
                </div>
                {slut && t.etableret ? (
                  <>
                    <div className="r-tag-bar">
                      <div
                        className={`r-tag-fill ${nu > slut ? 'over' : ''}`}
                        style={{ width: `${Math.min(100, Math.max(0, ((nu - t.etableret) / (slut - t.etableret)) * 100))}%` }}
                      />
                      {nu <= slut && <div className="r-tag-nu" style={{ left: `${((nu - t.etableret) / (slut - t.etableret)) * 100}%` }} />}
                    </div>
                    <div className="r-tag-scale">
                      <span>Etableret {t.etableret}</span>
                      <span>Statistisk levetid {t.levetid} år · nu {nu}</span>
                      <span>{nu > slut ? `Udløb af statistisk levetid ${slut}` : `Udløb af statistisk levetid ${slut}`}</span>
                    </div>
                  </>
                ) : (
                  <p className="r-small">Oplægningstidspunktet er ukendt, så den statistiske restlevetid kan ikke beregnes.</p>
                )}
              </div>
            )
          })}
        </section>
      )}
    </>
  )
}

// ---------------------------------------------------------------- Bemærkninger

function BemaerkningerSection({ r, buildings, type }: { r: RapportData; buildings: CaseBuilding[]; type: ReportType }) {
  const T = BEMAERKNING_TEKSTER
  const navn = (id: string | null) => buildings.find((b) => b.id === id)?.navn || null
  const udfyldt = (rows: Afgraensning[]) => rows.filter((a) => a.tekst.trim() || a.del.trim())
  /** Grupperet pr. bygning som i Husweb: "Beboelse" og derunder "Tag: …". */
  const grupperet = (rows: Afgraensning[]) => {
    const g = new Map<string, string[]>()
    for (const a of udfyldt(rows)) {
      const k = navn(a.building_id) ?? 'Ejendommen'
      const linje = [a.del.trim(), a.tekst.trim()].filter(Boolean).join(': ')
      g.set(k, [...(g.get(k) ?? []), linje])
    }
    return [...g.entries()]
  }
  const liste = (rows: Afgraensning[], ingen: string) => {
    const g = grupperet(rows)
    if (!g.length) return <p className="r-strong">{ingen}</p>
    return g.map(([b, linjer]) => (
      <div key={b} className="r-mt">
        <div className="r-strong">{b}</div>
        {linjer.map((l, i) => (
          <div key={i}>{l}</div>
        ))}
      </div>
    ))
  }
  const termo = buildings.filter((b) => r.termoruder.includes(b.id))
  const undtaget = r.undtaget.filter((u) => u.navn.trim() || u.tekst.trim())
  const energi = r.energimaerke?.nr
    ? `Der forelå energimærke med nr. ${r.energimaerke.nr}${r.energimaerke.fra ? `, gyldigt fra ${formatDate(r.energimaerke.fra)}` : ''}${r.energimaerke.til ? ` til ${formatDate(r.energimaerke.til)}` : ''}.`
    : null
  const tidligere = type === 'tilstandsrapport' ? 'tilstandsrapporter' : 'byggetekniske rapporter'
  const boks = (titel: string, tekst: string, indhold: ReactNode) => (
    <div className="r-box-y r-bem">
      <h3 className="r-h3">{titel}</h3>
      <p className="r-italic">{tekst}</p>
      {indhold}
    </div>
  )
  return (
    <section className="r-section">
      <h2 className="r-h">Bemærkninger</h2>
      <p>
        {T.intro[0]}
        <br />
        <strong>{T.intro[1]}</strong>
      </p>

      {boks(
        T.undtaget.titel,
        T.undtaget.tekst,
        undtaget.length ? (
          undtaget.map((u) => (
            <div key={u.id}>
              <strong>{u.navn || 'Bygning'}:</strong> {u.tekst}
            </div>
          ))
        ) : (
          <p className="r-strong">{T.undtaget.ingen}</p>
        ),
      )}
      {boks(T.ikke_besigtiget.titel, T.ikke_besigtiget.tekst, liste(r.ikke_besigtiget, T.ikke_besigtiget.ingen))}
      {boks(T.utilgaengelig.titel, T.utilgaengelig.tekst, liste(r.utilgaengelig, T.utilgaengelig.ingen))}
      {termo.length > 0 &&
        boks(
          T.termoruder.titel,
          T.termoruder.tekst,
          termo.map((b) => (
            <div key={b.id} className="r-strong">
              {b.navn}
            </div>
          )),
        )}
      {boks(
        T.bbr.titel,
        T.bbr.tekst,
        udfyldt(r.bbr_afvigelser).length ? (
          udfyldt(r.bbr_afvigelser).map((a) => (
            <div key={a.id}>
              {navn(a.building_id) ? <strong>{navn(a.building_id)}: </strong> : null}
              {a.tekst}
            </div>
          ))
        ) : (
          <p className="r-strong">{T.bbr.ingen}</p>
        ),
      )}
      <div className="r-box-t r-bem">
        <h3 className="r-h3">Følgende materiale forelå:</h3>
        <div>{r.bbr_meddelelse ? `BBR-ejermeddelelse ${formatDate(r.bbr_meddelelse)}` : 'BBR-ejermeddelelse: ikke oplyst'}</div>
        <div>
          {r.tidligere_rapport ? `Tidligere ${tidligere.replace(/er$/, '')}: lb.nr. ${r.tidligere_rapport}` : `Der findes ingen tidligere ${tidligere} på ejendommen`}
        </div>
        {r.andre_bygningsoplysninger && (
          <>
            <div>Andre bygningsoplysninger:</div>
            <div style={{ whiteSpace: 'pre-wrap' }}>{r.andre_bygningsoplysninger}</div>
          </>
        )}
      </div>
      <div className="r-box-g r-bem">
        <h3 className="r-h3">Øvrige oplysninger:</h3>
        {r.verdenshjoerner && (
          <>
            <div>Verdenshjørner:</div>
            <p>{r.verdenshjoerner}</p>
          </>
        )}
        {energi && <p>{energi}</p>}
        {r.oevrige && <p style={{ whiteSpace: 'pre-wrap' }}>{r.oevrige}</p>}
        {!r.verdenshjoerner && !energi && !r.oevrige && <p>Ingen øvrige oplysninger.</p>}
      </div>
    </section>
  )
}

// ---------------------------------------------------------------- Materialer

function MaterialerSection({ r, buildings, type }: { r: RapportData; buildings: CaseBuilding[]; type: ReportType }) {
  if (!buildings.length) return null
  const intro = materialerIntro(type)
  return (
    <section className="r-section r-page-start">
      <h2 className="r-h">{intro.titel}</h2>
      {intro.tekst.map((t) => (
        <p key={t}>{t}</p>
      ))}
      {buildings.map((b) => {
        const m = r.materialer[b.id] ?? {}
        return (
          <table key={b.id} className="r-table r-mat">
            <colgroup>
              <col style={{ width: '42%' }} />
              <col />
            </colgroup>
            <thead>
              <tr className="r-sub">
                <th colSpan={2}>{(b.navn || b.litra || 'Bygning').toUpperCase()}</th>
              </tr>
            </thead>
            <tbody>
              {MATERIAL_KATEGORIER.map((k) => (
                <tr key={k.id}>
                  <td className="r-strong">{k.titel}</td>
                  <td>{m[k.id]?.ingen ? '-' : (materialTekst(k, m[k.id]) ?? '-')}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )
      })}
    </section>
  )
}
