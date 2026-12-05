import { useCallback, useEffect, useRef, useState } from 'react'

export type SaveState = 'saved' | 'pending' | 'saving' | 'error'

/**
 * Gemmer automatisk kort efter hver ændring. Den første værdi (som den blev indlæst) gemmes ikke.
 * Går brugeren væk fra siden, gemmes det sidste med det samme.
 */
export function useAutosave<T>(value: T | null, save: (v: T) => Promise<unknown>, enabled: boolean, delay = 700) {
  const [state, setState] = useState<SaveState>('saved')
  const baseline = useRef<string | null>(null)
  const latest = useRef<{ value: T; json: string } | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveRef = useRef(save)
  saveRef.current = save

  const flush = useCallback(async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const next = latest.current
    if (!next || next.json === baseline.current) return
    setState('saving')
    try {
      await saveRef.current(next.value)
      baseline.current = next.json
      setState(latest.current?.json === next.json ? 'saved' : 'pending')
    } catch (e) {
      console.error('Autogem fejlede', e)
      setState('error')
    }
  }, [])

  useEffect(() => {
    if (value == null || !enabled) return
    const json = JSON.stringify(value)
    if (baseline.current === null) {
      baseline.current = json
      return
    }
    latest.current = { value, json }
    if (json === baseline.current) return
    setState('pending')
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(() => void flush(), delay)
  }, [value, enabled, delay, flush])

  // Gem straks, når siden forlades, og advar hvis fanen lukkes midt i en gemning.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (timer.current) {
        void flush()
        e.preventDefault()
      }
    }
    window.addEventListener('beforeunload', warn)
    return () => {
      window.removeEventListener('beforeunload', warn)
      if (timer.current) void flush()
    }
  }, [flush])

  return { state, flush }
}

