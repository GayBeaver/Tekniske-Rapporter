import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react'
import { SuggestInput } from '../components/SuggestInput'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { db } from '../lib/db'
import { deleteDamageText, deleteHiddenTexts, deletePhrase, newId, saveDamageText, saveHiddenText, savePhrase } from '../lib/damages'
import {
  KATEGORIER,
  canEditOwn,
  hiddenStandardIds,
  importRows,
  loadSeed,
  parseCsv,
  standardTexts,
  toCsv,
  type LibraryText,
  type Seed,
} from '../lib/skadestekster'
import { PhraseField } from '../components/PhraseField'
import { KildeFilter, useTekstKilde, type TekstKilde } from '../components/KildeFilter'
import { VURDERING_LABEL, type DamageText, type PhraseKind, type PhraseText, type Placering, type Vurdering } from '../lib/types'
import { VurderingIkon } from '../components/VurderingIkon'

type Kilde = 'alle' | 'egne' | 'mine' | 'firma' | 'standard' | 'skjulte'
type Sortering = 'brugt' | 'alfabet' | 'nyeste'

/** En tekst på listen, med det siden skal vide om den. */
interface Item extends LibraryText {
  row?: DamageText
  hidden: boolean
  replacedBy?: string
  used: number
  updated?: string
}

/** Utfyldt formular til en ny eller rettet egen tekst. */
interface Draft {
  row: DamageText
  replace: boolean
  isNew: boolean
}

