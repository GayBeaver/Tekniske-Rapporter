import { useEffect, useMemo, useState } from 'react'
import { KildeFilter, matchKilde, useTekstKilde } from './KildeFilter'
import { loadSeed, phraseOptions, type Seed } from '../lib/skadestekster'
import type { PhraseKind, PhraseText } from '../lib/types'

const norm = (s: string) => s.toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

/**
 * Tekstfelt til risiko eller bemærkning. Under feltet kan man søge i firmaets egne tekster og
 * standardteksterne, ligesom i skadeteksterne. Tekster, der før er brugt på samme bygningsdel, står først.
 */
export function PhraseField({
  label,
  value,
  onChange,
  kind,
  own,
  kategori,
  disabled = false,
}: {
  label: string
  value: string | null
  onChange: (v: string | null) => void
  kind: PhraseKind
  own: PhraseText[]
  /** Bygningsdel/rum-kategori: dens tekster vises først. */
  kategori?: string
  disabled?: boolean
}) {
  const [seed, setSeed] = useState<Seed | null>(null)
  const [q, setQ] = useState('')
  const [open, setOpen] = useState(false)
  const [kilde, setKilde] = useTekstKilde()
  useEffect(() => {
    void loadSeed().then(setSeed)
  }, [])

  const hits = useMemo(() => {
    const opts = phraseOptions(seed, own, kind)
    // Tekster brugt sammen med skader i samme kategori i de gamle rapporter
    const field = kind === 'risiko' ? 'risiko' : 'bemaerkning'
    const here = new Set(kategori && seed ? seed.skadestekster.filter((t) => t.kategori === kategori).map((t) => t[field]) : [])
    const words = norm(q).split(' ').filter(Boolean)
    const all = [...opts.own.map((t) => ({ t, own: true })), ...opts.standard.map((t) => ({ t, own: false }))]
    return all
      .map((x, i) => ({ ...x, here: here.has(x.t), i }))
      .filter((x) => matchKilde(kilde, x.own) && words.every((w) => norm(x.t).includes(w)))
      .sort((a, b) => Number(b.own) - Number(a.own) || Number(b.here) - Number(a.here) || a.i - b.i)
      .slice(0, 30)
  }, [seed, own, kind, kategori, q, kilde])

  return (
    <div className="phrase-field">
      <label>
        {label}
        <textarea rows={2} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)} disabled={disabled} />
      </label>
      {!disabled && (
        <div className="phrase-search">
          <input
            type="search"
            value={q}
            onChange={(e) => {
              setQ(e.target.value)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            // Lidt forsinket, så et tryk i listen når at blive registreret
            onBlur={() => setTimeout(() => setOpen(false), 200)}
            placeholder={`Søg i ${label.toLowerCase().replace(/ \(.*\)/, '')}stekster …`}
            aria-label={`Søg i tekster til ${label.toLowerCase()}`}
          />
          {open && (
            <div className="phrase-hits">
            <KildeFilter value={kilde} onChange={setKilde} keepFocus />
            <ul className="library-list">
              {hits.length === 0 && (
                <li className="muted small">Ingen tekster fundet{kilde === 'egne' ? ' blandt egne tekster' : kilde === 'bibliotek' ? ' i biblioteket' : ''}.</li>
              )}
              {hits.map((h) => (
                <li key={h.t}>
                  <button
                    type="button"
                    onClick={() => {
                      onChange(h.t)
                      setQ('')
                      setOpen(false)
                    }}
                  >
                    <span className="library-text">{h.t}</span>
                    {h.own && <span className="library-src">Egen</span>}
                  </button>
                </li>
              ))}
            </ul>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
