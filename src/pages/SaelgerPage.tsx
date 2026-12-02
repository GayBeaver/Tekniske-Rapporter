import { useEffect, useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../lib/db'
import { saveCase } from '../lib/cases'
import { nummereret, SAELGER_INTRO, status, tomSaelger, visUddyb, type Spoergsmaal } from '../lib/saelger'
import type { Case, SaelgerData } from '../lib/types'

/** Sælgeroplysninger: spørgeskemaet, som sælger (eller fagpersonen sammen med sælger) udfylder på tabletten. */
export function SaelgerPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [c, setC] = useState<Case | null>(null)
  const [s, setS] = useState<SaelgerData>(tomSaelger())
  const [missing, setMissing] = useState(false)
  const [busy, setBusy] = useState(false)
  const [dirty, setDirty] = useState(false)

  useEffect(() => {
    if (!id) return
    void db.cases.get(id).then((row) => {
      if (!row) return setMissing(true)
      setC(row)
      setS({ ...tomSaelger(), navn: row.owner_name, ...(row.saelger ?? {}) })
    })
  }, [id])

  if (missing) return <p>Sagen findes ikke.</p>
  if (!c) return <p className="muted">Indlæser…</p>
  const locked = c.status === 'indberettet'
  const st = status(s)
  const update = (patch: Partial<SaelgerData>) => {
    setS((prev) => ({ ...prev, ...patch }))
    setDirty(true)
  }
  const answer = (qid: string, v: string) => update({ svar: { ...s.svar, [qid]: v } })
  const elaborate = (qid: string, v: string) => update({ uddyb: { ...s.uddyb, [qid]: v } })

  async function save(andBack: boolean) {
    setBusy(true)
    const saved = await saveCase({ ...c!, saelger: s })
    setC(saved)
    setDirty(false)
    setBusy(false)
    if (andBack) navigate(`/sager/${c!.id}`)
  }

  return (
    <div className="case-form saelger">
      <div className="page-head">
        <div>
          <h1>Sælgeroplysninger</h1>
          <p className="muted small" style={{ margin: 0 }}>
            {c.address_text} · {st.besvaret} af {st.ialt} besvaret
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
      <p className="notice">{SAELGER_INTRO}</p>

      <fieldset disabled={locked} className="saelger-fields">
        {nummereret(s).map((a) => (
          <section key={a.titel} className="card">
            <h2>
              {a.nr}. {a.titel}
            </h2>
            {a.spoergsmaal.map((q) => (
              <Question key={q.id} q={q} s={s} onAnswer={answer} onElaborate={elaborate} />
            ))}
          </section>
        ))}

        <section className="card">
          <h2>Yderligere bemærkninger</h2>
          <textarea
            rows={4}
            value={s.yderligere ?? ''}
            onChange={(e) => update({ yderligere: e.target.value || null })}
            placeholder="Andet sælger vil oplyse om ejendommen"
            aria-label="Yderligere bemærkninger"
          />
        </section>

        <section className="card grid2">
          <h2 className="span2">Underskrift</h2>
          <label className="toggle span2">
            <input type="checkbox" checked={Boolean(s.til_stede)} onChange={(e) => update({ til_stede: e.target.checked })} />
            Sælger var til stede ved besigtigelsen
          </label>
          <label>
            Sælgers navn
            <input value={s.navn ?? ''} onChange={(e) => update({ navn: e.target.value || null })} />
          </label>
          <label>
            Dato
            <input type="date" value={s.dato ?? ''} onChange={(e) => update({ dato: e.target.value || null })} />
          </label>
          <div className="span2">
            <SignaturePad
              value={s.underskrift ?? null}
              disabled={locked}
              onChange={(v) => update({ underskrift: v, dato: v && !s.dato ? new Date().toISOString().slice(0, 10) : s.dato })}
            />
          </div>
        </section>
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

function Question({
  q,
  s,
  onAnswer,
  onElaborate,
}: {
  q: Spoergsmaal & { nr: string }
  s: SaelgerData
  onAnswer: (id: string, v: string) => void
  onElaborate: (id: string, v: string) => void
}) {
  const v = s.svar[q.id] ?? ''
  return (
    <div className="sp">
      <div className="sp-q">
        <span className="sp-nr">{q.nr}</span>
        <span>{q.tekst}</span>
      </div>
      <div className="sp-a">
        {q.type === 'janej' && (
          <div className="segmented" role="radiogroup" aria-label={q.tekst}>
            {['Ja', 'Nej'].map((x) => (
              <button type="button" key={x} role="radio" aria-checked={v === x} className={v === x ? 'on' : ''} onClick={() => onAnswer(q.id, v === x ? '' : x)}>
                {x}
              </button>
            ))}
          </div>
        )}
        {q.type === 'valg' && (
          <select value={v} onChange={(e) => onAnswer(q.id, e.target.value)} aria-label={q.tekst}>
            <option value="">Vælg …</option>
            {[...new Set([...(q.valg ?? []), ...(v ? [v] : [])])].map((o) => (
              <option key={o}>{o}</option>
            ))}
          </select>
        )}
        {q.type === 'tal' && <input inputMode="numeric" value={v} onChange={(e) => onAnswer(q.id, e.target.value)} aria-label={q.tekst} style={{ maxWidth: 160 }} />}
        {q.type === 'tekst' && <input value={v} onChange={(e) => onAnswer(q.id, e.target.value)} aria-label={q.tekst} />}
      </div>
      {visUddyb(q, s) && (
        <label className="sp-uddyb">
          {q.uddyb!.tekst}
          {q.uddyb!.hint && (
            <ul className="sp-hint">
              {q.uddyb!.hint.map((h) => (
                <li key={h}>{h}</li>
              ))}
            </ul>
          )}
          <textarea rows={2} value={s.uddyb[q.id] ?? ''} onChange={(e) => onElaborate(q.id, e.target.value)} />
        </label>
      )}
    </div>
  )
}

/** Simpel underskrift med finger eller pen. Gemmes som PNG. */
function SignaturePad({ value, onChange, disabled }: { value: string | null; onChange: (v: string | null) => void; disabled: boolean }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const drawing = useRef(false)
  const [editing, setEditing] = useState(!value)

  useEffect(() => {
    const cv = ref.current
    if (!cv || !editing) return
    const ratio = window.devicePixelRatio || 1
    cv.width = cv.clientWidth * ratio
    cv.height = cv.clientHeight * ratio
    const ctx = cv.getContext('2d')!
    ctx.scale(ratio, ratio)
    ctx.lineWidth = 2.2
    ctx.lineCap = 'round'
    ctx.lineJoin = 'round'
    ctx.strokeStyle = '#1d1a17'
  }, [editing])

  const pos = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    return [e.clientX - r.left, e.clientY - r.top] as const
  }

  if (!editing && value)
    return (
      <div className="sig">
        <img src={value} alt="Sælgers underskrift" className="sig-img" />
        {!disabled && (
          <button
            type="button"
            className="link"
            onClick={() => {
              onChange(null)
              setEditing(true)
            }}
          >
            Slet og skriv igen
          </button>
        )}
      </div>
    )

  return (
    <div className="sig">
      <span className="small muted">Sælger skriver under med fingeren eller en pen i feltet:</span>
      <canvas
        ref={ref}
        className="sig-pad"
        onPointerDown={(e) => {
          if (disabled) return
          e.currentTarget.setPointerCapture(e.pointerId)
          drawing.current = true
          const ctx = e.currentTarget.getContext('2d')!
          const [x, y] = pos(e)
          ctx.beginPath()
          ctx.moveTo(x, y)
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return
          const ctx = e.currentTarget.getContext('2d')!
          const [x, y] = pos(e)
          ctx.lineTo(x, y)
          ctx.stroke()
        }}
        onPointerUp={() => {
          drawing.current = false
        }}
      />
      <div className="row-gap">
        <button
          type="button"
          className="btn small"
          disabled={disabled}
          onClick={() => {
            const cv = ref.current!
            cv.getContext('2d')!.clearRect(0, 0, cv.width, cv.height)
          }}
        >
          Ryd
        </button>
        <button
          type="button"
          className="btn small primary"
          disabled={disabled}
          onClick={() => {
            onChange(ref.current!.toDataURL('image/png'))
            setEditing(false)
          }}
        >
          Godkend underskrift
        </button>
      </div>
    </div>
  )
}
