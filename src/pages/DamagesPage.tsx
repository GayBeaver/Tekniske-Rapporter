import { useState } from 'react'
import { SuggestInput } from '../components/SuggestInput'
import { Link, useParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { CaseSteps } from '../components/CaseSteps'
import { anvendelse, withLitra } from '../lib/bbr'
import {
  BYGNINGSDELE,
  damageNumbers,
  deleteBuilding,
  deleteRoom,
  newId,
  nextSort,
  saveBuilding,
  saveRoom,
  sortedBuildings,
  sortedRooms,
} from '../lib/damages'
import {
  BYGNING_FORSLAG,
  BYGNINGSDEL_LABEL,
  ETAGER,
  RUM_FORSLAG,
  VURDERING_LABEL,
  type Case,
  type CaseBuilding,
  type CaseRoom,
  type Damage,
  type Vurdering,
} from '../lib/types'
import { VurderingIkon } from '../components/VurderingIkon'
import { erImporteret } from '../lib/pdfImport'

/** Overblik over sagens bygninger, bygningsdele, rum og skader. */
export function DamagesPage() {
  const { id: caseId } = useParams()
  const data = useLiveQuery(async () => {
    if (!caseId) return null
    const [c, buildings, rooms, damages, photos] = await Promise.all([
      db.cases.get(caseId),
      db.case_buildings.where('case_id').equals(caseId).toArray(),
      db.case_rooms.where('case_id').equals(caseId).toArray(),
      db.damages.where('case_id').equals(caseId).toArray(),
      db.damage_photos.where('case_id').equals(caseId).toArray(),
    ])
    const photoCount = new Map<string, number>()
    for (const p of photos) photoCount.set(p.damage_id, (photoCount.get(p.damage_id) ?? 0) + 1)
    return { c: c ?? null, buildings: sortedBuildings(buildings), rooms: sortedRooms(rooms), damages, photoCount }
  }, [caseId])
  const [selected, setSelected] = useState<string | null>(null)
  const [addingRoom, setAddingRoom] = useState(false)

  if (data === undefined) return <p className="muted">Indlæser…</p>
  if (!data?.c) return <p>Sagen findes ikke. Den skal gemmes, før der kan registreres skader.</p>
  const { c, buildings, rooms, damages, photoCount } = data
  const building = buildings.find((b) => b.id === selected) ?? buildings[0]
  const numbers = damageNumbers(buildings, rooms, damages)
  const imp = erImporteret(c)
  // Fra en færdig rapport: bygninger, rum og skader står fast. Man åbner skaden for at tage fotos.
  const locked = c.status === 'indberettet' || imp
  const udenFoto = imp ? [...damages].sort((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0)).filter((d) => !photoCount.get(d.id)) : []
  const count = (v: Vurdering) => damages.filter((d) => d.vurdering === v).length

  const newDamageUrl = (b: CaseBuilding, q: string) => `/sager/${c.id}/skader/ny?bygning=${b.id}&${q}`

  return (
    <>
      <CaseSteps caseId={c.id} current="skader" />
    <div className="damages">
      <div className="page-head">
        <div>
          <h1>{imp ? 'Fotos til skaderne' : 'Skader'}</h1>
          <p className="muted small" style={{ margin: 0 }}>
            {c.address_text || 'Sag uden adresse'}
          </p>
        </div>
        {damages.length > 0 && (
          <div className="v-summary">
            {(Object.keys(VURDERING_LABEL) as Vurdering[]).map((v) => (
              <span key={v} className={`v-badge v-${v}`}>
                <VurderingIkon v={v} title={false} />
                {VURDERING_LABEL[v]}: {count(v)}
              </span>
            ))}
          </div>
        )}
      </div>
      {locked && !imp && <p className="notice">Sagen er indberettet. Skaderne kan ses, men ikke rettes.</p>}
      {imp && (
        <div className="notice import-fotos">
          <div>
            <strong>{damages.length - udenFoto.length} af {damages.length} skader har fotos.</strong> Skaderne er hentet fra rapporten. Tryk på en skade, og tag et oversigtsfoto og et nærfoto. Fotos er ikke et krav: skader uden fotos vises også i den visuelle rapport.
          </div>
          <div className="row-gap">
            {udenFoto.length > 0 && (
              <Link to={`/sager/${c.id}/skader/${udenFoto[0].id}`} className="btn primary big">
                📷 {udenFoto.length === damages.length ? 'Start med skade nr. 1' : `Næste uden foto (nr. ${numbers.get(udenFoto[0].id)})`}
              </Link>
            )}
            <Link to={`/sager/${c.id}/visuel`} className={`btn big ${udenFoto.length ? '' : 'primary'}`}>
              Til visuel rapport
            </Link>
          </div>
        </div>
      )}

      {/* Bygninger og "opret" ligger fast øverst, så man ikke skal scrolle op efter dem */}
      <div className="dmg-toolbar">
        <BuildingBar c={c} buildings={buildings} current={building} onSelect={setSelected} locked={locked} />
        {building && <BuildingHeader b={building} locked={locked} damageCount={damages.filter((d) => d.building_id === building.id).length} />}
        <span className="spacer" />
        {building && !locked && (
          <div className="row-gap dmg-create">
            <button type="button" className={`btn big ${addingRoom ? 'on' : ''}`} onClick={() => setAddingRoom((x) => !x)} aria-expanded={addingRoom}>
              + Rum
            </button>
            <Link to={`/sager/${c.id}/skader/ny?bygning=${building.id}`} className="btn big primary">
              + Ny skade
            </Link>
          </div>
        )}
        {building && !locked && addingRoom && <AddRoom c={c} building={building} rooms={rooms} onDone={() => setAddingRoom(false)} />}
      </div>

      {building && (
        <>
          <div className="dmg-cols">
            <section className="card">
              <h2>Uden på {building.navn.toLowerCase() || 'bygningen'}</h2>
              {BYGNINGSDELE.map((del) => (
                <Group
                  key={del}
                  title={BYGNINGSDEL_LABEL[del]}
                  damages={damages.filter((d) => d.building_id === building.id && d.placering === 'udvendig' && d.bygningsdel === del)}
                  numbers={numbers}
                  photoCount={photoCount}
                  caseId={c.id}
                  newUrl={locked ? null : newDamageUrl(building, `del=${del}`)}
                />
              ))}
            </section>

            <section className="card">
              <h2>Inde i {building.navn.toLowerCase() || 'bygningen'}</h2>
              {rooms.filter((r) => r.building_id === building.id).length === 0 && (
                <p className="muted small dmg-none">Ingen rum endnu. Tryk + Ny skade og vælg + Nyt rum, så oprettes rummet sammen med skaden.</p>
              )}
              {rooms
                .filter((r) => r.building_id === building.id)
                .map((r) => (
                  <Group
                    key={r.id}
                    title={[r.etage, r.navn].filter(Boolean).join(' – ') || 'Rum uden navn'}
                    room={r}
                    locked={locked}
                    damages={damages.filter((d) => d.room_id === r.id)}
                    numbers={numbers}
                    photoCount={photoCount}
                    caseId={c.id}
                    newUrl={locked ? null : newDamageUrl(building, `rum=${r.id}`)}
                  />
                ))}
            </section>
          </div>
        </>
      )}
    </div>
    </>
  )
}

function BuildingBar({
  c,
  buildings,
  current,
  onSelect,
  locked,
}: {
  c: Case
  buildings: CaseBuilding[]
  current: CaseBuilding | undefined
  onSelect: (id: string) => void
  locked: boolean
}) {
  const [adding, setAdding] = useState(false)
  const [navn, setNavn] = useState('')
  const bbr = c.bbr ? withLitra(c.bbr.bygninger) : []
  const missingBbr = bbr.filter((b) => !buildings.some((x) => x.bbr_bygning_id === b.id_lokalId))

  async function add(navn: string, litra: string | null, bbrId: string | null, sort: number) {
    const now = new Date().toISOString()
    const b = await saveBuilding({
      id: newId(),
      case_id: c.id,
      company_id: c.company_id,
      litra,
      navn,
      bbr_bygning_id: bbrId,
      sort,
      created_at: now,
      updated_at: now,
    })
    return b
  }

  async function addFromBbr() {
    let sort = nextSort(buildings)
    let first: CaseBuilding | null = null
    for (const b of missingBbr) {
      const code = String(b.byg021BygningensAnvendelse ?? '')
      const navn = code.startsWith('1') ? 'Beboelse' : anvendelse(code) || 'Bygning'
      const saved = await add(navn, b.litra, b.id_lokalId, sort++)
      first ??= saved
    }
    if (first && !current) onSelect(first.id)
  }

  async function addManual() {
    if (!navn.trim()) return
    const used = new Set(buildings.map((b) => b.litra))
    let litra = 'A'
    while (used.has(litra)) litra = String.fromCharCode(litra.charCodeAt(0) + 1)
    const b = await add(navn.trim(), litra, null, nextSort(buildings))
    setNavn('')
    setAdding(false)
    onSelect(b.id)
  }

  return (
    <section className="building-bar">
      {buildings.length > 0 && (
        <div className="segmented building-tabs" role="tablist">
          {buildings.map((b) => (
            <button
              type="button"
              key={b.id}
              role="tab"
              aria-selected={b.id === current?.id}
              className={b.id === current?.id ? 'on' : ''}
              onClick={() => onSelect(b.id)}
            >
              {b.litra ? `${b.litra}. ` : ''}
              {b.navn || 'Bygning'}
            </button>
          ))}
        </div>
      )}
      {buildings.length === 0 && (
        <div className="card">
          <h2>Bygninger</h2>
          <p className="muted">
            Skader registreres pr. bygning.{' '}
            {bbr.length ? 'Hent bygningerne fra BBR, eller tilføj dem selv.' : 'Tilføj den første bygning, fx Beboelse.'}
          </p>
        </div>
      )}
      {!locked && (
        <div className="row-gap">
          {missingBbr.length > 0 && (
            <button type="button" className="btn primary" onClick={() => void addFromBbr()}>
              {buildings.length ? `Tilføj ${missingBbr.length} manglende fra BBR` : `Hent ${missingBbr.length} bygning${missingBbr.length > 1 ? 'er' : ''} fra BBR`}
            </button>
          )}
          {adding ? (
            <form
              className="row-gap"
              onSubmit={(e) => {
                e.preventDefault()
                void addManual()
              }}
            >
              <SuggestInput
                suggestions={BYGNING_FORSLAG}
                autoFocus
                value={navn}
                onChange={(e) => setNavn(e.target.value)}
                placeholder="Fx Garage"
                aria-label="Bygningens navn"
              />
              <button className="btn primary">Tilføj</button>
              <button type="button" className="btn" onClick={() => setAdding(false)}>
                Annuller
              </button>
            </form>
          ) : (
            <button type="button" className="btn" onClick={() => setAdding(true)}>
              + Bygning
            </button>
          )}
        </div>
      )}
    </section>
  )
}

function BuildingHeader({ b, locked, damageCount }: { b: CaseBuilding; locked: boolean; damageCount: number }) {
  const [edit, setEdit] = useState(false)
  const [navn, setNavn] = useState(b.navn)
  const [litra, setLitra] = useState(b.litra ?? '')
  if (locked) return null
  if (!edit)
    return (
      <div className="row-gap building-actions">
        <button
          type="button"
          className="btn small"
          onClick={() => {
            setNavn(b.navn)
            setLitra(b.litra ?? '')
            setEdit(true)
          }}
        >
          Ret bygning
        </button>
      </div>
    )
  const remove = () => {
    const msg = damageCount
      ? `Slet ${b.navn} og bygningens ${damageCount} skade${damageCount > 1 ? 'r' : ''}? Det kan ikke fortrydes.`
      : `Slet ${b.navn}?`
    if (window.confirm(msg)) void deleteBuilding(b)
  }
  return (
    <form
      className="row-gap building-actions editing"
      onSubmit={(e) => {
        e.preventDefault()
        void saveBuilding({ ...b, navn: navn.trim(), litra: litra.trim() || null }).then(() => setEdit(false))
      }}
    >
      <input value={litra} onChange={(e) => setLitra(e.target.value)} aria-label="Litra" style={{ width: '4.5rem' }} maxLength={3} />
      <SuggestInput value={navn} onChange={(e) => setNavn(e.target.value)} aria-label="Navn" suggestions={BYGNING_FORSLAG} />
      <button className="btn primary small">Gem</button>
      <button type="button" className="btn small" onClick={() => setEdit(false)}>
        Annuller
      </button>
      <span className="spacer" />
      <button type="button" className="btn small danger" onClick={remove}>
        Slet bygning
      </button>
    </form>
  )
}

function Group({
  title,
  damages,
  numbers,
  photoCount,
  caseId,
  newUrl,
  room,
  locked,
}: {
  title: string
  damages: Damage[]
  numbers: Map<string, number>
  photoCount: Map<string, number>
  caseId: string
  newUrl: string | null
  room?: CaseRoom
  locked?: boolean
}) {
  const sorted = [...damages].sort((a, b) => (numbers.get(a.id) ?? 0) - (numbers.get(b.id) ?? 0))
  return (
    <div className={`dmg-group ${sorted.length ? '' : 'empty'}`}>
      <div className="dmg-group-head">
        <h3>{title}</h3>
        {sorted.length === 0 && <span className="muted small">Ingen skader</span>}
        <span className="spacer" />
        {room && !locked && <RoomMenu room={room} damageCount={damages.length} />}
        {newUrl && (
          <Link to={newUrl} className="btn small primary">
            + Skade
          </Link>
        )}
      </div>
      {sorted.length === 0 ? null : (
        <ul className="dmg-list">
          {sorted.map((d) => (
            <li key={d.id}>
              <Link to={`/sager/${caseId}/skader/${d.id}`} className="dmg-row">
                <span className="dmg-nr">{numbers.get(d.id)}</span>
                <span className={`v-badge v-${d.vurdering}`}>
                  <VurderingIkon v={d.vurdering} title={false} />
                  {VURDERING_LABEL[d.vurdering]}
                </span>
                <span className="dmg-text">{d.skade || <em className="muted">Uden tekst</em>}</span>
                {(photoCount.get(d.id) ?? 0) > 0 && <span className="dmg-photos">📷 {photoCount.get(d.id)}</span>}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

function RoomMenu({ room, damageCount }: { room: CaseRoom; damageCount: number }) {
  const [edit, setEdit] = useState(false)
  const [etage, setEtage] = useState(room.etage)
  const [navn, setNavn] = useState(room.navn)
  const remove = () => {
    const msg = damageCount ? `Slet rummet og dets ${damageCount} skade${damageCount > 1 ? 'r' : ''}?` : 'Slet rummet?'
    if (window.confirm(msg)) void deleteRoom(room)
  }
  if (edit)
    return (
      <form
        className="row-gap room-edit"
        onSubmit={(e) => {
          e.preventDefault()
          void saveRoom({ ...room, etage, navn: navn.trim() }).then(() => setEdit(false))
        }}
      >
        <select value={etage} onChange={(e) => setEtage(e.target.value)} aria-label="Etage">
          {[...new Set([etage, ...ETAGER])].map((x) => (
            <option key={x}>{x}</option>
          ))}
        </select>
        <SuggestInput value={navn} onChange={(e) => setNavn(e.target.value)} suggestions={RUM_FORSLAG} aria-label="Rum" />
        <button className="btn small primary">Gem</button>
        <button type="button" className="btn small" onClick={() => setEdit(false)}>
          Annuller
        </button>
        <span className="spacer" />
        <button type="button" className="btn small danger" onClick={remove}>
          Slet rum
        </button>
      </form>
    )
  // Slet ligger først inde i "Ret", så det ikke rammes ved et uheld lige ved siden af "+ Skade".
  return (
    <button type="button" className="btn small" onClick={() => setEdit(true)}>
      Ret rum
    </button>
  )
}

function AddRoom({ c, building, rooms, onDone }: { c: Case; building: CaseBuilding; rooms: CaseRoom[]; onDone: () => void }) {
  const last = rooms.filter((r) => r.building_id === building.id).at(-1)
  const [etage, setEtage] = useState(last?.etage ?? 'Stueplan')
  const [navn, setNavn] = useState('')

  async function add() {
    if (!navn.trim()) return
    const now = new Date().toISOString()
    await saveRoom({
      id: newId(),
      case_id: c.id,
      company_id: c.company_id,
      building_id: building.id,
      etage,
      navn: navn.trim(),
      sort: nextSort(rooms),
      created_at: now,
      updated_at: now,
    })
    setNavn('')
    onDone()
  }

  return (
    <form
      className="add-room"
      onSubmit={(e) => {
        e.preventDefault()
        void add()
      }}
    >
      <select value={etage} onChange={(e) => setEtage(e.target.value)} aria-label="Etage">
        {ETAGER.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
      <SuggestInput autoFocus value={navn} onChange={(e) => setNavn(e.target.value)} suggestions={RUM_FORSLAG} placeholder="Rum, fx Badeværelse mod nord" aria-label="Rum" />
      <button className="btn primary" disabled={!navn.trim()}>
        Opret rum
      </button>
      <button type="button" className="btn" onClick={onDone}>
        Annuller
      </button>
    </form>
  )
}
