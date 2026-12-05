import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { db } from '../lib/db'
import { anvendelse, tag, ydervaeg } from '../lib/bbr'
import { BYGNINGSDELE, damageNumbers, sortedBuildings, sortedRooms } from '../lib/damages'
import { formatDate } from '../lib/format'
import { loadPhoto } from '../lib/photos'
import { nummereret, SAELGER_INTRO, tomSaelger, visUddyb } from '../lib/saelger'
import { BRUGT_HUS, gyldigTil, HVAD_KIGGES_EFTER, KORT_SIGT, OM_ORDNINGEN, OM_RAPPORTEN, SKADESOVERSIGT_INTRO } from '../lib/reportTexts'
import { findHustype, HUSTYPE_INTRO, OPMAERKSOMHED_INTRO, opmaerksomhedspunkter } from '../lib/hustyper'
import { BEMAERKNING_TEKSTER, manglerIndhold, MATERIAL_KATEGORIER, materialTekst, medStandard, RESTLEVETID_TEKST } from '../lib/rapport'
import { CaseSteps } from '../components/CaseSteps'
import {
  BYGNINGSDEL_LABEL,
  REPORT_LABEL,
  VURDERING_LABEL,
  type Afgraensning,
  type BbrBygning,
  type Case,
  type CaseBuilding,
  type RapportData,
  type Damage,
  type DamagePhoto,
  type Vurdering,
} from '../lib/types'

const VURDERING_FORKLARING: Record<Vurdering, string> = {
  kritisk: 'Skader, som allerede har medført eller på kort sigt vil medføre, at bygningsdelens funktion svigter. Svigtet kan give skader på andre bygningsdele.',
  alvorlig: 'Skader, som på længere sigt vil medføre, at bygningsdelens funktion svigter. Svigtet kan give skader på andre bygningsdele.',
  mindre_alvorlig: 'Skader, som ikke har indflydelse på bygningsdelens eller bygningens funktion.',
  mulig: 'Forhold, som bør undersøges nærmere for at afklare, om der er tale om en skade, og hvor alvorlig den er.',
}

/**
 * Rapporten som en side, der er lavet til at blive udskrevet eller gemt som PDF (A4).
 * Bruger kun lokale data, så den virker også uden net (fotos skal dog være hentet én gang).
 */