const PLACERING_LABEL: Record<Placering, string> = { udvendig: 'Uden på', indvendig: 'Inde i' }
const VURDERINGER = Object.keys(VURDERING_LABEL) as Vurdering[]
const pickText = ({ placering, kategori, vurdering, skade, risiko, bemaerkning, user_id }: DamageText) => ({
  placering,
  kategori,
  vurdering,
  skade,
  risiko,
  bemaerkning,
  user_id,
})
const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/** Firmaets skadestekstbibliotek: egne tekster, standardteksterne og egne risiko- og bemærkningstekster. */
export function SkadeteksterPage() {
  const { session, activeCompany, role } = useAuth()
  const userId = session?.user.id ?? ''
  const companyId = activeCompany?.id ?? ''
  const isAdmin = role === 'admin'

  const data = useLiveQuery(async () => {
    const [texts, hidden, phrases, damages] = await Promise.all([
      db.damage_texts.where('company_id').equals(companyId).toArray(),
      db.hidden_standard_texts.where('company_id').equals(companyId).toArray(),
      db.phrase_texts.where('company_id').equals(companyId).toArray(),
      db.damages.where('company_id').equals(companyId).toArray(),
    ])
    const used = new Map<string, number>()
    for (const d of damages) if (d.skadestekst_id) used.set(d.skadestekst_id, (used.get(d.skadestekst_id) ?? 0) + 1)
    return { texts, hidden, phrases, used }
  }, [companyId])
  const [seed, setSeed] = useState<Seed | null>(null)
  useEffect(() => {
    void loadSeed().then(setSeed)
  }, [])

  const [tab, setTab] = useState<'skader' | 'fraser'>('skader')
  const [kilde, setKilde] = useState<Kilde>('alle')
  const [placering, setPlacering] = useState<Placering | ''>('')
  const [kategori, setKategori] = useState('')
  const [vurdering, setVurdering] = useState<Vurdering | ''>('')
  const [q, setQ] = useState('')
  const [sort, setSort] = useState<Sortering>('brugt')
  const [draft, setDraft] = useState<Draft | null>(null)
  const [importing, setImporting] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)

  const items = useMemo<Item[]>(() => {
    if (!data || !seed) return []
    const own: Item[] = data.texts.map((r) => ({
      ...r,
      kilde: r.user_id === userId ? 'mine' : 'firma',
      row: r,
      hidden: false,
      used: data.used.get(r.id) ?? 0,
      updated: r.updated_at,
    }))
    const replaced = new Map(data.texts.filter((t) => t.standard_id).map((t) => [t.standard_id!, t.id]))
    const hiddenIds = new Set(data.hidden.map((h) => h.standard_id))
    const std: Item[] = standardTexts(seed).map((t) => ({
      ...t,
      hidden: hiddenIds.has(t.id),
      replacedBy: replaced.get(t.id),
      used: data.used.get(t.id) ?? 0,
    }))
    return [...own, ...std]
  }, [data, seed, userId])

  const counts = useMemo(() => {
    const skip = data ? hiddenStandardIds(data.texts, data.hidden) : new Set<string>()
    return {
      mine: items.filter((t) => t.kilde === 'mine').length,
      firma: items.filter((t) => t.kilde === 'firma').length,
      standard: items.filter((t) => t.kilde === 'standard' && !skip.has(t.id)).length,
      skjulte: items.filter((t) => t.kilde === 'standard' && skip.has(t.id)).length,
    }
  }, [items, data])

  const shown = useMemo(() => {
    const words = norm(q).split(' ').filter(Boolean)
    const out = items.filter((t) => {
      const gone = t.hidden || !!t.replacedBy
      if (kilde === 'skjulte') {
        if (t.kilde !== 'standard' || !gone) return false
      } else if (t.kilde === 'standard' && gone) return false
      if (kilde === 'egne' && t.kilde === 'standard') return false
      if ((kilde === 'mine' || kilde === 'firma' || kilde === 'standard') && t.kilde !== kilde) return false
      if (placering && t.placering !== placering) return false
      if (kategori && t.kategori !== kategori) return false
      if (vurdering && t.vurdering !== vurdering) return false
      return words.every((w) => norm(`${t.skade} ${t.risiko ?? ''} ${t.bemaerkning ?? ''}`).includes(w))
    })
    const cmp: Record<Sortering, (a: Item, b: Item) => number> = {
      brugt: (a, b) => b.used - a.used || b.brugt - a.brugt || a.skade.localeCompare(b.skade, 'da'),
      alfabet: (a, b) => a.skade.localeCompare(b.skade, 'da'),
      nyeste: (a, b) => (b.updated ?? '').localeCompare(a.updated ?? '') || a.skade.localeCompare(b.skade, 'da'),
    }
    // Egne tekster står altid før standardteksterne i samme kategori.
    return out.sort((a, b) => Number(a.kilde === 'standard') - Number(b.kilde === 'standard') || cmp[sort](a, b))
  }, [items, kilde, placering, kategori, vurdering, q, sort])

  // Grupper efter placering og kategori i rapportens rækkefølge.
  const groups = useMemo(() => {
    const order = (p: Placering, k: string) => {
      const i = KATEGORIER[p].indexOf(k)
      return (p === 'udvendig' ? 0 : 100) + (i < 0 ? 99 : i)
    }
    const map = new Map<string, { placering: Placering; kategori: string; items: Item[] }>()
    for (const t of shown) {
      const key = `${t.placering}|${t.kategori}`
      if (!map.has(key)) map.set(key, { placering: t.placering, kategori: t.kategori, items: [] })
      map.get(key)!.items.push(t)
    }
    return [...map.values()].sort((a, b) => order(a.placering, a.kategori) - order(b.placering, b.kategori) || a.kategori.localeCompare(b.kategori, 'da'))
  }, [shown])

  const allKategorier = useMemo(() => {
    const set = new Set<string>()
    for (const p of placering ? [placering] : (['udvendig', 'indvendig'] as Placering[])) KATEGORIER[p].forEach((k) => set.add(k))
    for (const t of items) if (!placering || t.placering === placering) set.add(t.kategori)
    return [...set]
  }, [items, placering])

  if (!data || !seed) return <p className="muted">Indlæser…</p>

  function blank(from?: Partial<DamageText>): DamageText {
    const now = new Date().toISOString()
    return {
      id: newId(),
      company_id: companyId,
      user_id: isAdmin ? null : userId,
      placering: placering || 'udvendig',
      kategori: kategori || KATEGORIER[placering || 'udvendig'][0],
      vurdering: 'alvorlig',
      skade: '',
      risiko: null,
      bemaerkning: null,
      brugt: 0,
      standard_id: null,
      created_by: userId,
      created_at: now,
      updated_at: now,
      ...from,
    }
  }

  function copyStandard(t: Item) {
    setDraft({
      row: blank({
        placering: t.placering,
        kategori: t.kategori,
        vurdering: t.vurdering,
        skade: t.skade,
        risiko: t.risiko,
        bemaerkning: t.bemaerkning,
        standard_id: t.id,
      }),
      replace: true,
      isNew: true,
    })
  }

  async function hide(t: Item) {
    const now = new Date().toISOString()
    await saveHiddenText({ id: newId(), company_id: companyId, standard_id: t.id, created_by: userId, created_at: now, updated_at: now })
    setNotice('Standardteksten er skjult for hele firmaet. Du finder den under "Skjulte", hvis den skal vises igen.')
  }

  async function unhide(t: Item) {
    await deleteHiddenTexts(data!.hidden.filter((h) => h.standard_id === t.id))
    // En egen kopi, der erstatter teksten, bliver ved med at være der; den mister bare koblingen.
    const copy = data!.texts.find((x) => x.id === t.replacedBy)
    if (copy && canEditOwn(copy, userId, role)) await saveDamageText({ ...copy, standard_id: null })
  }

  async function remove(t: Item) {
    if (!t.row) return
    const msg = t.used
      ? `Slet teksten? Den er brugt på ${t.used} ${t.used === 1 ? 'skade' : 'skader'}, men de skader beholder deres tekst.`
      : 'Slet teksten? Det kan ikke fortrydes.'
    if (!window.confirm(msg)) return
    await deleteDamageText(t.row)
  }

  async function exportCsv() {
    const rows = shown.length ? shown : items
    const blob = new Blob([toCsv(rows)], { type: 'text/csv;charset=utf-8' })
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = `skadestekster-${new Date().toISOString().slice(0, 10)}.csv`
    a.click()
    setTimeout(() => URL.revokeObjectURL(a.href), 1000)
  }

  return (
    <div className="texts-page">
      <div className="page-head">
        <div>
          <h1>Skadestekster</h1>
          <p className="muted small" style={{ margin: 0 }}>
            Firmaets eget bibliotek. Teksterne foreslås, når I registrerer skader, og de virker også uden net.
          </p>
        </div>
        {tab === 'skader' && (
          <div className="row-gap">
            <button type="button" className="btn" onClick={() => setImporting(true)}>
              Importér
            </button>
            <button type="button" className="btn" onClick={() => void exportCsv()} title="Henter de viste tekster som CSV-fil til Excel">
              Eksportér
            </button>
            <button type="button" className="btn primary big" onClick={() => setDraft({ row: blank(), replace: false, isNew: true })}>
              Ny skadestekst
            </button>
          </div>
        )}
      </div>

      <div className="segmented texts-tabs">
        <button type="button" className={tab === 'skader' ? 'on' : ''} onClick={() => setTab('skader')}>
          Skadestekster
        </button>
        <button type="button" className={tab === 'fraser' ? 'on' : ''} onClick={() => setTab('fraser')}>
          Risiko og bemærkning
        </button>
      </div>

      {notice && (
        <p className="notice ok" onClick={() => setNotice(null)}>
          {notice}
        </p>
      )}

      {tab === 'fraser' ? (
        <PhraseSection phrases={data.phrases} seed={seed} userId={userId} companyId={companyId} isAdmin={isAdmin} />
      ) : (
        <>
          <div className="segmented kilde-tabs" role="tablist" aria-label="Vis tekster">
            {(
              [
                ['alle', 'Alle', null],
                ['egne', 'Egne', counts.mine + counts.firma],
                ['mine', 'Mine', counts.mine],
                ['firma', 'Firmaets', counts.firma],
                ['standard', 'Biblioteket', counts.standard],
                ['skjulte', 'Skjulte', counts.skjulte],
              ] as [Kilde, string, number | null][]
            ).map(([k, label, n]) => (
              <button type="button" role="tab" aria-selected={kilde === k} key={k} className={kilde === k ? 'on' : ''} onClick={() => setKilde(k)}>
                {label}
                {n !== null && <span className="tab-count">{n}</span>}
              </button>
            ))}
          </div>

          <div className="filters">
            <input type="search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Søg i teksterne" aria-label="Søg" className="texts-search" />
            <select value={placering} onChange={(e) => (setPlacering(e.target.value as Placering | ''), setKategori(''))} aria-label="Placering">
              <option value="">Uden på og inde i</option>
              <option value="udvendig">Uden på</option>
              <option value="indvendig">Inde i</option>
            </select>
            <select value={kategori} onChange={(e) => setKategori(e.target.value)} aria-label="Kategori">
              <option value="">Alle kategorier</option>
              {allKategorier.map((k) => (
                <option key={k} value={k}>
                  {k}
                </option>
              ))}
            </select>
            <select value={vurdering} onChange={(e) => setVurdering(e.target.value as Vurdering | '')} aria-label="Vurdering">
              <option value="">Alle vurderinger</option>
              {VURDERINGER.map((v) => (
                <option key={v} value={v}>
                  {VURDERING_LABEL[v]}
                </option>
              ))}
            </select>
            <select value={sort} onChange={(e) => setSort(e.target.value as Sortering)} aria-label="Sortering">
              <option value="brugt">Mest brugt</option>
              <option value="alfabet">Alfabetisk</option>
              <option value="nyeste">Senest rettet</option>
            </select>
          </div>

          {kilde === 'skjulte' && (
            <p className="notice">
              Skjulte standardtekster foreslås ikke på skaderne. En tekst er skjult, fordi en administrator har skjult den, eller fordi en
              egen tekst erstatter den.
            </p>
          )}
          {(kilde === 'egne' || kilde === 'mine' || kilde === 'firma') && shown.length === 0 && !q && (
            <div className="card empty">
              <p>Ingen egne tekster endnu.</p>
              <p className="muted small">
                Skriv en ny, kopiér en standardtekst og ret den til, importér fra Excel, eller vælg "Gem teksten i biblioteket", når du registrerer
                en skade.
              </p>
            </div>
          )}
          {shown.length === 0 && (q || kilde === 'alle' || kilde === 'standard' || kilde === 'skjulte') && <p className="muted">Ingen tekster passer på søgningen.</p>}

          <p className="muted small">
            {shown.length} {shown.length === 1 ? 'tekst' : 'tekster'}
          </p>
          {groups.map((g) => (
            <section key={`${g.placering}|${g.kategori}`} className="texts-group">
              <h3>
                {PLACERING_LABEL[g.placering]} · {g.kategori}
              </h3>
              <ul className="texts-list">
                {g.items.map((t) => (
                  <TextRow
                    key={t.id}
                    t={t}
                    canEdit={!!t.row && canEditOwn(t.row, userId, role)}
                    isAdmin={isAdmin}
                    replacedBy={t.replacedBy ? data.texts.find((x) => x.id === t.replacedBy) : undefined}
                    canUnreplace={(copy) => canEditOwn(copy, userId, role)}
                    onEdit={() => t.row && setDraft({ row: t.row, replace: !!t.row.standard_id, isNew: false })}
                    onCopy={() => copyStandard(t)}
                    onDuplicate={() => t.row && setDraft({ row: blank(pickText(t.row)), replace: false, isNew: true })}
                    onDelete={() => void remove(t)}
                    onHide={() => void hide(t)}
                    onUnhide={() => void unhide(t)}
                  />
                ))}
              </ul>
            </section>
          ))}
        </>
      )}

      {draft && (
        <TextEditor
          draft={draft}
          phrases={data.phrases}
          userId={userId}
          isAdmin={isAdmin}
          canMove={!draft.row.user_id || draft.row.user_id === userId}
          onClose={() => setDraft(null)}
          onSaved={(msg) => (setDraft(null), setNotice(msg))}
        />
      )}
      {importing && (
        <ImportDialog
          companyId={companyId}
          userId={userId}
          isAdmin={isAdmin}
          existing={data.texts}
          onClose={() => setImporting(false)}
          onDone={(msg) => (setImporting(false), setNotice(msg))}
        />
      )}
    </div>
  )
}

