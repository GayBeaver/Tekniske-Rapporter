import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { SuggestInput } from '../components/SuggestInput'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { db } from '../lib/db'
import {
  BYGNINGSDELE,
  damageNumbers,
  deleteDamage,
  deletePhoto,
  newId,
  nextSort,
  saveDamage,
  saveDamageText,
  savePhoto,
  saveRoom,
  sortedBuildings,
  sortedRooms,
} from '../lib/damages'
import { loadPhoto, photoPath, shrinkPhoto } from '../lib/photos'
import { clearDraft, loadDraft, saveDraft } from '../lib/draft'
import { KildeFilter, matchKilde, useTekstKilde } from '../components/KildeFilter'
import { canEditOwn, KATEGORIER, kategoriFor, loadSeed, ownTexts, standardTexts, suggest, visibleLibrary, type LibraryText } from '../lib/skadestekster'
import { PhraseField } from '../components/PhraseField'
import { CameraDialog, kameraMuligt } from '../components/CameraDialog'
import { erImporteret } from '../lib/pdfImport'
import { MarkedImage, SLAGS_LABEL, type FotoSlags, type Markering } from '../visuel/Marker'
import {
  BYGNINGSDEL_LABEL,
  ETAGER,
  RUM_FORSLAG,
  VURDERING_LABEL,
  type Bygningsdel,
  type Damage,
  type DamagePhoto,
  type HiddenStandardText,
  type Placering,
  type Vurdering,
} from '../lib/types'
import { VurderingIkon } from '../components/VurderingIkon'

interface NewPhoto {
  id: string
  blob: Blob
  url: string
  tekst: string
  slags: FotoSlags | null
  markering: Markering | null
}

/** Ændringer af type og markering på gemte fotos, indtil skaden gemmes. */
type PhotoMeta = { slags?: FotoSlags | null; markering?: Markering | null }

type GemTekst = 'nej' | 'mine' | 'firma' | 'opdater'

/** Et rum, der oprettes direkte fra skaden. Det gemmes først sammen med skaden. */
interface NytRum {
  id: string
  etage: string
  navn: string
}

/** Ugemte ændringer på en skade. Fotoene ligger i photo_blobs, så kun deres id, tekst og type gemmes her. */
interface DamageDraft {
  d: Damage
  newPhotos: { id: string; tekst: string; slags: FotoSlags | null; markering: Markering | null }[]
  captions: Record<string, string>
  meta: Record<string, PhotoMeta>
  gemTekst: GemTekst
  nytRum?: NytRum | null
  kat?: string | null
}

/** Hurtigvalg, når der oprettes et rum fra skaden. */
const RUM_HURTIG = ['Badeværelse', 'Toilet', 'Køkken', 'Bryggers', 'Stue', 'Værelse', 'Gang', 'Entré', 'Kælder', 'Tagrum']

/** Ny side for hver skade, også ved "Gem og ny skade", så formularen starter forfra. */
export function DamageEditPage() {
  const loc = useLocation()
  return <DamageEdit key={loc.key} />
}

