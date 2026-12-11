import type { CSSProperties } from 'react'
import { useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from '../lib/db'
import { status as saelgerStatus } from '../lib/saelger'
import { manglerIndhold } from '../lib/rapport'
import { REPORT_LABEL } from '../lib/types'
import { erImporteret } from '../lib/pdfImport'

export type Step = 'sag' | 'saelger' | 'skader' | 'indhold' | 'rapport' | 'visuel'

/**
 * Trinlinje øverst på alle sagens sider: ét tryk til hvert trin, og et flueben når trinnet er udfyldt.
 * beforeNavigate bruges af sider, der skal nå at gemme, før der skiftes side.
 */
export function CaseSteps({ caseId, current, beforeNavigate }: { caseId: string; current: Step; beforeNavigate?: () => Promise<unknown> }) {
  const navigate = useNavigate()
  const data = useLiveQuery(async () => {
    const [c, damages, buildings, photos] = await Promise.all([
      db.cases.get(caseId),
      db.damages.where('case_id').equals(caseId).count(),
      db.case_buildings.where('case_id').equals(caseId).toArray(),
      db.damage_photos.where('case_id').equals(caseId).toArray(),
    ])
    return { c, damages, buildings, medFoto: new Set(photos.map((p) => p.damage_id)).size }
  }, [caseId])
  if (!data?.c) return null
  const { c, damages, buildings, medFoto } = data
  const imp = erImporteret(c)

  const st = saelgerStatus(c.saelger)
  const mangler = manglerIndhold(c.rapport, buildings, c.house_type)
  const sagMangler = [!c.address_text && 'adresse', !c.inspection_date && 'dato', !c.house_type && 'hustype'].filter(Boolean)

  type StepRow = { key: Step; label: string; path: string; done: boolean; info: string }
  // En sag lavet ud fra en færdig rapport (PDF) har kun to trin: fotos og den visuelle rapport.
  const steps = ((imp ? [
    { key: 'skader', label: 'Fotos', path: '/skader', done: damages > 0 && medFoto >= damages, info: `${medFoto}/${damages} med fotos` },
    { key: 'visuel', label: 'Visuel rapport', path: '/visuel', done: false, info: 'Link til køber' },
  ] : [
    { key: 'sag', label: 'Sag', path: '', done: sagMangler.length === 0, info: sagMangler.length ? `Mangler ${sagMangler.join(', ')}` : 'Udfyldt' },
    c.report_type === 'tilstandsrapport' && {
      key: 'saelger' as const,
      label: 'Sælger',
      path: '/saelger',
      done: st.besvaret === st.ialt && st.underskrevet,
      info: st.besvaret === 0 ? 'Ikke startet' : `${st.besvaret}/${st.ialt}${st.underskrevet ? ' · underskrevet' : ''}`,
    },
    { key: 'skader', label: 'Skader', path: '/skader', done: damages > 0, info: damages ? `${damages} registreret` : 'Ingen endnu' },
    { key: 'indhold', label: 'Bemærkninger', path: '/indhold', done: mangler.length === 0, info: mangler.length ? `${mangler.length} mangler` : 'Udfyldt' },
    { key: 'rapport', label: 'Rapport', path: '/rapport', done: false, info: c.status === 'indberettet' ? 'Indberettet' : 'Se og gem PDF' },
    { key: 'visuel', label: 'Visuel', path: '/visuel', done: false, info: 'Link til køber' },
  ]) as (StepRow | false)[]).filter((s): s is StepRow => Boolean(s))

  async function go(path: string) {
    if (beforeNavigate) await beforeNavigate()
    navigate(`/sager/${caseId}${path}`)
  }

  return (
    <nav className={`case-steps type-${c.report_type}`} aria-label="Sagens trin">
      <div className="case-steps-type">
        <span className={`type-tag type-${c.report_type}`}>{REPORT_LABEL[c.report_type]}</span>
        {imp && <span className="type-tag pdf-tag">Fra PDF</span>}
      </div>
      <ol style={{ '--steps': steps.length } as CSSProperties}>
        {steps.map((s, i) => (
          <li key={s.key}>
            <button
              type="button"
              className={`step ${s.key === current ? 'current' : ''} ${s.done ? 'done' : ''}`}
              aria-current={s.key === current ? 'step' : undefined}
              title={`${s.label} · ${s.info}`}
              onClick={() => s.key !== current && void go(s.path)}
            >
              <span className="step-mark" aria-hidden="true">
                {s.done ? '✓' : i + 1}
              </span>
              <span className="step-text">
                <span className="step-label">{s.label}</span>
                <span className="step-info">{s.info}</span>
              </span>
            </button>
          </li>
        ))}
      </ol>
    </nav>
  )
}