function TextRow({
  t,
  canEdit,
  isAdmin,
  replacedBy,
  canUnreplace,
  onEdit,
  onCopy,
  onDuplicate,
  onDelete,
  onHide,
  onUnhide,
}: {
  t: Item
  canEdit: boolean
  isAdmin: boolean
  replacedBy?: DamageText
  canUnreplace: (copy: DamageText) => boolean
  onEdit: () => void
  onCopy: () => void
  onDuplicate: () => void
  onDelete: () => void
  onHide: () => void
  onUnhide: () => void
}) {
  const isStd = t.kilde === 'standard'
  return (
    <li className={`text-item ${isStd ? 'std' : 'own'}`}>
      <div className="text-main">
        <span className={`v-badge v-${t.vurdering}`}>
          <VurderingIkon v={t.vurdering} title={false} />
          {VURDERING_LABEL[t.vurdering]}
        </span>
        <p className="text-skade">{t.skade}</p>
        {t.risiko && (
          <p className="text-sub">
            <strong>Risiko:</strong> {t.risiko}
          </p>
        )}
        {t.bemaerkning && (
          <p className="text-sub">
            <strong>Bemærkning:</strong> {t.bemaerkning}
          </p>
        )}
        <p className="text-meta">
          <span className={`src-badge src-${t.kilde}`}>{t.kilde === 'mine' ? 'Min' : t.kilde === 'firma' ? 'Firmaets' : 'Biblioteket'}</span>
          {t.row?.standard_id && <span>Erstatter en standardtekst</span>}
          {replacedBy && <span>Erstattet af en egen tekst</span>}
          {t.hidden && <span>Skjult af firmaet</span>}
          {t.used > 0 && <span>Brugt på {t.used === 1 ? '1 skade' : `${t.used} skader`}</span>}
        </p>
      </div>
      <div className="text-actions">
        {isStd ? (
          <>
            {!replacedBy && (
              <button type="button" className="btn small" onClick={onCopy} title="Lav en egen kopi, der erstatter standardteksten">
                Kopiér og ret
              </button>
            )}
            {isAdmin && !t.hidden && !replacedBy && (
              <button type="button" className="btn small" onClick={onHide} title="Skjul for hele firmaet">
                Skjul
              </button>
            )}
            {(t.hidden && isAdmin) || (replacedBy && canUnreplace(replacedBy)) ? (
              <button type="button" className="btn small" onClick={onUnhide}>
                Vis igen
              </button>
            ) : null}
          </>
        ) : (
          <>
            {canEdit && (
              <button type="button" className="btn small" onClick={onEdit}>
                Ret
              </button>
            )}
            <button type="button" className="btn small" onClick={onDuplicate} title="Lav en ny tekst ud fra denne">
              Kopiér
            </button>
            {canEdit && (
              <button type="button" className="btn small danger" onClick={onDelete}>
                Slet
              </button>
            )}
          </>
        )}
      </div>
    </li>
  )
}