/** Registrér eller ret én skade, med forslag fra skadestekstbiblioteket og fotos. */
function DamageEdit() {
  const { id: caseId, damageId } = useParams()
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const location = useLocation()
  const justSaved = Boolean((location.state as { saved?: boolean } | null)?.saved)
  const { session, role } = useAuth()
  const userId = session?.user.id ?? ''
  const isNew = damageId === 'ny'
  const draftKey = `damage:${caseId}:${isNew ? `ny?${params.toString()}` : damageId}`

  const ctx = useLiveQuery(async () => {
    if (!caseId) return null
    const [c, buildings, rooms, damages] = await Promise.all([
      db.cases.get(caseId),
      db.case_buildings.where('case_id').equals(caseId).toArray(),
      db.case_rooms.where('case_id').equals(caseId).toArray(),
      db.damages.where('case_id').equals(caseId).toArray(),
    ])
    const cid = c?.company_id ?? ''
    const [texts, hidden, phrases] = await Promise.all([
      db.damage_texts.where('company_id').equals(cid).toArray(),
      db.hidden_standard_texts.where('company_id').equals(cid).toArray(),
      db.phrase_texts.where('company_id').equals(cid).toArray(),
    ])
    return { c, buildings: sortedBuildings(buildings), rooms: sortedRooms(rooms), damages, texts, hidden, phrases }
  }, [caseId])
  const photos = useLiveQuery(
    () => (damageId && !isNew ? db.damage_photos.where('damage_id').equals(damageId).sortBy('sort') : Promise.resolve([] as DamagePhoto[])),
    [damageId, isNew],
  )

  const [d, setD] = useState<Damage | null>(null)
  const [missing, setMissing] = useState(false)
  const [newPhotos, setNewPhotos] = useState<NewPhoto[]>([])
  const [captions, setCaptions] = useState<Record<string, string>>({})
  const [meta, setMeta] = useState<Record<string, PhotoMeta>>({})
  /** Fotoet, der markeres på lige nu: id + billedadresse */
  const [marking, setMarking] = useState<{ id: string; url: string; markering: Markering | null } | null>(null)
  const [gemTekst, setGemTekst] = useState<GemTekst>('nej')
  const [nytRum, setNytRum] = useState<NytRum | null>(null)
  /** Valgt kategori for skadeteksterne, hvis den ikke skal gættes ud fra rummets navn */
  const [kat, setKat] = useState<string | null>(null)
  const [camera, setCamera] = useState(false)
  /** Fotos taget i kameraet denne gang, så der kan markeres på oversigtsfotoet bagefter */
  const shots = useRef<NewPhoto[]>([])
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  // dirty: der er ændringer, som ikke er gemt på skaden endnu (de ligger i kladden imens)
  const [dirty, setDirty] = useState(false)
  const [restored, setRestored] = useState(false)
  const started = useRef(false)

  // Byg skaden én gang, når sagen er indlæst: fra en gemt kladde, hvis der er en.
  useEffect(() => {
    if (!ctx || d || started.current) return
    if (!ctx.c) return setMissing(true)
    started.current = true
    void loadDraft<DamageDraft>(draftKey).then(async (draft) => {
      if (draft) {
        const blobs = await db.photo_blobs.bulkGet(draft.newPhotos.map((p) => p.id))
        const restoredPhotos: NewPhoto[] = []
        draft.newPhotos.forEach((p, i) => {
          const blob = blobs[i]?.blob
          if (!blob) return
          const url = URL.createObjectURL(blob)
          urls.current.push(url)
          restoredPhotos.push({ ...p, blob, url })
        })
        setD(draft.d)
        setNewPhotos(restoredPhotos)
        setCaptions(draft.captions)
        setMeta(draft.meta ?? {})
        setGemTekst(draft.gemTekst)
        setNytRum(draft.nytRum ?? null)
        setKat(draft.kat ?? null)
        setDirty(true)
        setRestored(true)
        return
      }
      buildFresh()
    })
  }, [ctx, d, draftKey])

  function buildFresh() {
    if (!ctx?.c) return
    if (!isNew) {
      const found = ctx.damages.find((x) => x.id === damageId)
      return found ? setD(found) : setMissing(true)
    }
    // Stedet kan være givet med fra skadeoversigten. Ellers vælges det øverst på skaden.
    const building = ctx.buildings.find((b) => b.id === params.get('bygning')) ?? ctx.buildings[0]
    if (!building) return setMissing(true)
    const room = ctx.rooms.find((r) => r.id === params.get('rum'))
    const del = params.get('del') as Bygningsdel | null
    const now = new Date().toISOString()
    setD({
      id: newId(),
      case_id: ctx.c.id,
      company_id: ctx.c.company_id,
      building_id: room?.building_id ?? building.id,
      placering: room ? 'indvendig' : 'udvendig',
      bygningsdel: room ? null : del && BYGNINGSDELE.includes(del) ? del : null,
      room_id: room?.id ?? null,
      vurdering: 'alvorlig',
      skade: '',
      risiko: null,
      bemaerkning: null,
      skadestekst_id: null,
      sort: nextSort(ctx.damages),
      created_at: now,
      updated_at: now,
    })
  }

  // Frigør forhåndsvisninger af nye fotos, når siden lukkes.
  const urls = useRef<string[]>([])
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), [])

  // Gem kladden ved hver ændring, så intet går tabt, hvis appen lukkes eller du går væk fra siden.
  useEffect(() => {
    if (!dirty || !d) return
    const draft: DamageDraft = {
      d,
      newPhotos: newPhotos.map((p) => ({ id: p.id, tekst: p.tekst, slags: p.slags, markering: p.markering })),
      captions,
      meta,
      gemTekst,
      nytRum,
      kat,
    }
    void saveDraft(draftKey, draft)
  }, [dirty, d, newPhotos, captions, meta, gemTekst, nytRum, kat, draftKey])

  if (missing) return <p>Skaden findes ikke, eller den er slettet. Er der ingen bygninger på sagen, så tilføj dem under Skader først.</p>
  if (!ctx || !d || !ctx.c) return <p className="muted">Indlæser…</p>

  const c = ctx.c
  const locked = c.status === 'indberettet'
  // Lavet ud fra en færdig rapport (PDF): teksten står fast, men der kan tages fotos.
  const imp = erImporteret(c)
  const tekstLaast = locked || imp
  const building = ctx.buildings.find((b) => b.id === d.building_id)
  const room = ctx.rooms.find((r) => r.id === d.room_id) ?? (nytRum && nytRum.id === d.room_id ? nytRum : undefined)
  const hasSted = d.placering === 'udvendig' ? Boolean(d.bygningsdel) : Boolean(room && (room !== nytRum || nytRum.navn.trim()))
  const where = [
    building ? `${building.litra ? building.litra + '. ' : ''}${building.navn}` : '',
    d.placering === 'udvendig' ? (d.bygningsdel ? BYGNINGSDEL_LABEL[d.bygningsdel] : '') : [room?.etage, room?.navn].filter(Boolean).join(' – '),
  ]
    .filter(Boolean)
    .join(' · ')
  const gaettet = d.placering === 'udvendig' ? (d.bygningsdel ? kategoriFor('udvendig', d.bygningsdel) : '') : room ? kategoriFor('indvendig', null, room.etage, room.navn) : ''
  const kategori = d.placering === 'indvendig' && room && kat ? kat : gaettet
  const numre = damageNumbers(ctx.buildings, ctx.rooms, ctx.damages)
  const nr = isNew ? null : numre.get(d.id)
  const naeste = nr ? [...numre.entries()].find(([, n]) => n === nr + 1)?.[0] ?? null : null
  const set = <K extends keyof Damage>(k: K, v: Damage[K]) => {
    setD({ ...d, [k]: v })
    setDirty(true)
  }
  // Er skaden startet fra en egen tekst, som brugeren må rette, kan den tekst opdateres herfra.
  const ownSource = ctx.texts.find((t) => t.id === d.skadestekst_id && canEditOwn(t, userId, role))
  const back = () => navigate(`/sager/${c.id}/skader`)

  // ---- Sted: bygning, bygningsdel eller rum ----
  const buildingRooms = ctx.rooms.filter((r) => r.building_id === d.building_id)
  function chooseBuilding(id: string) {
    setNytRum(null)
    setKat(null)
    // Rummet hører til den gamle bygning; bygningsdelen kan godt blive stående.
    setD({ ...d!, building_id: id, room_id: null, placering: d!.placering === 'indvendig' ? 'indvendig' : 'udvendig' })
    setDirty(true)
  }
  function chooseDel(del: Bygningsdel) {
    setNytRum(null)
    setKat(null)
    setD({ ...d!, placering: 'udvendig', bygningsdel: del, room_id: null })
    setDirty(true)
  }
  function chooseRoom(id: string) {
    setNytRum(null)
    setKat(null)
    setD({ ...d!, placering: 'indvendig', bygningsdel: null, room_id: id })
    setDirty(true)
  }
  function startNytRum() {
    const r: NytRum = { id: newId(), etage: buildingRooms.at(-1)?.etage ?? 'Stueplan', navn: '' }
    setNytRum(r)
    setKat(null)
    setD({ ...d!, placering: 'indvendig', bygningsdel: null, room_id: r.id })
    setDirty(true)
  }
  function editNytRum(p: Partial<NytRum>) {
    setNytRum((r) => r && { ...r, ...p })
    setDirty(true)
  }

  /** Annuller: kassér kladden og de fotos, der ikke er gemt på skaden. */
  async function cancel() {
    if (dirty && !window.confirm('Kassér ændringerne på skaden?')) return
    await db.photo_blobs.bulkDelete(newPhotos.map((p) => p.id))
    await clearDraft(draftKey)
    back()
  }

  function pick(t: LibraryText) {
    setDirty(true)
    setD((prev) =>
      prev && {
        ...prev,
        skade: t.skade,
        vurdering: t.vurdering,
        risiko: t.risiko ?? prev.risiko,
        bemaerkning: t.bemaerkning ?? prev.bemaerkning,
        skadestekst_id: t.id,
      },
    )
  }

  async function addBlobs(files: Blob[], slags: FotoSlags | null, askMark = true) {
    if (!files.length) return []
    const added: NewPhoto[] = []
    for (const f of files) {
      const blob = await shrinkPhoto(f)
      const url = URL.createObjectURL(blob)
      urls.current.push(url)
      const id = newId()
      // Fotoet gemmes lokalt med det samme. Det sendes først, når skaden er gemt.
      await db.photo_blobs.put({ id, blob, uploaded: false })
      added.push({ id, blob, url, tekst: '', slags, markering: null })
    }
    setNewPhotos((p) => [...p, ...added])
    setDirty(true)
    // Et nyt oversigtsfoto: bed straks om at markere skaden.
    if (askMark && slags === 'oversigt' && added.length === 1) setMarking({ id: added[0].id, url: added[0].url, markering: null })
    return added
  }
  const addFiles = (files: FileList | null, slags: FotoSlags | null) => addBlobs(Array.from(files ?? []), slags)

  function openCamera() {
    shots.current = []
    setCamera(true)
  }
  function closeCamera() {
    setCamera(false)
    // Markér skaden på det første oversigtsfoto, der blev taget.
    const o = shots.current.find((p) => p.slags === 'oversigt')
    if (o) setMarking({ id: o.id, url: o.url, markering: null })
  }

  const slagsOf = (p: DamagePhoto): FotoSlags | null => (meta[p.id]?.slags !== undefined ? (meta[p.id].slags ?? null) : (p.slags ?? null))
  const markOf = (p: DamagePhoto): Markering | null => (meta[p.id]?.markering !== undefined ? (meta[p.id].markering ?? null) : (p.markering ?? null))
  function removeNewPhoto(id: string) {
    setNewPhotos((all) => all.filter((x) => x.id !== id))
    void db.photo_blobs.delete(id)
    setDirty(true)
  }
  function setPhotoMeta(id: string, m: PhotoMeta) {
    setDirty(true)
    if (newPhotos.some((x) => x.id === id)) setNewPhotos((all) => all.map((x) => (x.id === id ? { ...x, ...m } : x)))
    else setMeta((prev) => ({ ...prev, [id]: { ...prev[id], ...m } }))
  }
  const alleSlags = [...(photos ?? []).map(slagsOf), ...newPhotos.map((p) => p.slags)]

  async function submit(e: FormEvent, next: false | 'ny' | 'naeste' = false) {
    e.preventDefault()
    if (!d) return
    if (!hasSted) {
      setError(nytRum ? 'Skriv rummets navn, fx Badeværelse.' : 'Vælg øverst, hvor skaden er: en bygningsdel udvendigt eller et rum.')
      window.scrollTo({ top: 0, behavior: 'smooth' })
      return
    }
    if (!d.skade.trim()) {
      setError('Skriv en skadetekst, eller vælg en fra biblioteket.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const clean = (s: string | null) => (s?.trim() ? s.trim() : null)
      // Et nyt rum oprettes først, så skaden har noget at høre til.
      if (nytRum && d.room_id === nytRum.id && !ctx!.rooms.some((r) => r.id === nytRum.id)) {
        const now = new Date().toISOString()
        await saveRoom({
          id: nytRum.id,
          case_id: c.id,
          company_id: c.company_id,
          building_id: d.building_id,
          etage: nytRum.etage,
          navn: nytRum.navn.trim(),
          sort: nextSort(ctx!.rooms),
          created_at: now,
          updated_at: now,
        })
      }
      const saved = await saveDamage({ ...d, skade: d.skade.trim(), risiko: clean(d.risiko), bemaerkning: clean(d.bemaerkning) })

      // Ændrede billedtekster på eksisterende fotos
      for (const p of photos ?? []) {
        const tekstAendret = captions[p.id] !== undefined && captions[p.id] !== (p.tekst ?? '')
        if (tekstAendret || meta[p.id]) {
          const slags = slagsOf(p)
          await savePhoto({ ...p, tekst: tekstAendret ? clean(captions[p.id]) : p.tekst, slags, markering: slags === 'oversigt' ? markOf(p) : null })
        }
      }
      // Nye fotos: billedet gemmes lokalt og sendes ved næste synk
      let sort = nextSort(photos ?? [])
      for (const p of newPhotos) {
        const now = new Date().toISOString()
        await savePhoto({
          id: p.id,
          damage_id: saved.id,
          case_id: c.id,
          company_id: c.company_id,
          storage_path: photoPath(c.company_id, c.id, p.id),
          tekst: clean(p.tekst),
          slags: p.slags,
          markering: p.slags === 'oversigt' ? p.markering : null,
          taget: now,
          sort: sort++,
          created_at: now,
          updated_at: now,
        })
      }

      if (gemTekst === 'opdater' && ownSource) {
        await saveDamageText({
          ...ownSource,
          vurdering: saved.vurdering,
          skade: saved.skade,
          risiko: saved.risiko,
          bemaerkning: saved.bemaerkning,
        })
      } else if (gemTekst === 'mine' || gemTekst === 'firma') {
        const now = new Date().toISOString()
        await saveDamageText({
          id: newId(),
          company_id: c.company_id,
          user_id: gemTekst === 'mine' ? userId : null,
          placering: saved.placering,
          kategori,
          vurdering: saved.vurdering,
          skade: saved.skade,
          risiko: saved.risiko,
          bemaerkning: saved.bemaerkning,
          brugt: 1,
          created_by: userId,
          created_at: now,
          updated_at: now,
        })
      }
      setDirty(false)
      await clearDraft(draftKey)
      const sameSpot = `/sager/${c.id}/skader/ny?bygning=${saved.building_id}&${saved.room_id ? `rum=${saved.room_id}` : `del=${saved.bygningsdel}`}`
      if (next === 'ny') navigate(sameSpot, { state: { saved: true } })
      else if (next === 'naeste' && naeste) navigate(`/sager/${c.id}/skader/${naeste}`)
      else back()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
      setBusy(false)
    }
  }

  async function onDelete() {
    if (!d || !window.confirm('Slet skaden og dens fotos? Det kan ikke fortrydes.')) return
    await deleteDamage(d)
    await db.photo_blobs.bulkDelete(newPhotos.map((p) => p.id))
    await clearDraft(draftKey)
    back()
  }

  const gemValg: [GemTekst, string][] = [
    ['nej', 'Nej'],
    ['mine', 'Mit bibliotek'],
    ['firma', 'Firmaets'],
    ...(ownSource ? ([['opdater', 'Opdatér valgte']] as [GemTekst, string][]) : []),
  ]

  return (
    <form onSubmit={(e) => void submit(e)} className="case-form wide damage-form">
      <div className="page-head damage-head">
        <div>
          <h1>{isNew ? 'Ny skade' : `Skade nr. ${nr ?? ''}${imp ? ` af ${numre.size}` : ''}`}</h1>
          <p className="muted small" style={{ margin: 0 }}>
            {where || 'Vælg hvor skaden er'}
          </p>
        </div>
        <div className="row-gap">
          <button type="button" className="btn big" onClick={() => (locked ? back() : void cancel())}>
            {locked ? 'Tilbage' : 'Annuller'}
          </button>
          {!locked && !imp && (
            <button type="button" className="btn big" disabled={busy} onClick={(e) => void submit(e, 'ny')} title="Gem og registrér den næste skade samme sted">
              Gem og ny skade
            </button>
          )}
          {imp && naeste && (
            <button type="button" className="btn big" disabled={busy} onClick={(e) => void submit(e, 'naeste')} title="Gem og gå til den næste skade">
              Gem og næste
            </button>
          )}
          {!locked && (
            <button className="btn primary big" disabled={busy}>
              Gem
            </button>
          )}
        </div>
      </div>
      {error && <p className="notice err">{error}</p>}
      {imp && (
        <p className="notice small">
          Teksten kommer fra den færdige rapport og kan ikke rettes her. Tag et <strong>oversigtsfoto</strong> og markér skaden, og tag et <strong>nærfoto</strong>.
        </p>
      )}
      {justSaved && !dirty && <p className="notice ok">Skaden er gemt. Du kan registrere den næste samme sted.</p>}
      {restored && (
        <p className="notice warn">
          Ugemte ændringer fra sidst er hentet frem. Tryk Gem for at beholde dem, eller Annuller for at kassere dem.
        </p>
      )}

      <div className="damage-cols">
        {/* Sted og fotos øverst, så Risiko står ud for Vurdering */}
        <section className={`card sted da-sted ${hasSted ? '' : 'sted-missing'}`}>
          <div className="sted-head">
            <h2>Hvor er skaden?</h2>
            {ctx.buildings.length > 1 && (
              <div className="segmented sted-buildings" role="radiogroup" aria-label="Bygning">
                {ctx.buildings.map((b) => (
                  <button type="button" key={b.id} role="radio" aria-checked={b.id === d.building_id} className={b.id === d.building_id ? 'on' : ''} disabled={tekstLaast} onClick={() => chooseBuilding(b.id)}>
                    {b.litra ? `${b.litra}. ` : ''}
                    {b.navn || 'Bygning'}
                  </button>
                ))}
              </div>
            )}
          </div>
          <div className="sted-row">
            <span className="sted-label">Udvendigt</span>
            <div className="chips" role="radiogroup" aria-label="Bygningsdel udvendigt">
              {BYGNINGSDELE.map((del) => {
                const on = d.placering === 'udvendig' && d.bygningsdel === del
                return (
                  <button type="button" key={del} role="radio" aria-checked={on} className={`chip ${on ? 'on' : ''}`} disabled={tekstLaast} onClick={() => chooseDel(del)}>
                    {BYGNINGSDEL_LABEL[del]}
                  </button>
                )
              })}
            </div>
          </div>
          <div className="sted-row">
            <span className="sted-label">Indvendigt</span>
            <div className="chips" role="radiogroup" aria-label="Rum">
              {buildingRooms.map((r) => {
                const on = d.room_id === r.id
                return (
                  <button type="button" key={r.id} role="radio" aria-checked={on} className={`chip ${on ? 'on' : ''}`} disabled={tekstLaast} onClick={() => chooseRoom(r.id)}>
                    {[r.etage, r.navn].filter(Boolean).join(' – ')}
                  </button>
                )
              })}
              {!tekstLaast && (
                <button type="button" className={`chip add ${nytRum && d.room_id === nytRum.id ? 'on' : ''}`} onClick={() => (nytRum && d.room_id === nytRum.id ? undefined : startNytRum())}>
                  + Nyt rum
                </button>
              )}
            </div>
          </div>
          {nytRum && d.room_id === nytRum.id && (
            <div className="nyt-rum">
              <div className="row-gap">
                <select value={nytRum.etage} onChange={(e) => editNytRum({ etage: e.target.value })} aria-label="Etage">
                  {ETAGER.map((x) => (
                    <option key={x}>{x}</option>
                  ))}
                </select>
                <SuggestInput autoFocus value={nytRum.navn} onChange={(e) => editNytRum({ navn: e.target.value })} suggestions={RUM_FORSLAG} placeholder="Rummets navn, fx Badeværelse mod nord" aria-label="Rummets navn" />
              </div>
              <div className="chips small">
                {RUM_HURTIG.map((n) => (
                  <button type="button" key={n} className={`chip ${nytRum.navn === n ? 'on' : ''}`} onClick={() => editNytRum({ navn: n })}>
                    {n}
                  </button>
                ))}
              </div>
              <p className="muted small" style={{ margin: 0 }}>
                Rummet oprettes, når skaden gemmes.
              </p>
            </div>
          )}
        </section>

        <section className="card damage-photos da-fotos">
          <div className="card-head">
            <h2>Fotos</h2>
            {!locked && (
              <div className="row-gap">
                {kameraMuligt() ? (
                  <button type="button" className="btn big primary" onClick={openCamera}>
                    📷 Tag fotos
                  </button>
                ) : (
                  <label className="btn big primary file-btn">
                    📷 Tag foto
                    <input type="file" accept="image/*" capture="environment" onChange={(e) => void addFiles(e.target.files, alleSlags.includes('oversigt') ? 'naer' : 'oversigt').then(() => (e.target.value = ''))} />
                  </label>
                )}
                <label className="btn big file-btn">
                  Vælg billeder
                  <input type="file" accept="image/*" multiple onChange={(e) => void addFiles(e.target.files, null).then(() => (e.target.value = ''))} />
                </label>
              </div>
            )}
          </div>
          {!locked && (!alleSlags.includes('oversigt') || !alleSlags.includes('naer')) && (
            <p className="muted small">
              Tag et <strong>oversigtsfoto</strong> langt fra og markér skaden på det, og et <strong>nærfoto</strong> af selve skaden. Så kan køberen se, hvor skaden sidder, og zoome ind.
            </p>
          )}
          {(photos?.length ?? 0) + newPhotos.length === 0 && <p className="muted" style={{ margin: 0 }}>Ingen fotos endnu.</p>}
          <ul className="photo-grid">
            {(photos ?? []).map((p) => (
              <li key={p.id}>
                <StoredPhoto photo={p} markering={slagsOf(p) === 'oversigt' ? markOf(p) : null} onMark={!locked && slagsOf(p) === 'oversigt' ? (url) => setMarking({ id: p.id, url, markering: markOf(p) ?? null }) : undefined} />
                <SlagsPicker value={slagsOf(p)} disabled={locked} onChange={(v) => setPhotoMeta(p.id, { slags: v })} />
                <input
                  value={captions[p.id] ?? p.tekst ?? ''}
                  onChange={(e) => {
                    setCaptions({ ...captions, [p.id]: e.target.value })
                    setDirty(true)
                  }}
                  placeholder="Billedtekst"
                  disabled={locked}
                  aria-label="Billedtekst"
                />
                {!locked && (
                  <button type="button" className="photo-del" aria-label="Slet foto" onClick={() => window.confirm('Slet fotoet?') && void deletePhoto(p)}>
                    ×
                  </button>
                )}
              </li>
            ))}
            {newPhotos.map((p) => (
              <li key={p.id}>
                <button type="button" className="photo-markbtn" disabled={p.slags !== 'oversigt'} onClick={() => setMarking({ id: p.id, url: p.url, markering: p.markering })}>
                  <MarkedImage src={p.url} markering={p.slags === 'oversigt' ? p.markering : null} />
                  {p.slags === 'oversigt' && <span className="photo-markhint">{p.markering ? 'Flyt markering' : 'Markér skaden'}</span>}
                </button>
                <SlagsPicker value={p.slags} onChange={(v) => setPhotoMeta(p.id, { slags: v })} />
                <input
                  value={p.tekst}
                  onChange={(e) => {
                    setNewPhotos((all) => all.map((x) => (x.id === p.id ? { ...x, tekst: e.target.value } : x)))
                    setDirty(true)
                  }}
                  placeholder="Billedtekst"
                  aria-label="Billedtekst"
                />
                <button type="button" className="photo-del" aria-label="Fjern foto" onClick={() => removeNewPhoto(p.id)}>
                  ×
                </button>
                <span className="photo-new">Gemmes med skaden</span>
              </li>
            ))}
          </ul>
        </section>

        <section className="card damage-texts da-tekst">
          <div>
            <span className="field-label">Vurdering</span>
            <div className="v-picker" role="radiogroup" aria-label="Vurdering">
              {(Object.keys(VURDERING_LABEL) as Vurdering[]).map((v) => (
                <button
                  type="button"
                  key={v}
                  role="radio"
                  aria-checked={d.vurdering === v}
                  className={`v-option v-${v} ${d.vurdering === v ? 'on' : ''}`}
                  onClick={() => set('vurdering', v)}
                  disabled={tekstLaast}
                >
                  <VurderingIkon v={v} title={false} />
                  {VURDERING_LABEL[v]}
                </button>
              ))}
            </div>
          </div>
          <label>
            Skade
            <textarea rows={3} value={d.skade} onChange={(e) => set('skade', e.target.value)} disabled={tekstLaast} placeholder="Beskriv skaden, eller vælg en tekst nedenfor" />
          </label>
          {!tekstLaast && (
            <Library
              kategori={hasSted ? kategori : ''}
              placering={hasSted ? d.placering : null}
              kategoriValg={d.placering === 'indvendig' && hasSted ? { value: kategori, gaettet, onChange: (k) => (setKat(k === gaettet ? null : k), setDirty(true)) } : null}
              own={ownTexts(ctx.texts, userId)}
              hidden={ctx.hidden}
              onPick={pick}
            />
          )}
        </section>
        <section className="card damage-texts da-risiko">
          <PhraseField label="Risiko" value={d.risiko} onChange={(v) => set('risiko', v)} kind="risiko" own={ctx.phrases} kategori={kategori} disabled={tekstLaast} />
          <PhraseField label="Bemærkning" value={d.bemaerkning} onChange={(v) => set('bemaerkning', v)} kind="bemaerkning" own={ctx.phrases} kategori={kategori} disabled={tekstLaast} />
          {!tekstLaast && (
            <div className="gem-tekst">
              <span className="field-label">Gem teksten i biblioteket</span>
              <div className="segmented small" role="radiogroup" aria-label="Gem teksten i biblioteket">
                {gemValg.map(([v, l]) => (
                  <button
                    type="button"
                    key={v}
                    role="radio"
                    aria-checked={gemTekst === v}
                    className={gemTekst === v ? 'on' : ''}
                    onClick={() => {
                      setGemTekst(v)
                      setDirty(true)
                    }}
                  >
                    {l}
                  </button>
                ))}
              </div>
            </div>
          )}
        </section>

        {!isNew && !tekstLaast && (
          <button type="button" className="btn danger da-slet" onClick={() => void onDelete()}>
            Slet skade
          </button>
        )}
      </div>

      {camera && (
        <CameraDialog
          start={alleSlags.includes('oversigt') ? 'naer' : 'oversigt'}
          onCapture={(blob, slags) => void addBlobs([blob], slags, false).then((a) => shots.current.push(...a))}
          onClose={closeCamera}
        />
      )}
      {marking && (
        <MarkDialog
          url={marking.url}
          markering={marking.markering}
          onCancel={() => setMarking(null)}
          onSave={(m) => {
            setPhotoMeta(marking.id, { markering: m })
            setMarking(null)
          }}
        />
      )}
    </form>
  )
}

