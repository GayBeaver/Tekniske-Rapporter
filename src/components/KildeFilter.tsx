import { useEffect, useState } from 'react'

/** Hvilke tekster der vises: alle, kun egne (mine og firmaets) eller kun bibliotekets (standardteksterne). */
export type TekstKilde = 'alle' | 'egne' | 'bibliotek'

const KEY = 'tekst-kilde'
const EVENT = 'tekst-kilde-skiftet'

function read(): TekstKilde {
  const v = localStorage.getItem(KEY)
  return v === 'egne' || v === 'bibliotek' ? v : 'alle'
}

/**
 * Valget huskes på enheden og deles mellem skadestekster, risiko og bemærkning,
 * så man ikke skal vælge igen på hver skade.
 */
export function useTekstKilde(): [TekstKilde, (k: TekstKilde) => void] {
  const [kilde, setKilde] = useState<TekstKilde>(read)
  useEffect(() => {
    const sync = () => setKilde(read())
    window.addEventListener(EVENT, sync)
    window.addEventListener('storage', sync)
    return () => {
      window.removeEventListener(EVENT, sync)
      window.removeEventListener('storage', sync)
    }
  }, [])
  const set = (k: TekstKilde) => {
    localStorage.setItem(KEY, k)
    setKilde(k)
    window.dispatchEvent(new Event(EVENT))
  }
  return [kilde, set]
}

export function matchKilde(kilde: TekstKilde, egen: boolean) {
  return kilde === 'alle' || (kilde === 'egne') === egen
}

const LABEL: [TekstKilde, string][] = [
  ['alle', 'Alle'],
  ['egne', 'Egne'],
  ['bibliotek', 'Biblioteket'],
]

/** Tre små knapper: Alle · Egne · Biblioteket. */
export function KildeFilter({
  value,
  onChange,
  counts,
  keepFocus = false,
}: {
  value: TekstKilde
  onChange: (k: TekstKilde) => void
  counts?: Partial<Record<TekstKilde, number>>
  /** Undgå at et søgefelt mister fokus (og lukker listen), når man trykker. */
  keepFocus?: boolean
}) {
  return (
    <div className="kilde-filter" role="group" aria-label="Vis tekster fra">
      {LABEL.map(([k, label]) => (
        <button
          key={k}
          type="button"
          className={value === k ? 'on' : ''}
          aria-pressed={value === k}
          onMouseDown={keepFocus ? (e) => e.preventDefault() : undefined}
          onClick={() => onChange(k)}
        >
          {label}
          {counts?.[k] !== undefined && <span className="kilde-count">{counts[k]}</span>}
        </button>
      ))}
    </div>
  )
}