function TextEditor({
  draft,
  phrases,
  userId,
  isAdmin,
  canMove,
  onClose,
  onSaved,
}: {
  draft: Draft
  phrases: PhraseText[]
  userId: string
  isAdmin: boolean
  canMove: boolean
  onClose: () => void
  onSaved: (msg: string) => void
}) {
  const [t, setT] = useState<DamageText>(draft.row)
  const [replace, setReplace] = useState(draft.replace)
  const [error, setError] = useState<string | null>(null)
  const isNew = draft.isNew
  const set = <K extends keyof DamageText>(k: K, v: DamageText[K]) => setT((p) => ({ ...p, [k]: v }))
  const kategorier = KATEGORIER[t.placering]

  async function submit(e: FormEvent) {
    e.preventDefault()
    if (!t.skade.trim()) return setError('Skriv skadeteksten.')
    if (!t.kategori.trim()) return setError('Vælg eller skriv en kategori.')
    const clean = (s: string | null) => (s?.trim() ? s.trim() : null)
    await saveDamageText({
      ...t,
      kategori: t.kategori.trim(),
      skade: t.skade.trim(),
      risiko: clean(t.risiko),
      bemaerkning: clean(t.bemaerkning),
      standard_id: replace ? (draft.row.standard_id ?? null) : null,
    })
    onSaved(t.user_id ? 'Teksten er gemt i dit bibliotek.' : 'Teksten er gemt i firmaets bibliotek.')
  }

  return (
    <div className="modal-back" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal card case-form" onSubmit={(e) => void submit(e)} role="dialog" aria-modal="true" aria-label="Skadestekst">
        <div className="card-head">
          <h2 style={{ margin: 0 }}>{draft.row.standard_id && isNew ? 'Kopiér standardtekst' : isNew ? 'Ny skadestekst' : 'Ret skadestekst'}</h2>
          <button type="button" className="btn small" onClick={onClose}>
            Luk
          </button>
        </div>
        {error && <p className="notice err">{error}</p>}

        {canMove && (
          <label>
            Gem i
            <select value={t.user_id ? 'mine' : 'firma'} onChange={(e) => set('user_id', e.target.value === 'mine' ? userId : null)}>
              <option value="firma">Firmaets bibliotek (alle i firmaet kan bruge den)</option>
              <option value="mine">Mit bibliotek (kun mig)</option>
            </select>
            {!isAdmin && !t.user_id && <span className="muted small">Når teksten ligger i firmaets bibliotek, kan du og firmaets administratorer rette den.</span>}
          </label>
        )}

        <div className="grid2">
          <label>
            Placering
            <select
              value={t.placering}
              onChange={(e) => {
                const p = e.target.value as Placering
                setT((x) => ({ ...x, placering: p, kategori: KATEGORIER[p].includes(x.kategori) ? x.kategori : KATEGORIER[p][0] }))
              }}
            >
              <option value="udvendig">Uden på (tag, ydervægge …)</option>
              <option value="indvendig">Inde i (rum)</option>
            </select>
          </label>
          <label>
            Kategori
            <SuggestInput suggestions={kategorier} value={t.kategori} onChange={(e) => set('kategori', e.target.value)} />
          </label>
        </div>

        <div>
          <span className="field-label">Vurdering (forslag)</span>
          <div className="v-picker" role="radiogroup" aria-label="Vurdering">
            {VURDERINGER.map((v) => (
              <button
                type="button"
                key={v}
                role="radio"
                aria-checked={t.vurdering === v}
                className={`v-option v-${v} ${t.vurdering === v ? 'on' : ''}`}
                onClick={() => set('vurdering', v)}
              >
                <VurderingIkon v={v} title={false} />
                {VURDERING_LABEL[v]}
              </button>
            ))}
          </div>
        </div>

        <label>
          Skade
          <textarea rows={3} value={t.skade} onChange={(e) => set('skade', e.target.value)} autoFocus />
        </label>
        <PhraseField label="Risiko (forslag)" value={t.risiko} onChange={(v) => set('risiko', v)} kind="risiko" own={phrases} />
        <PhraseField label="Bemærkning (forslag)" value={t.bemaerkning} onChange={(v) => set('bemaerkning', v)} kind="bemaerkning" own={phrases} />

        {draft.row.standard_id && (
          <label className="toggle">
            <input type="checkbox" checked={replace} onChange={(e) => setReplace(e.target.checked)} />
            Erstat standardteksten (den foreslås ikke længere{t.user_id ? ' for dig' : ' i firmaet'})
          </label>
        )}

        <div className="row-gap">
          <button className="btn primary big">Gem</button>
          <button type="button" className="btn big" onClick={onClose}>
            Annuller
          </button>
        </div>
      </form>
    </div>
  )
}