function Library({
  kategori,
  placering,
  kategoriValg,
  own,
  hidden,
  onPick,
}: {
  kategori: string
  placering: Placering | null
  /** Indvendigt kan kategorien vælges, hvis rummets navn ikke siger nok (fx en gang med fugt). */
  kategoriValg: { value: string; gaettet: string; onChange: (k: string) => void } | null
  own: LibraryText[]
  hidden: HiddenStandardText[]
  onPick: (t: LibraryText) => void
}) {
  const [q, setQ] = useState('')
  const [standard, setStandard] = useState<LibraryText[]>([])
  useEffect(() => {
    void loadSeed().then((s) => setStandard(standardTexts(s)))
  }, [])
  const [kilde, setKilde] = useTekstKilde()
  const { here, other } = useMemo(
    () => suggest(visibleLibrary(standard, own, hidden).filter((t) => matchKilde(kilde, t.kilde !== 'standard')), kategori, placering, q),
    [own, standard, hidden, kategori, placering, q, kilde],
  )
  const fra = kilde === 'egne' ? ' blandt egne tekster' : kilde === 'bibliotek' ? ' i biblioteket' : ''
  const item = (t: LibraryText, andet = false) => (
    <li key={t.id}>
      <button type="button" onClick={() => onPick(t)}>
        <VurderingIkon v={t.vurdering} className="lib-vi" />
        <span className="library-text">{t.skade}</span>
        {andet && <span className="library-kat">{t.kategori}</span>}
        {t.kilde !== 'standard' && <span className="library-src">{t.kilde === 'mine' ? 'Min' : 'Firma'}</span>}
      </button>
    </li>
  )

  return (
    <div className="library">
      <div className="library-head">
        <strong>Skadestekster{kategori && !kategoriValg ? ` · ${kategori}` : ''}</strong>
        {kategoriValg && (
          <select className="library-kat-select" value={kategoriValg.value} onChange={(e) => kategoriValg.onChange(e.target.value)} aria-label="Vis skadestekster for">
            {KATEGORIER.indvendig.map((k) => (
              <option key={k} value={k}>
                {k}
                {k === kategoriValg.gaettet ? ' (ud fra rummet)' : ''}
              </option>
            ))}
          </select>
        )}
        <span className="spacer" />
        <Link to="/skadestekster" className="muted small">
          Ret skadestekster
        </Link>
      </div>
      <KildeFilter value={kilde} onChange={setKilde} />
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder={kategori ? `Søg i ${kategori.toLowerCase()}, fx revner` : 'Søg i alle skadestekster'} aria-label="Søg i skadestekster" />
      {!kategori && !q ? (
        <p className="muted small library-hint">Vælg først, hvor skaden er, så vises de skadestekster, der passer til stedet.</p>
      ) : (
        <ul className="library-list">
          {here.length === 0 && <li className="muted small">{kategori ? `Ingen tekster for ${kategori.toLowerCase()}${fra}${q ? ' med den søgning' : ''}.` : `Ingen tekster fundet${fra}.`}</li>}
          {here.map((t) => item(t))}
          {other.length > 0 && <li className="library-divider">Fra andre steder</li>}
          {other.map((t) => item(t, true))}
        </ul>
      )}
    </div>
  )
}

