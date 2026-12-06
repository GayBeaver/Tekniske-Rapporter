import { useState } from 'react'
import { findHustype, HUSTYPE_INTRO } from '../lib/hustyper'

/**
 * Hustypebeskrivelsen for den valgte hustype, som den kommer til at stå i rapporten.
 * Kort udgave (første afsnit) med "Vis hele", så den ikke fylder på tabletten.
 */
export function HustypeBeskrivelse({ houseType, open: startOpen = false }: { houseType: string | null; open?: boolean }) {
  const [open, setOpen] = useState(startOpen)
  const h = findHustype(houseType)
  if (!houseType) return <p className="muted small hustype-box">Vælg en hustype, så kommer hustypebeskrivelsen med i rapporten.</p>
  if (!h) return <p className="muted small hustype-box">Der er ingen standardbeskrivelse til hustypen "{houseType}".</p>
  const afsnit = open ? h.kendetegn : h.kendetegn.slice(0, 1)
  return (
    <div className="hustype-box">
      <div className="hustype-head">
        <strong>Hustypebeskrivelse</strong>
        <span className="small muted">kommer med i rapporten</span>
      </div>
      {afsnit.map((t, i) => (
        <p key={i}>{t}</p>
      ))}
      {open && <p className="small muted">{HUSTYPE_INTRO}</p>}
      {(h.kendetegn.length > 1 || !open) && (
        <button type="button" className="link" onClick={() => setOpen(!open)}>
          {open ? 'Vis kort' : 'Vis hele beskrivelsen'}
        </button>
      )}
    </div>
  )
}