function ImportDialog({
  companyId,
  userId,
  isAdmin,
  existing,
  onClose,
  onDone,
}: {
  companyId: string
  userId: string
  isAdmin: boolean
  existing: DamageText[]
  onClose: () => void
  onDone: (msg: string) => void
}) {
  const [result, setResult] = useState<ReturnType<typeof importRows> | null>(null)
  const [target, setTarget] = useState<'firma' | 'mine'>(isAdmin ? 'firma' : 'mine')
  const [busy, setBusy] = useState(false)
  const file = useRef<HTMLInputElement>(null)

  const known = new Set(existing.map((t) => norm(t.skade)))
  const fresh = result?.texts.filter((t) => !known.has(norm(t.skade))) ?? []
  const dupes = (result?.texts.length ?? 0) - fresh.length

  async function read(f: File | undefined) {
    if (!f) return
    const buf = await f.arrayBuffer()
    // Excel gemmer nogle gange CSV i Windows-1252; prøv UTF-8 først.
    let text = new TextDecoder('utf-8').decode(buf)
    if (text.includes('�')) text = new TextDecoder('windows-1252').decode(buf)
    setResult(importRows(parseCsv(text)))
  }

  async function run() {
    setBusy(true)
    for (const t of fresh) {
      const now = new Date().toISOString()
      await saveDamageText({
        ...t,
        id: newId(),
        company_id: companyId,
        user_id: target === 'mine' ? userId : null,
        brugt: 0,
        standard_id: null,
        created_by: userId,
        created_at: now,
        updated_at: now,
      })
    }
    onDone(`${fresh.length} ${fresh.length === 1 ? 'tekst er importeret' : 'tekster er importeret'}.`)
  }

  function template() {
    const blob = new Blob(
      [
        toCsv([
          { placering: 'udvendig', kategori: 'Tag', vurdering: 'alvorlig', skade: 'Eksempel: Der er revner i flere tagsten.', risiko: 'Der er risiko for vandindtrængning.', bemaerkning: null },
          { placering: 'indvendig', kategori: 'Badeværelse og toilet', vurdering: 'mindre_alvorlig', skade: 'Eksempel: Fugerne i bruseniche er utætte.', risiko: null, bemaerkning: null },
        ]),
      ],
      { type: 'text/csv;charset=utf-8' },
    )
    const a = document.createElement('a')
    a.href = URL.createObjectURL(blob)
    a.download = 'skadestekster-skabelon.csv'
    a.click()
  }

  return (
    <div className="modal-back" role="presentation" onClick={(e) => e.target === e.currentTarget && onClose()}>
      <div className="modal card case-form" role="dialog" aria-modal="true" aria-label="Importér skadestekster">
        <div className="card-head">
          <h2 style={{ margin: 0 }}>Importér skadestekster</h2>
          <button type="button" className="btn small" onClick={onClose}>
            Luk
          </button>
        </div>
        <p className="small" style={{ margin: 0 }}>
          Brug en CSV-fil fra Excel med kolonnerne <code>placering</code>, <code>kategori</code>, <code>vurdering</code>, <code>skade</code>,{' '}
          <code>risiko</code> og <code>bemaerkning</code>. Kun <code>skade</code> er påkrævet.{' '}
          <button type="button" className="link" onClick={template}>
            Hent en skabelon
          </button>
        </p>
        <label className="btn file-btn">
          Vælg fil
          <input ref={file} type="file" accept=".csv,.txt,text/csv" onChange={(e) => void read(e.target.files?.[0])} />
        </label>
        {result && (
          <>
            {result.errors.length > 0 && (
              <div className="notice warn small">
                {result.errors.slice(0, 8).map((e) => (
                  <div key={e}>{e}</div>
                ))}
                {result.errors.length > 8 && <div>… og {result.errors.length - 8} mere.</div>}
              </div>
            )}
            <p style={{ margin: 0 }}>
              <strong>{fresh.length}</strong> nye tekster{dupes > 0 ? `, ${dupes} findes allerede og springes over` : ''}.
            </p>
            {fresh.length > 0 && (
              <ul className="import-preview">
                {fresh.slice(0, 5).map((t, i) => (
                  <li key={i}>
                    <span className={`v-badge v-${t.vurdering}`}>
          <VurderingIkon v={t.vurdering} title={false} />
          {VURDERING_LABEL[t.vurdering]}
        </span> <span className="muted small">{t.kategori}</span>
                    <div>{t.skade}</div>
                  </li>
                ))}
                {fresh.length > 5 && <li className="muted small">… og {fresh.length - 5} mere</li>}
              </ul>
            )}
            <label>
              Gem i
              <select value={target} onChange={(e) => setTarget(e.target.value as 'firma' | 'mine')}>
                <option value="firma">Firmaets bibliotek</option>
                <option value="mine">Mit bibliotek</option>
              </select>
            </label>
            <div className="row-gap">
              <button type="button" className="btn primary big" disabled={busy || fresh.length === 0} onClick={() => void run()}>
                Importér {fresh.length} tekster
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  )
}

function PhraseSection({
  phrases,
  seed,
  userId,
  companyId,
  isAdmin,
}: {
  phrases: PhraseText[]
  seed: Seed
  userId: string
  companyId: string
  isAdmin: boolean
}) {
  const { role } = useAuth()
  const [kilde, setKilde] = useTekstKilde()
  const egne = phrases.length
  const bibliotek = seed.risikotekster.length + seed.bemaerkningstekster.length
  return (
    <>
    <div className="phrase-filter">
      <KildeFilter value={kilde} onChange={setKilde} counts={{ egne, bibliotek }} />
    </div>
    <div className="phrase-cols">
      {(['risiko', 'bemaerkning'] as PhraseKind[]).map((kind) => (
        <PhraseColumn
          key={kind}
          kind={kind}
          own={phrases.filter((p) => p.slags === kind).sort((a, b) => a.tekst.localeCompare(b.tekst, 'da'))}
          standard={seed[kind === 'risiko' ? 'risikotekster' : 'bemaerkningstekster']}
          userId={userId}
          companyId={companyId}
          isAdmin={isAdmin}
          canEdit={(p) => canEditOwn(p, userId, role)}
          kilde={kilde}
        />
      ))}
    </div>
    </>
  )
}

function PhraseColumn({
  kind,
  own,
  standard,
  userId,
  companyId,
  isAdmin,
  canEdit,
  kilde,
}: {
  kilde: TekstKilde
  kind: PhraseKind
  own: PhraseText[]
  standard: { tekst: string; brugt: number }[]
  userId: string
  companyId: string
  isAdmin: boolean
  canEdit: (p: PhraseText) => boolean
}) {
  const [text, setText] = useState('')
  const [mine, setMine] = useState(!isAdmin)
  const [editing, setEditing] = useState<{ id: string; tekst: string } | null>(null)
  const [showStd, setShowStd] = useState(false)
  const title = kind === 'risiko' ? 'Risikotekster' : 'Bemærkningstekster'

  async function add(e: FormEvent) {
    e.preventDefault()
    if (!text.trim()) return
    const now = new Date().toISOString()
    await savePhrase({
      id: newId(),
      company_id: companyId,
      user_id: mine ? userId : null,
      slags: kind,
      tekst: text.trim(),
      created_by: userId,
      created_at: now,
      updated_at: now,
    })
    setText('')
  }

  return (
    <section className="card">
      <h2>{title}</h2>
      {kilde !== 'bibliotek' && (
      <>
      <form onSubmit={(e) => void add(e)} className="phrase-add">
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Skriv en ny tekst" aria-label={`Ny ${title.toLowerCase()}`} />
        <div className="row-gap">
          <select value={mine ? 'mine' : 'firma'} onChange={(e) => setMine(e.target.value === 'mine')} aria-label="Gem i">
            <option value="firma">Firmaets</option>
            <option value="mine">Kun mig</option>
          </select>
          <button className="btn primary small" disabled={!text.trim()}>
            Tilføj
          </button>
        </div>
      </form>
      {own.length === 0 && <p className="muted small">Ingen egne tekster endnu.</p>}
      <ul className="phrase-list">
        {own.map((p) =>
          editing?.id === p.id ? (
            <li key={p.id} className="phrase-edit">
              <textarea rows={2} value={editing.tekst} onChange={(e) => setEditing({ ...editing, tekst: e.target.value })} autoFocus aria-label="Ret tekst" />
              <div className="row-gap">
                <button
                  type="button"
                  className="btn small primary"
                  disabled={!editing.tekst.trim()}
                  onClick={() => void savePhrase({ ...p, tekst: editing.tekst.trim() }).then(() => setEditing(null))}
                >
                  Gem
                </button>
                <button type="button" className="btn small" onClick={() => setEditing(null)}>
                  Annuller
                </button>
              </div>
            </li>
          ) : (
            <li key={p.id}>
              <span className="phrase-text">{p.tekst}</span>
              <span className={`src-badge src-${p.user_id ? 'mine' : 'firma'}`}>{p.user_id ? 'Min' : 'Firmaets'}</span>
              {canEdit(p) && (
                <span className="row-gap">
                  <button type="button" className="btn small" onClick={() => setEditing({ id: p.id, tekst: p.tekst })}>
                    Ret
                  </button>
                  <button type="button" className="btn small danger" onClick={() => window.confirm('Slet teksten?') && void deletePhrase(p)}>
                    Slet
                  </button>
                </span>
              )}
            </li>
          ),
        )}
      </ul>
      </>
      )}
      {kilde === 'alle' && (
        <button type="button" className="link" onClick={() => setShowStd(!showStd)}>
          {showStd ? 'Skjul bibliotekets tekster' : `Vis bibliotekets ${standard.length} tekster`}
        </button>
      )}
      {((kilde === 'alle' && showStd) || kilde === 'bibliotek') && (
        <ul className="phrase-list std">
          {standard.map((s) => (
            <li key={s.tekst}>
              <span className="phrase-text">{s.tekst}</span>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
