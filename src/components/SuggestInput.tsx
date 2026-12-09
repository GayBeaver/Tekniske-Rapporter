import { useId, useMemo, useRef, useState, type InputHTMLAttributes, type KeyboardEvent } from 'react'

const norm = (s: string) => s.toLocaleLowerCase('da').trim()

/**
 * Tekstfelt med forslag i en liste, der passer til appens design.
 * Erstatter <datalist>, som browseren tegner selv (sort på Windows i mørk tilstand) og ikke kan styles.
 * Man kan stadig skrive frit; forslagene filtreres, mens man skriver.
 */
export function SuggestInput({
  suggestions,
  className,
  ...input
}: Omit<InputHTMLAttributes<HTMLInputElement>, 'list'> & { suggestions: readonly string[] }) {
  const ref = useRef<HTMLInputElement>(null)
  const listId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(-1)
  const value = String(input.value ?? '')

  const hits = useMemo(() => {
    const q = norm(value)
    const unique = [...new Set(suggestions.filter(Boolean))]
    if (!q || unique.some((s) => norm(s) === q)) return unique
    const starts = unique.filter((s) => norm(s).startsWith(q))
    const contains = unique.filter((s) => !norm(s).startsWith(q) && norm(s).includes(q))
    return [...starts, ...contains]
  }, [suggestions, value])

  const show = open && hits.length > 0 && !input.disabled && !input.readOnly

  function choose(v: string) {
    const el = ref.current
    if (!el) return
    // Sæt værdien som om brugeren havde skrevet den, så feltets onChange kører som normalt.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(el, v)
    el.dispatchEvent(new Event('input', { bubbles: true }))
    setOpen(false)
    setActive(-1)
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    input.onKeyDown?.(e)
    if (e.defaultPrevented) return
    if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!show) return setOpen(true)
      const d = e.key === 'ArrowDown' ? 1 : -1
      setActive((a) => (a + d + hits.length) % hits.length)
    } else if (e.key === 'Enter' && show && active >= 0) {
      e.preventDefault()
      choose(hits[active])
    } else if (e.key === 'Escape' && show) {
      e.preventDefault()
      setOpen(false)
    }
  }

  const current = norm(value)
  return (
    <span className={`suggest ${className ?? ''}`}>
      <input
        {...input}
        ref={ref}
        autoComplete="off"
        role="combobox"
        aria-expanded={show}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={show && active >= 0 ? `${listId}-${active}` : undefined}
        onFocus={(e) => {
          setOpen(true)
          input.onFocus?.(e)
        }}
        onBlur={(e) => {
          setOpen(false)
          setActive(-1)
          input.onBlur?.(e)
        }}
        onClick={(e) => {
          setOpen(true)
          input.onClick?.(e)
        }}
        onChange={(e) => {
          setOpen(true)
          setActive(-1)
          input.onChange?.(e)
        }}
        onKeyDown={onKeyDown}
      />
      {show && (
        <ul className="suggest-list" role="listbox" id={listId}>
          {hits.map((h, i) => (
            <li
              key={h}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              className={`${i === active ? 'active' : ''} ${norm(h) === current ? 'chosen' : ''}`}
              // mousedown i stedet for click, så feltet ikke mister fokus og lukker listen først
              onMouseDown={(e) => {
                e.preventDefault()
                choose(h)
              }}
            >
              {h}
            </li>
          ))}
        </ul>
      )}
    </span>
  )
}
