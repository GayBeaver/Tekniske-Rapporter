import type { Vurdering } from '../lib/types'
import { VURDERING_IKON, VURDERING_TITEL } from '../lib/reportTexts'
import './vurderingIkon.css'

/**
 * Huset fra styrelsens vurderingssystem (rød, gul, grå og sort med "?"), tegnet som SVG,
 * så det er skarpt i appen, på telefonen og i PDF'en. Farverne står i vurderingIkon.css.
 */
export function VurderingIkon({ v, className = '', title = true }: { v: Vurdering; className?: string; title?: boolean }) {
  const tekst = VURDERING_IKON[v]
  const spoergsmaal = v === 'mulig'
  return (
    <span className={`vi vi-${v} ${className}`} title={title ? VURDERING_TITEL[v] : undefined} role="img" aria-label={VURDERING_TITEL[v]}>
      <svg viewBox="0 0 40 34" aria-hidden="true">
        <path d="M2 16 9 10.5V5h4v2.4L20 2l18 14h-5v16H7V16z" />
        <text x="20" y={spoergsmaal ? 29.5 : 28} textAnchor="middle" fontSize={spoergsmaal ? 14 : 9.5}>
          {tekst}
        </text>
      </svg>
    </span>
  )
}
