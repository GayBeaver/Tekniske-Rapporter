import { useEffect, useMemo, useRef, useState, type FormEvent, type PointerEvent } from 'react'
import { Link, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { db } from '../lib/db'
import { damageNumbers, deleteDamage, deletePhoto, newId, nextSort, saveDamage, saveDamageText, savePhoto } from '../lib/damages'
import { loadPhoto, photoPath, shrinkPhoto } from '../lib/photos'
import { clearDraft, loadDraft, saveDraft } from '../lib/draft'
import { canEditOwn, kategoriFor, loadSeed, ownTexts, standardTexts, suggest, visibleLibrary, type LibraryText } from '../lib/skadestekster'
import { PhraseField } from '../components/PhraseField'
import { MarkedImage, SLAGS_LABEL, type FotoSlags, type Markering } from '../visuel/Marker'
import { BYGNINGSDEL_LABEL, VURDERING_LABEL, type Bygningsdel, type Damage, type DamagePhoto, type HiddenStandardText, type Vurdering } from '../lib/types'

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

/** Ugemte ændringer på en skade. Fotoene ligger i photo_blobs, så kun deres id, tekst og type gemmes her. */
interface DamageDraft {
  d: Damage
  newPhotos: { id: string; tekst: string; slags: FotoSlags | null; markering: Markering | null }[]
  captions: Record<string, string>
  meta: Record<string, PhotoMeta>
  gemTekst: GemTekst
}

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
    return { c, buildings, rooms, damages, texts, hidden, phrases }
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
    const building = ctx.buildings.find((b) => b.id === params.get('bygning'))
    const room = ctx.rooms.find((r) => r.id === params.get('rum'))
    const del = params.get('del') as Bygningsdel | null
    if (!building || (!room && !del)) return setMissing(true)
    const now = new Date().toISOString()
    setD({
      id: newId(),
      case_id: ctx.c.id,
      company_id: ctx.c.company_id,
      building_id: building.id,
      placering: room ? 'indvendig' : 'udvendig',
      bygningsdel: room ? null : del,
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
    }
    void saveDraft(draftKey, draft)
  }, [dirty, d, newPhotos, captions, meta, gemTekst, draftKey])

  if (missing) return <p>Skaden findes ikke, eller den er slettet.</p>
  if (!ctx || !d || !ctx.c) return <p className="muted">Indlæser…</p>

  const c = ctx.c
  const locked = c.status === 'indberettet'
  const building = ctx.buildings.find((b) => b.id === d.building_id)
  const room = ctx.rooms.find((r) => r.id === d.room_id)
  const where = [
    building ? `${building.litra ? building.litra + '. ' : ''}${building.navn}` : '',
    d.placering === 'udvendig' ? (d.bygningsdel ? BYGNINGSDEL_LABEL[d.bygningsdel] : '') : [room?.etage, room?.navn].filter(Boolean).join(' – '),
  ]
    .filter(Boolean)
    .join(' · ')
  const kategori = kategoriFor(d.placering, d.bygningsdel, room?.etage, room?.navn)
  const nr = isNew ? null : damageNumbers(ctx.buildings, ctx.rooms, ctx.damages).get(d.id)
  const set = <K extends keyof Damage>(k: K, v: Damage[K]) => {
    setD({ ...d, [k]: v })
    setDirty(true)
  }
  // Er skaden startet fra en egen tekst, som brugeren må rette, kan den tekst opdateres herfra.
  const ownSource = ctx.texts.find((t) => t.id === d.skadestekst_id && canEditOwn(t, userId, role))
  const back = () => navigate(`/sager/${c.id}/skader`)
  const sameSpotUrl = `/sager/${c.id}/skader/ny?bygning=${d.building_id}&${d.room_id ? `rum=${d.room_id}` : `del=${d.bygningsdel}`}`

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

  async function addFiles(files: FileList | null, slags: FotoSlags | null) {
    if (!files?.length) return
    const added: NewPhoto[] = []
    for (const f of Array.from(files)) {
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
    if (slags === 'oversigt' && added.length === 1) setMarking({ id: added[0].id, url: added[0].url, markering: null })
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

  async function submit(e: FormEvent, next = false) {
    e.preventDefault()
    if (!d) return
    if (!d.skade.trim()) {
      setError('Skriv en skadetekst, eller vælg en fra biblioteket.')
      return
    }
    setBusy(true)
    setError(null)
    try {
      const clean = (s: string | null) => (s?.trim() ? s.trim() : null)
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
      if (next) navigate(sameSpotUrl, { state: { saved: true } })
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

  return (
    <form onSubmit={(e) => void submit(e)} className="case-form wide damage-form">
      <div className="page-head">
        <div>
          <h1>{isNew ? 'Ny skade' : `Skade nr. ${nr ?? ''}`}</h1>
          <p className="muted small" style={{ margin: 0 }}>
            {where}
          </p>
        </div>
        <div className="row-gap">
          <button type="button" className="btn big" onClick={() => (locked ? back() : void cancel())}>
            {locked ? 'Tilbage' : 'Annuller'}
          </button>
          {!locked && (
            <button type="button" className="btn big" disabled={busy} onClick={(e) => void submit(e, true)} title="Gem og registrér den næste skade samme sted">
              Gem og ny skade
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
      {justSaved && !dirty && <p className="notice ok">Skaden er gemt. Du kan registrere den næste samme sted.</p>}
      {restored && (
        <p className="notice warn">
          Ugemte ændringer fra sidst er hentet frem. Tryk Gem for at beholde dem, eller Annuller for at kassere dem.
        </p>
      )}

      <div className="damage-cols">
        <section className="card damage-side">
          <div className="card-head">
            <h2>Fotos</h2>
            {!locked && (
              <div className="row-gap">
                <label className="btn big primary file-btn">
                  Oversigtsfoto
                  <input type="file" accept="image/*" capture="environment" onChange={(e) => void addFiles(e.target.files, 'oversigt').then(() => (e.target.value = ''))} />
                </label>
                <label className="btn big primary file-btn">
                  Nærfoto
                  <input type="file" accept="image/*" capture="environment" onChange={(e) => void addFiles(e.target.files, 'naer').then(() => (e.target.value = ''))} />
                </label>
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
          {(photos?.length ?? 0) + newPhotos.length === 0 && <p className="muted">Ingen fotos endnu.</p>}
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
        <div className="damage-main">

          <section className="card">
            <h2>Vurdering</h2>
            <div className="v-picker" role="radiogroup" aria-label="Vurdering">
              {(Object.keys(VURDERING_LABEL) as Vurdering[]).map((v) => (
                <button
                  type="button"
                  key={v}
                  role="radio"
                  aria-checked={d.vurdering === v}
                  className={`v-option v-${v} ${d.vurdering === v ? 'on' : ''}`}
                  onClick={() => set('vurdering', v)}
                  disabled={locked}
                >
                  {VURDERING_LABEL[v]}
                </button>
              ))}
            </div>
          </section>

          <section className="card damage-texts">
            <label>
              Skade
              <textarea rows={3} value={d.skade} onChange={(e) => set('skade', e.target.value)} disabled={locked} placeholder="Beskriv skaden, eller vælg en tekst nedenfor" />
            </label>
            {!locked && <Library kategori={kategori} placering={d.placering} own={ownTexts(ctx.texts, userId)} hidden={ctx.hidden} onPick={pick} />}
            <PhraseField label="Risiko" value={d.risiko} onChange={(v) => set('risiko', v)} kind="risiko" own={ctx.phrases} disabled={locked} />
            <PhraseField label="Bemærkning" value={d.bemaerkning} onChange={(v) => set('bemaerkning', v)} kind="bemaerkning" own={ctx.phrases} disabled={locked} />
            {!locked && (
              <label className="gem-tekst">
                Gem teksten i biblioteket
                <select value={gemTekst} onChange={(e) => {
                    setGemTekst(e.target.value as GemTekst)
                    setDirty(true)
                  }}>
                  <option value="nej">Nej</option>
                  <option value="mine">Ja, i mit bibliotek</option>
                  <option value="firma">Ja, i firmaets bibliotek</option>
                  {ownSource && <option value="opdater">Ja, opdatér den valgte tekst</option>}
                </select>
              </label>
            )}
          </section>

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

          {!isNew && !locked && (
            <button type="button" className="btn danger" onClick={() => void onDelete()}>
              Slet skade
            </button>
          )}
        </div>
      </div>
    </form>
  )
}

function Library({
  kategori,
  placering,
  own,
  hidden,
  onPick,
}: {
  kategori: string
  placering: Damage['placering']
  own: LibraryText[]
  hidden: HiddenStandardText[]
  onPick: (t: LibraryText) => void
}) {
  const [q, setQ] = useState('')
  const [standard, setStandard] = useState<LibraryText[]>([])
  useEffect(() => {
    void loadSeed().then((s) => setStandard(standardTexts(s)))
  }, [])
  const hits = useMemo(() => suggest(visibleLibrary(standard, own, hidden), kategori, placering, q), [own, standard, hidden, kategori, placering, q])

  return (
    <div className="library">
      <div className="library-head">
        <strong>Skadestekster</strong>
        <span className="muted small">
          {q ? 'Søger i alle kategorier' : kategori} · <Link to="/skadestekster">Ret biblioteket</Link>
        </span>
      </div>
      <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søg, fx revner, fliser, undertag" aria-label="Søg i skadestekster" />
      <ul className="library-list">
        {hits.length === 0 && <li className="muted small">Ingen tekster fundet.</li>}
        {hits.map((t) => (
          <li key={t.id}>
            <button type="button" onClick={() => onPick(t)}>
              <span className={`v-dot v-${t.vurdering}`} title={VURDERING_LABEL[t.vurdering]} />
              <span className="library-text">{t.skade}</span>
              {t.kilde !== 'standard' && <span className="library-src">{t.kilde === 'mine' ? 'Min' : 'Firma'}</span>}
            </button>
          </li>
        ))}
      </ul>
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
