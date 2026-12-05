import { useEffect, useState } from 'react'
import { loadSeed, phraseOptions, type Seed } from '../lib/skadestekster'
import type { PhraseKind, PhraseText } from '../lib/types'

/** Tekstfelt til risiko eller bemærkning, med firmaets egne tekster og standardteksterne at vælge imellem. */
export function PhraseField({
  label,
  value,
  onChange,
  kind,
  own,
  disabled = false,
}: {
  label: string
  value: string | null
  onChange: (v: string | null) => void
  kind: PhraseKind
  own: PhraseText[]
  disabled?: boolean
}) {
  const [seed, setSeed] = useState<Seed | null>(null)
  useEffect(() => {
    void loadSeed().then(setSeed)
  }, [])
  const opts = phraseOptions(seed, own, kind)
  return (
    <label>
      {label}
      <textarea rows={2} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} disabled={disabled} />
      {!disabled && opts.own.length + opts.standard.length > 0 && (
        <select
          value=""
          onChange={(e) => e.target.value && onChange(e.target.value)}
          aria-label={`Vælg tekst til ${label.toLowerCase()}`}
          className="phrase-select"
        >
          <option value="">Vælg tekst …</option>
          {opts.own.length > 0 && (
            <optgroup label="Egne tekster">
              {opts.own.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </optgroup>
          )}
          <optgroup label="Standardtekster">
            {opts.standard.map((p) => (
              <option key={p} value={p}>
                {p}
              </option>
            ))}
          </optgroup>
        </select>
      )}
    </label>
  )
}
