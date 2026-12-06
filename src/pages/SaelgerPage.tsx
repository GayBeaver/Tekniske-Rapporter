import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { db } from '../lib/db'
import { patchCase } from '../lib/cases'
import { CaseSteps } from '../components/CaseSteps'
import { SaveStatus } from '../components/SaveStatus'
import { useAutosave } from '../hooks/useAutosave'
import { SAELGER_INTRO, status, tomSaelger } from '../lib/saelger'
import { SaelgerSkema } from '../components/SaelgerSkema'
import { SaelgerLinkCard } from '../components/SaelgerLinkCard'
import type { Case, SaelgerData } from '../lib/types'

/** Sælgeroplysninger: spørgeskemaet, som sælger (eller fagpersonen sammen med sælger) udfylder på tabletten. */
export function SaelgerPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const [c, setC] = useState<Case | null>(null)
  const [s, setS] = useState<SaelgerData>(tomSaelger())
  const [missing, setMissing] = useState(false)
  // Svarene gemmes af sig selv kort efter hver ændring.
  const auto = useAutosave(s, (v) => patchCase(id!, { saelger: v }), Boolean(c) && c?.status !== 'indberettet')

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
  }

  return (
    <>
      <CaseSteps caseId={c.id} current="saelger" beforeNavigate={auto.flush} />
    <div className="case-form saelger">
      <div className="page-head">
        <div>
          <h1>Sælgeroplysninger</h1>
          <p className="muted small" style={{ margin: 0 }}>
            {c.address_text} · {st.besvaret} af {st.ialt} besvaret
          </p>
        </div>
        {!locked && <SaveStatus state={auto.state} />}
      </div>
      {locked && <p className="notice">Sagen er indberettet og kan ikke længere rettes.</p>}
      <SaelgerLinkCard caseId={c.id} companyId={c.company_id} address={c.address_text} s={s} locked={locked} onHent={(merged) => setS(merged)} />
      <p className="notice">{SAELGER_INTRO}</p>

      <SaelgerSkema s={s} update={update} locked={locked} />

      {!locked && (
        <div className="row-gap saelger-save">
          <span className="spacer" />
          <button type="button" className="btn primary big" onClick={() => void auto.flush().then(() => navigate(`/sager/${c.id}`))}>
            Færdig
          </button>
        </div>
      )}
    </div>
    </>
  )
}