export function ReportPage() {
  const { id: caseId } = useParams()
  const navigate = useNavigate()
  const { activeCompany } = useAuth()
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
  const photoUrls = usePhotoUrls(data?.photos)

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
  const bbrById = new Map((c.bbr?.bygninger ?? []).map((b) => [b.id_lokalId, b]))
  const numbers = damageNumbers(buildings, rooms, damages)
  const main = mainBbr(buildings, bbrById) ?? c.bbr?.bygninger[0]
  const draft = c.status !== 'indberettet'
  const photosOf = (d: Damage) => photos.filter((p) => p.damage_id === d.id).sort((a, b) => a.sort - b.sort)
  const loading = photos.length > 0 && photos.some((p) => photoUrls[p.id] === undefined)
  const count = (v: Vurdering) => damages.filter((d) => d.vurdering === v).length
  const tilstand = c.report_type === 'tilstandsrapport'
  const rapport = medStandard(c.rapport)
  const mangler = manglerIndhold(c.rapport, buildings, c.house_type)
  const byggeaar = main?.byg026Opfoerelsesaar ?? null
  const fagpersonNavn = fagperson?.full_name || fagperson?.email || null
  const firmaAdresse = [company?.address, [company?.postnr, company?.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || null
  // Sidefod med rapport og adresse på hver side (kun ved udskrift).
  const fod = [REPORT_LABEL[c.report_type], c.address_text, c.lobenummer].filter(Boolean).join(' · ').replace(/["\\]/g, '')

  return (
    <div className="report-wrap">
      <CaseSteps caseId={c.id} current="rapport" />
      <div className="report-toolbar no-print">
        <button type="button" className="btn big" onClick={() => navigate(`/sager/${c.id}`)}>
          Tilbage til sagen
        </button>
        <span className="spacer" />
        {loading && <span className="muted small">Henter fotos…</span>}
        <button type="button" className="btn primary big" onClick={() => window.print()} disabled={loading}>
          Gem som PDF / udskriv
        </button>
      </div>
      <p className="notice no-print report-tip">
        Vælg <strong>Gem som PDF</strong> som printer i udskriftsvinduet. Slå "Sidehoved og sidefod" fra, hvis browseren tilføjer
        dato og adresse i kanten.
      </p>

      <style>{`@page { @bottom-left { content: "${fod}"; font-size: 8pt; color: #6e6359; } }`}</style>
      <article className="report">
        {/* Forside */}
        <section className="r-page r-cover">
          <div className="r-cover-band">
            <div className="r-company">{company?.name}</div>
            {draft && <div className="r-draft">Udkast – ikke indberettet</div>}
          </div>
          <h1 className="r-title">{REPORT_LABEL[c.report_type]}</h1>
          <div className="r-rule" />
          <p className="r-address">
            {c.address_text}
            {c.postnr || c.city ? ` – ${[c.postnr, c.city].filter(Boolean).join(' ')}` : ''}
          </p>
          <dl className="r-meta">
            <dt>Besigtigelsesdato</dt>
            <dd>{formatDate(c.inspection_date) || '–'}</dd>
            {tilstand && c.inspection_date && (
              <>
                <dt>Gyldighedsperiode</dt>
                <dd>
                  {formatDate(c.inspection_date)} – {formatDate(gyldigTil(c.inspection_date))}
                </dd>
              </>
            )}
            <dt>Løbenummer</dt>
            <dd>{c.lobenummer || 'Tildeles ved indberetning'}</dd>
          </dl>

          <div className="r-boxes">
            <div className="r-box">
              <h2>Ejendomsinformation</h2>
              <Field label="Ejendomstype" value={c.house_type ?? (main ? anvendelse(main.byg021BygningensAnvendelse) : null)} />
              <Field label="Byggeår" value={main?.byg026Opfoerelsesaar ? String(main.byg026Opfoerelsesaar) : null} />
              <Field label="Kommune- og BFE-nr." value={[c.kommunekode, c.bfe_nr].filter(Boolean).join(' – ') || null} />
              <Field label="Ejer / sælger" value={c.owner_name} />
            </div>
            <div className="r-box">
              <h2>Rapporten er udarbejdet af</h2>
              <Field label="Bygningssagkyndig" value={fagpersonNavn} />
              <Field label="Firma" value={[company?.name, company?.cvr ? `CVR ${company.cvr}` : null].filter(Boolean).join(', ') || null} />
              <Field label="Adresse" value={firmaAdresse} />
              <Field label="Telefon" value={fagperson?.phone || company?.phone || null} />
              <Field label="E-mail" value={fagperson?.email || company?.email || null} />
            </div>
          </div>
        </section>

        {tilstand && (
          <section className="r-section r-page-start">
            <h2 className="r-h">Det skal du vide om tilstandsrapporten</h2>
            <div className="r-cols">
              {OM_RAPPORTEN.map((x) => (
                <div key={x.titel}>
                  <strong>{x.titel}</strong>
                  <p>{x.tekst}</p>
                </div>
              ))}
            </div>
            <h3 className="r-h3">Hvad kigger den bygningssagkyndige efter?</h3>
            <p>{HVAD_KIGGES_EFTER.tekst}</p>
            <p>
              Eksempler på forhold, der <strong>ikke</strong> kigges på: {HVAD_KIGGES_EFTER.ikke.join(' • ')}.
            </p>
            <h3 className="r-h3">Når du køber et brugt hus</h3>
            <p>{BRUGT_HUS}</p>
          </section>
        )}

        <HustypeSection c={c} r={rapport} byggeaar={byggeaar} />

        {/* Bygninger */}
        <section className="r-section">
          <h2 className="r-h">Bygninger i rapporten</h2>
          {buildings.length === 0 ? (
            <p className="muted">Der er ikke registreret bygninger på sagen.</p>
          ) : (
            <table className="r-table">
              <thead>
                <tr>
                  <th>Litra</th>
                  <th>Bygning</th>
                  <th>Anvendelse (BBR)</th>
                  <th>Opført</th>
                  <th>Bebygget areal</th>
                  <th>Boligareal</th>
                  <th>Samlet areal</th>
                </tr>
              </thead>
              <tbody>
                {buildings.map((b) => {
                  const r = b.bbr_bygning_id ? bbrById.get(b.bbr_bygning_id) : undefined
                  return (
                    <tr key={b.id}>
                      <td>
                        <strong>{b.litra}</strong>
                      </td>
                      <td>{b.navn}</td>
                      <td>{r ? anvendelse(r.byg021BygningensAnvendelse) : '–'}</td>
                      <td>
                        {r?.byg026Opfoerelsesaar ?? '–'}
                        {r?.byg027OmTilbygningsaar ? ` (ombygget ${r.byg027OmTilbygningsaar})` : ''}
                      </td>
                      <td>{r?.byg041BebyggetAreal ? `${r.byg041BebyggetAreal} m²` : '–'}</td>
                      <td>{r?.byg039BygningensSamledeBoligAreal ? `${r.byg039BygningensSamledeBoligAreal} m²` : '–'}</td>
                      <td>{r?.byg038SamletBygningsareal ? `${r.byg038SamletBygningsareal} m²` : '–'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {buildings.some((b) => b.bbr_bygning_id && bbrById.get(b.bbr_bygning_id)) && (
            <table className="r-table r-materials">
              <thead>
                <tr>
                  <th>Litra</th>
                  <th>Tagdækning (BBR)</th>
                  <th>Ydervægge (BBR)</th>
                </tr>
              </thead>
              <tbody>
                {buildings.map((b) => {
                  const r = b.bbr_bygning_id ? bbrById.get(b.bbr_bygning_id) : undefined
                  if (!r) return null
                  return (
                    <tr key={b.id}>
                      <td>
                        <strong>{b.litra}</strong>
                      </td>
                      <td>{tag(r.byg033Tagdaekningsmateriale) || '–'}</td>
                      <td>{ydervaeg(r.byg032YdervaeggensMateriale) || '–'}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          )}
          {c.bbr && <p className="r-small">Bygningsdata er hentet fra BBR den {formatDate(c.bbr.hentet)}.</p>}
        </section>

        <BemaerkningerSection r={rapport} buildings={buildings} />

        {/* Skadesoversigt */}
        <section className="r-section">
          <h2 className="r-h">Skadesoversigt</h2>
          <p>{SKADESOVERSIGT_INTRO}</p>
          <h3 className="r-h3">Sådan fungerer vurderingssystemet</h3>
          <p>Hver skade får en vurdering ud fra, hvor store konsekvenser den kan have for bygningsdelen, og hvor akut den er at udbedre.</p>
          <div className="r-legend">
            {(Object.keys(VURDERING_LABEL) as Vurdering[]).map((v) => (
              <div key={v} className="r-legend-row">
                <span className={`v-badge v-${v}`}>
                  {VURDERING_LABEL[v]} ({count(v)})
                </span>
                <span>{VURDERING_FORKLARING[v]}</span>
              </div>
            ))}
          </div>
          <p className="r-small">{KORT_SIGT}</p>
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
          OM_ORDNINGEN.map((sec, i) => (
            <section key={sec.titel} className={`r-section r-info ${i === 0 ? 'r-page-start' : ''}`}>
              <h2 className="r-h">{sec.titel}</h2>
              {sec.afsnit.map((a, j) => (
                <div key={j} className="r-info-block">
                  {a.overskrift && <h3 className="r-h3">{a.overskrift}</h3>}
                  <p>{a.tekst}</p>
                </div>
              ))}
            </section>
          ))}

        <section className="r-section r-signoff">
          <h2 className="r-h">Denne rapport er udarbejdet af</h2>
          <div className="r-signoff-grid">
            <Field label="Firma" value={company?.name} />
            <Field label={tilstand ? 'Beskikket bygningssagkyndig' : 'Bygningssagkyndig'} value={fagpersonNavn} />
            <Field label="Adresse" value={firmaAdresse} />
            <Field label="Telefon" value={fagperson?.phone || company?.phone || null} />
            <Field label="E-mail" value={fagperson?.email || company?.email || null} />
            <Field label="Besigtigelsesdato" value={formatDate(c.inspection_date) || null} />
          </div>
        </section>

        <MaterialerSection r={rapport} buildings={buildings} tilstand={tilstand} />

        <footer className="r-end">
          {REPORT_LABEL[c.report_type]} · {c.address_text} · {company?.name}
          {draft ? ' · Udkast' : ''}
        </footer>
      </article>
    </div>
  )
}

function Field({ label, value }: { label: string; value: string | null | undefined }) {
  return (
    <div className="r-field">
      <span>{label}</span>
      <strong>{value || '–'}</strong>
    </div>
  )
}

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
  const outside = BYGNINGSDELE.map((del) => ({ title: `${name} – ${BYGNINGSDEL_LABEL[del].toUpperCase()}`, rows: damages.filter((d) => d.placering === 'udvendig' && d.bygningsdel === del) })).filter((g) => g.rows.length)
  const inside = rooms
    .map((r) => ({ title: `${name} – ${[r.etage, r.navn].filter(Boolean).join(' – ')}`, rows: damages.filter((d) => d.room_id === r.id) }))
    .filter((g) => g.rows.length)
  if (!outside.length && !inside.length) return null
  const block = (heading: string, groups: { title: string; rows: Damage[] }[]) =>
    groups.length > 0 && (
      <section className="r-section r-damages">
        <h2 className="r-band">{heading}</h2>
        {groups.map((g) => (
          <DamageTable key={g.title} title={g.title} rows={g.rows} numbers={numbers} photosOf={photosOf} photoUrls={photoUrls} />
        ))}
      </section>
    )
  return (
    <>
      {block(`Skader uden på ${b.navn.toLowerCase() || 'bygningen'}`, outside)}
      {block(`Skader inde i ${b.navn.toLowerCase() || 'bygningen'}`, inside)}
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
  title: string
  rows: Damage[]
  numbers: Map<string, number>
  photosOf: (d: Damage) => DamagePhoto[]
  photoUrls: Record<string, string | null>
}) {
  const sorted = [...rows].sort((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0))
  return (
    <table className="r-table r-dmg">
      <colgroup>
        <col style={{ width: '9mm' }} />
        <col style={{ width: '31mm' }} />
        <col style={{ width: '36%' }} />
        <col />
        <col />
      </colgroup>
      <thead>
        <tr className="r-sub">
          <th colSpan={5}>{title}</th>
        </tr>
        <tr>
          <th className="c-nr">Nr.</th>
          <th className="c-v">Vurdering</th>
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
                <span className={`v-badge v-${d.vurdering}`}>{VURDERING_LABEL[d.vurdering]}</span>
              </td>
              <td>{d.skade}</td>
              <td>{d.risiko || '–'}</td>
              <td>{d.bemaerkning || '–'}</td>
            </tr>
            {ph.length > 0 && (
              <tr className="r-photos-row">
                <td />
                <td colSpan={4}>
                  <div className="r-photos">
                    {ph.map((p) => (
                      <figure key={p.id}>
                        {photoUrls[p.id] ? <img src={photoUrls[p.id]!} alt={p.tekst ?? ''} /> : <div className="r-photo-missing">Foto ikke hentet</div>}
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

/** Henter alle fotos som lokale adresser. undefined = henter, null = kunne ikke hentes. */
function usePhotoUrls(photos: DamagePhoto[] | undefined) {
  const [urls, setUrls] = useState<Record<string, string | null>>({})
  const key = (photos ?? []).map((p) => p.id).join(',')
  useEffect(() => {
    let alive = true
    const made: string[] = []
    setUrls({})
    for (const p of photos ?? []) {
      void loadPhoto(p.id, p.storage_path).then((blob) => {
        if (!alive) return
        const u = blob ? URL.createObjectURL(blob) : null
        if (u) made.push(u)
        setUrls((prev) => ({ ...prev, [p.id]: u }))
      })
    }
    return () => {
      alive = false
      made.forEach((u) => URL.revokeObjectURL(u))
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  return urls
}

function SaelgerSection({ c }: { c: { saelger?: import('../lib/types').SaelgerData | null; owner_name: string | null } }) {
  const s = c.saelger ?? tomSaelger()
  const empty = !c.saelger || Object.values(s.svar).every((v) => !v)
  return (
    <section className="r-section r-page-start r-saelger">
      <h2 className="r-h">Sælgeroplysninger</h2>
      <p>{SAELGER_INTRO}</p>
      {empty ? (
        <p className="muted">Sælgeroplysningerne er ikke udfyldt.</p>
      ) : (
        <>
          {nummereret(s).map((a) => (
            <table key={a.titel} className="r-table r-sp">
              <colgroup>
                <col style={{ width: '10mm' }} />
                <col />
                <col style={{ width: '42%' }} />
              </colgroup>
              <thead>
                <tr className="r-sub">
                  <th colSpan={2}>{a.titel}</th>
                  <th>Svar</th>
                </tr>
              </thead>
              <tbody>
                {a.spoergsmaal.map((q) => (
                  <tr key={q.id}>
                    <td>{q.nr}</td>
                    <td>{q.tekst}</td>
                    <td>
                      <strong>{s.svar[q.id] || '–'}</strong>
                      {visUddyb(q, s) && s.uddyb[q.id] && <div className="r-sp-uddyb">{s.uddyb[q.id]}</div>}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ))}
          <h3 className="r-h3">Yderligere bemærkninger</h3>
          <p>{s.yderligere || 'Ingen yderligere bemærkninger.'}</p>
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

// ---------------------------------------------------------------- Hustype, opmærksomhedspunkter og tag

function HustypeSection({ c, r, byggeaar }: { c: Case; r: RapportData; byggeaar: number | null }) {
  const h = findHustype(c.house_type)
  const punkter = opmaerksomhedspunkter(r, byggeaar)
  const tag = r.tag_levetid.filter((t) => t.type)
  const nu = new Date().getFullYear()
  return (
    <>
      {h && (
        <section className="r-section r-page-start">
          <h2 className="r-h">Hustypebeskrivelse</h2>
          <p className="r-small">{HUSTYPE_INTRO}</p>
          <h3 className="r-h3">Kendetegn og byggeteknik</h3>
          <p>
            <strong>{h.navn}</strong>
          </p>
          {h.kendetegn.map((t, i) => (
            <p key={i}>{t}</p>
          ))}
        </section>
      )}
      <section className={`r-section ${h ? '' : 'r-page-start'}`}>
        <h2 className="r-h">Opmærksomhedspunkter</h2>
        <p className="r-small">{OPMAERKSOMHED_INTRO}</p>
        <div className="r-punkter">
          {punkter.map((p) => (
            <div key={p.titel} className="r-punkt">
              <strong>{p.titel}</strong>
              <p>{p.tekst}</p>
            </div>
          ))}
        </div>
      </section>
      {tag.length > 0 && (
        <section className="r-section">
          <h2 className="r-h">Tagets restlevetid</h2>
          {RESTLEVETID_TEKST.map((t, i) => (
            <p key={i} className={i === 0 ? '' : 'r-small'}>
              {t}
            </p>
          ))}
          {tag.map((t) => {
            const slut = t.etableret && t.levetid ? t.etableret + t.levetid : null
            return (
              <div key={t.id} className="r-tag">
                <div className="r-tag-title">
                  {t.del} – {t.type}
                </div>
                {slut && t.etableret ? (
                  <>
                    <div className="r-tag-bar">
                      <div className={`r-tag-fill ${nu > slut ? 'over' : ''}`} style={{ width: `${Math.min(100, Math.max(0, ((nu - t.etableret) / (slut - t.etableret)) * 100))}%` }} />
                      {nu <= slut && <div className="r-tag-nu" style={{ left: `${((nu - t.etableret) / (slut - t.etableret)) * 100}%` }} />}
                    </div>
                    <div className="r-tag-scale">
                      <span>Lagt {t.etableret}</span>
                      <span>Statistisk levetid {t.levetid} år · nu {nu}</span>
                      <span>{nu > slut ? `Levetid udløbet ${slut}` : `Forventes udskiftet ${slut}`}</span>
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

function BemaerkningerSection({ r, buildings }: { r: RapportData; buildings: CaseBuilding[] }) {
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
    if (!g.length) return <p>{ingen}</p>
    return g.map(([b, linjer]) => (
      <div key={b}>
        <div className="r-bem-b">{b}</div>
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
  return (
    <section className="r-section r-page-start">
      <h2 className="r-h">Bemærkninger</h2>
      <p>{T.intro}</p>

      <div className="r-bem">
        <h3 className="r-h3">{T.undtaget.titel}</h3>
        <p className="r-small">{T.undtaget.tekst}</p>
        {undtaget.length ? (
          undtaget.map((u) => (
            <div key={u.id}>
              <strong>{u.navn || 'Bygning'}:</strong> {u.tekst}
            </div>
          ))
        ) : (
          <p>{T.undtaget.ingen}</p>
        )}
      </div>
      <div className="r-bem">
        <h3 className="r-h3">{T.ikke_besigtiget.titel}</h3>
        <p className="r-small">{T.ikke_besigtiget.tekst}</p>
        {liste(r.ikke_besigtiget, T.ikke_besigtiget.ingen)}
      </div>
      <div className="r-bem">
        <h3 className="r-h3">{T.utilgaengelig.titel}</h3>
        <p className="r-small">{T.utilgaengelig.tekst}</p>
        {liste(r.utilgaengelig, T.utilgaengelig.ingen)}
      </div>
      {termo.length > 0 && (
        <div className="r-bem">
          <h3 className="r-h3">{T.termoruder.titel}</h3>
          <p className="r-small">{T.termoruder.tekst}</p>
          {termo.map((b) => (
            <div key={b.id}>{b.navn}</div>
          ))}
        </div>
      )}
      <div className="r-bem">
        <h3 className="r-h3">{T.bbr.titel}</h3>
        <p className="r-small">{T.bbr.tekst}</p>
        {udfyldt(r.bbr_afvigelser).length ? (
          udfyldt(r.bbr_afvigelser).map((a) => (
            <div key={a.id}>
              {navn(a.building_id) ? <strong>{navn(a.building_id)}: </strong> : null}
              {a.tekst}
            </div>
          ))
        ) : (
          <p>{T.bbr.ingen}</p>
        )}
      </div>
      <div className="r-bem">
        <h3 className="r-h3">Følgende materiale forelå</h3>
        <div>{r.bbr_meddelelse ? `BBR-ejermeddelelse ${formatDate(r.bbr_meddelelse)}` : 'BBR-ejermeddelelse: ikke oplyst'}</div>
        <div>{r.tidligere_rapport ? `Tidligere tilstandsrapport: lb.nr. ${r.tidligere_rapport}` : 'Der findes ingen tidligere rapporter på ejendommen'}</div>
        {r.andre_bygningsoplysninger && (
          <>
            <div className="r-bem-b">Andre bygningsoplysninger</div>
            <p style={{ whiteSpace: 'pre-wrap' }}>{r.andre_bygningsoplysninger}</p>
          </>
        )}
      </div>
      <div className="r-bem">
        <h3 className="r-h3">Øvrige oplysninger</h3>
        {r.verdenshjoerner && (
          <>
            <div className="r-bem-b">Verdenshjørner</div>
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

function MaterialerSection({ r, buildings, tilstand }: { r: RapportData; buildings: CaseBuilding[]; tilstand: boolean }) {
  if (!buildings.length) return null
  return (
    <section className="r-section r-page-start">
      <h2 className="r-h">{tilstand ? 'Oplysninger til ejerskifteforsikring' : 'Oplysninger til materialer'}</h2>
      <p>
        Afsnittet beskriver bygningernes konstruktioner. Oplysningerne er til brug for ejerskifteforsikringen, men vedlægges{' '}
        {tilstand ? 'tilstandsrapporten' : 'rapporten'} som bilag. De er ikke en garanti for, at materialer og konstruktioner er korrekt angivet.
      </p>
      {buildings.map((b) => {
        const m = r.materialer[b.id] ?? {}
        return (
          <table key={b.id} className="r-table r-mat">
            <thead>
              <tr className="r-sub">
                <th colSpan={2}>{[b.litra, b.navn].filter(Boolean).join(' – ')}</th>
              </tr>
            </thead>
            <tbody>
              {MATERIAL_KATEGORIER.map((k) => (
                <tr key={k.id}>
                  <td>{k.titel}</td>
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