function StoredPhoto({ photo, markering, onMark }: { photo: DamagePhoto; markering: Markering | null; onMark?: (url: string) => void }) {
  const [url, setUrl] = useState<string | null>(null)
  const [failed, setFailed] = useState(false)
  useEffect(() => {
    let u: string | null = null
    let alive = true
    void loadPhoto(photo.id, photo.storage_path).then((b) => {
      if (!alive) return
      if (!b) return setFailed(true)
      u = URL.createObjectURL(b)
      setUrl(u)
    })
    return () => {
      alive = false
      if (u) URL.revokeObjectURL(u)
    }
  }, [photo.id, photo.storage_path])
  if (!url) return <div className="photo-missing">{failed ? 'Fotoet kan hentes, når der er net' : 'Henter…'}</div>
  return (
    <button type="button" className="photo-markbtn" disabled={!onMark} onClick={() => onMark?.(url)}>
      <MarkedImage src={url} alt={photo.tekst ?? ''} markering={markering} />
      {onMark && <span className="photo-markhint">{markering ? 'Flyt markering' : 'Markér skaden'}</span>}
    </button>
  )
}

function SlagsPicker({ value, onChange, disabled }: { value: FotoSlags | null; onChange: (v: FotoSlags | null) => void; disabled?: boolean }) {
  return (
    <div className="slags-picker" role="group" aria-label="Fototype">
      {(['oversigt', 'naer'] as FotoSlags[]).map((k) => (
        <button key={k} type="button" className={value === k ? 'on' : ''} aria-pressed={value === k} disabled={disabled} onClick={() => onChange(value === k ? null : k)}>
          {SLAGS_LABEL[k]}
        </button>
      ))}
    </div>
  )
}

