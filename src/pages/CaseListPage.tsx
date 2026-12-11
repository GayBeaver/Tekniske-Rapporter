import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useLiveQuery } from 'dexie-react-hooks'
import { useAuth } from '../auth/AuthProvider'
import { db } from '../lib/db'
import { deleteDraft } from '../lib/cases'
import { formatDate } from '../lib/format'
import { memberName, useCompanyMembers } from '../lib/members'
import { REPORT_LABEL, STATUS_LABEL, type Case, type CaseStatus } from '../lib/types'
import { erImporteret } from '../lib/pdfImport'

/** En sag lavet ud fra en færdig rapport (PDF) åbnes på fotosiden. */
const sagUrl = (c: Case) => (erImporteret(c) ? `/sager/${c.id}/skader` : `/sager/${c.id}`)

type SortKey = 'inspection_date' | 'lobenummer' | 'owner_name' | 'address_text' | 'postnr' | 'status' | 'updated_at'

export function CaseListPage() {
  const { activeCompany, session } = useAuth()
  const navigate = useNavigate()
  const members = useCompanyMembers(activeCompany?.id)
  const searchRef = useRef<HTMLInputElement>(null)

  const [q, setQ] = useState('')
  const [status, setStatus] = useState<CaseStatus | 'aktive' | 'alle'>('aktive')
  const [mine, setMine] = useState(false)
  const [sort, setSort] = useState<{ key: SortKey; dir: 1 | -1 }>({ key: 'updated_at', dir: -1 })

  const cases = useLiveQuery(
    () => (activeCompany ? db.cases.where('company_id').equals(activeCompany.id).toArray() : []),
    [activeCompany?.id],
  )

  // Tastaturgenveje når tablet-PC'en sidder i dock: "/" søger, "n" opretter ny sag.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement
      if (t.tagName === 'INPUT' || t.tagName === 'SELECT' || t.tagName === 'TEXTAREA') return
      if (e.key === '/') {
        e.preventDefault()
        searchRef.current?.focus()
      } else if (e.key === 'n' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault()
        navigate('/sager/ny')
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [navigate])

  const rows = useMemo(() => {
    if (!cases) return []
    const needle = q.trim().toLowerCase()
    return cases
      .filter((c) => {
        if (status === 'aktive' && (c.status === 'indberettet' || c.status === 'arkiveret')) return false
        if (status !== 'aktive' && status !== 'alle' && c.status !== status) return false
        if (mine && c.assigned_to !== session?.user.id) return false
        if (!needle) return true
        return [c.lobenummer, c.owner_name, c.address_text, c.postnr, c.city, memberName(members, c.assigned_to)]
          .filter(Boolean)
          .some((v) => v!.toLowerCase().includes(needle))
      })
      .sort((a, b) => {
        const av = (a[sort.key] ?? '') as string
        const bv = (b[sort.key] ?? '') as string
        return av.localeCompare(bv, 'da', { numeric: true }) * sort.dir
      })
  }, [cases, q, status, mine, sort, members, session?.user.id])

  function sortBy(key: SortKey) {
    setSort((s) => (s.key === key ? { key, dir: (s.dir * -1) as 1 | -1 } : { key, dir: key === 'updated_at' || key === 'inspection_date' ? -1 : 1 }))
  }

  async function onDelete(c: Case) {
    if (!window.confirm(`Slet kladden for ${c.address_text || 'sagen uden adresse'}? Det kan ikke fortrydes.`)) return
    await deleteDraft(c)
  }

  const th = (key: SortKey, label: string) => (
    <th>
      <button className="th-btn" onClick={() => sortBy(key)}>
        {label}
        {sort.key === key ? (sort.dir === 1 ? ' ▲' : ' ▼') : ''}
      </button>
    </th>
  )

  return (
    <div>
      <div className="page-head">
        <h1>Sager</h1>
        <div className="row-gap">
          <Link to="/sager/fra-pdf" className="btn big" title="Lav en visuel rapport ud fra en færdig rapport (PDF), fx fra Husweb">
            📄 Visuel rapport fra PDF
          </Link>
          <Link to="/sager/ny" className="btn primary big" title="Genvej: N">
            + Ny sag
          </Link>
        </div>
      </div>

      <div className="filters">
        <input
          ref={searchRef}
          type="search"
          placeholder="Søg adresse, ejer, løbenummer, postnr …  ( / )"
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label="Søg"
        />
        <select value={status} onChange={(e) => setStatus(e.target.value as typeof status)} aria-label="Status">
          <option value="aktive">Aktive sager</option>
          <option value="alle">Alle sager</option>
          {Object.entries(STATUS_LABEL).map(([k, v]) => (
            <option key={k} value={k}>
              {v}
            </option>
          ))}
        </select>
        <label className="toggle">
          <input type="checkbox" checked={mine} onChange={(e) => setMine(e.target.checked)} />
          Kun mine
        </label>
      </div>

      {cases === undefined ? (
        <p className="muted">Indlæser…</p>
      ) : rows.length === 0 ? (
        <div className="empty card">
          {cases.length === 0 ? (
            <>
              <p>Der er ingen sager endnu.</p>
              <Link to="/sager/ny" className="btn primary">
                Opret den første sag
              </Link>
            </>
          ) : (
            <p>Ingen sager passer til søgningen.</p>
          )}
        </div>
      ) : (
        <>
          {/* Tabel på bred skærm (dock), kort på smal skærm (tablet i hånden) */}
          <table className="case-table">
            <thead>
              <tr>
                {th('inspection_date', 'Tilsynsdato')}
                {th('lobenummer', 'Løbenr.')}
                {th('owner_name', 'Ejer')}
                {th('address_text', 'Adresse')}
                {th('postnr', 'Postnr.')}
                <th>Fagperson</th>
                {th('status', 'Status')}
                <th aria-label="Handlinger" />
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} onClick={() => navigate(sagUrl(c))} className="clickable">
                  <td>{formatDate(c.inspection_date)}</td>
                  <td>{c.lobenummer ?? <span className="muted">–</span>}</td>
                  <td>{c.owner_name}</td>
                  <td>
                    {c.address_text}
                    <div>
                      <span className={`type-tag type-${c.report_type}`}>{REPORT_LABEL[c.report_type]}</span>
                      {erImporteret(c) && <span className="type-tag pdf-tag">Fra PDF</span>}
                    </div>
                  </td>
                  <td>
                    {c.postnr} {c.city}
                  </td>
                  <td>{memberName(members, c.assigned_to)}</td>
                  <td>
                    <span className={`status s-${c.status}`}>{erImporteret(c) && c.status === 'i_gang' ? 'Visuel rapport' : STATUS_LABEL[c.status]}</span>
                  </td>
                  <td onClick={(e) => e.stopPropagation()}>
                    {c.status === 'kladde' && (
                      <button className="btn small danger" onClick={() => void onDelete(c)}>
                        Slet
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>

          <ul className="case-cards">
            {rows.map((c) => (
              <li key={c.id} className="card">
                <Link to={sagUrl(c)} className="case-card-link">
                  <div className="case-card-top">
                    <strong>{c.address_text || 'Uden adresse'}</strong>
                    <span className={`status s-${c.status}`}>{erImporteret(c) && c.status === 'i_gang' ? 'Visuel rapport' : STATUS_LABEL[c.status]}</span>
                  </div>
                  <div className="muted">
                    {c.postnr} {c.city} · {formatDate(c.inspection_date) || 'Ingen tilsynsdato'}
                  </div>
                  <div className="muted small">
                    {c.owner_name} {c.lobenummer ? `· Løbenr. ${c.lobenummer}` : ''} ·{' '}
                    {memberName(members, c.assigned_to)}
                  </div>
                </Link>
                {c.status === 'kladde' && (
                  <button className="btn small danger" onClick={() => void onDelete(c)}>
                    Slet kladde
                  </button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
