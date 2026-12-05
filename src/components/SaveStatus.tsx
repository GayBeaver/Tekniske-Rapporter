import type { SaveState } from '../hooks/useAutosave'

/** Lille tekst i sidehovedet, der viser at ændringer gemmes af sig selv. */
export function SaveStatus({ state }: { state: SaveState }) {
  const text = { saved: 'Gemt', pending: 'Gemmer…', saving: 'Gemmer…', error: 'Kunne ikke gemme' }[state]
  return (
    <span className={`save-status ${state}`} role="status" aria-live="polite">
      {state === 'saved' && <span aria-hidden="true">✓ </span>}
      {text}
    </span>
  )
}