/** Tryk på billedet, der hvor skaden sidder. */
function MarkDialog({ url, markering, onSave, onCancel }: { url: string; markering: Markering | null; onSave: (m: Markering | null) => void; onCancel: () => void }) {
  const [m, setM] = useState<Markering | null>(markering)
  function place(e: PointerEvent<HTMLSpanElement>) {
    const r = e.currentTarget.getBoundingClientRect()
    const clamp = (v: number) => Math.min(1, Math.max(0, v))
    setM({ x: Math.round(clamp((e.clientX - r.left) / r.width) * 1000) / 1000, y: Math.round(clamp((e.clientY - r.top) / r.height) * 1000) / 1000 })
  }
  return (
    <div className="mark-dialog" role="dialog" aria-modal="true" aria-label="Markér skaden">
      <p className="mark-help">Tryk på billedet, der hvor skaden sidder.</p>
      <div className="mark-stage">
        <span onPointerDown={place} className="mark-target">
          <MarkedImage src={url} markering={m} />
        </span>
      </div>
      <div className="row-gap mark-actions">
        <button type="button" className="btn big" onClick={onCancel}>
          Annullér
        </button>
        <button type="button" className="btn big" onClick={() => setM(null)} disabled={!m}>
          Fjern markering
        </button>
        <span className="spacer" />
        <button type="button" className="btn primary big" onClick={() => onSave(m)}>
          Gem markering
        </button>
      </div>
    </div>
  )
}
