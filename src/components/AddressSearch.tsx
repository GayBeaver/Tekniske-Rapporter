import { useEffect, useId, useRef, useState } from 'react'
import { searchAddresses, type AddressHit } from '../lib/address'

interface Props {
  value: string
  onChange: (text: string) => void
  onSelect: (hit: AddressHit) => void
  disabled?: boolean
  autoFocus?: boolean
}

/** Adressefelt med forslag. Piletaster + Enter på tastatur, tryk på tablet. */
export function AddressSearch({ value, onChange, onSelect, disabled, autoFocus }: Props) {
  const [hits, setHits] = useState<AddressHit[]>([])
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const [error, setError] = useState<string | null>(null)
  const [typed, setTyped] = useState(false)
  const listId = useId()
  const abort = useRef<AbortController | null>(null)

  useEffect(() => {
    if (!typed) return
    const q = value.trim()
    if (q.length < 2) {
      setHits([])
      return
    }
    if (!navigator.onLine) {
      setError('Adressesøgning kræver net. Du kan skrive adressen selv.')
      return
    }
    const t = setTimeout(async () => {
      abort.current?.abort()
      const ctrl = new AbortController()
      abort.current = ctrl
      try {
        const res = await searchAddresses(q, ctrl.signal)
        setHits(res)
        setActive(res.length ? 0 : -1)
        setOpen(true)
        setError(null)
      } catch (e) {
        if ((e as Error).name !== 'AbortError') setError((e as Error).message)
      }
    }, 200)
    return () => clearTimeout(t)
  }, [value, typed])

  function pick(hit: AddressHit) {
    setOpen(false)
    setHits([])
    setTyped(false)
    onSelect(hit)
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (!open || hits.length === 0) return
    if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((a) => (a + 1) % hits.length)
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((a) => (a - 1 + hits.length) % hits.length)
    } else if (e.key === 'Enter' && active >= 0) {
      e.preventDefault()
      pick(hits[active])
    } else if (e.key === 'Escape') {
      setOpen(false)
    }
  }

  return (
    <div className="addr">
      <input
        value={value}
        onChange={(e) => {
          setTyped(true)
          onChange(e.target.value)
        }}
        onKeyDown={onKeyDown}
        onFocus={() => hits.length && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder="Søg adresse, fx Skovvej 12, 4000"
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        autoComplete="off"
        disabled={disabled}
        autoFocus={autoFocus}
        required
      />
      {open && hits.length > 0 && (
        <ul className="addr-list" id={listId} role="listbox">
          {hits.map((h, i) => (
            <li
              key={h.id}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'active' : ''}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(h)
              }}
              onMouseEnter={() => setActive(i)}
            >
              {h.titel}
            </li>
          ))}
        </ul>
      )}
      {open && typed && hits.length === 0 && value.trim().length >= 2 && !error && (
        <div className="addr-list empty-hit">Ingen adresser fundet. Tjek stavningen eller tilføj postnummer.</div>
      )}
      {error && <small className="err-text">{error}</small>}
    </div>
  )
}
