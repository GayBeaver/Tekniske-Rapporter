import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

export function OnboardingPage() {
  const { reload, signOut, session, loadError, isPlatformAdmin } = useAuth()
  const [name, setName] = useState('')
  const [cvr, setCvr] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [created, setCreated] = useState(false)
  const [info, setInfo] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    // Firmaet er oprettet, men kunne ikke læses bagefter. Opret ikke et til.
    if (created) return void retry()
    setBusy(true)
    setError(null)
    try {
      const { error } = await supabase.rpc('create_company', { p_name: name.trim(), p_cvr: cvr.trim() || null })
      if (error) throw new Error(explain(error.message))
      setCreated(true)
      await reload()
      // Lykkes det, skifter appen automatisk til sagslisten. Ellers vises fejlen fra reload nedenfor.
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  async function retry() {
    setBusy(true)
    setInfo(null)
    await reload()
    setBusy(false)
    setInfo('Ingen firmaer fundet til din e-mail endnu.')
  }

  const shownError = error ?? (loadError ? explain(loadError) : null)

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <div className="auth-logo">
          <img src="/logo.png" alt="" />
          Tekniske Rapporter
        </div>
        <h1>Velkommen</h1>
        <p>
          Du er logget ind som <strong>{session?.user.email}</strong>, men er ikke tilknyttet et firma endnu.
        </p>

        {shownError && (
          <div className="notice err" role="alert">
            <strong>Der gik noget galt.</strong>
            <div>{shownError}</div>
            {created && (
              <div className="small">
                Firmaet er oprettet i databasen. Ret fejlen og tryk "Prøv igen" i stedet for at oprette det igen.
              </div>
            )}
          </div>
        )}

        <p className="muted">
          Bed firmaets administrator invitere din e-mail, og tryk derefter "Tjek invitationer".
        </p>
        <button type="button" className="btn" disabled={busy} onClick={() => void retry()}>
          {created ? 'Prøv igen' : 'Tjek invitationer'}
        </button>
        {info && !shownError && <p className="muted small">{info}</p>}

        {/* Kun platform-administratorer (os, der driver appen) kan oprette firmaer. */}
        {isPlatformAdmin && !created && (
          <>
            <hr />
            <h2>Opret nyt firma</h2>
            <label>
              Firmanavn
              <input value={name} onChange={(e) => setName(e.target.value)} required />
            </label>
            <label>
              CVR-nummer
              <input
                value={cvr}
                onChange={(e) => setCvr(e.target.value.replace(/\s/g, ''))}
                inputMode="numeric"
                pattern="[0-9]{8}"
                title="8 cifre"
              />
            </label>
            <button className="btn primary big" disabled={busy}>
              {busy ? 'Opretter…' : 'Opret firma'}
            </button>
          </>
        )}
        <button type="button" className="link" onClick={() => void signOut()}>
          Log ud
        </button>
      </form>
    </div>
  )
}

/** Oversæt de typiske databasefejl til noget, man kan handle på. */
function explain(msg: string): string {
  if (/kun platform-administratorer/i.test(msg)) return 'Kun platform-administratorer kan oprette firmaer.'
  if (/permission denied/i.test(msg)) {
    return `Databasen giver ikke appen adgang (${msg}). Kør filen supabase/migrations/0002_grants.sql i Supabase under SQL Editor, og tryk så "Prøv igen".`
  }
  if (/could not find the function|schema cache|does not exist/i.test(msg)) {
    return `Databasen er ikke sat op (${msg}). Kør filerne i supabase/migrations i Supabase under SQL Editor, i rækkefølge.`
  }
  if (/companies_cvr_check/i.test(msg)) return 'CVR-nummeret skal være 8 cifre.'
  if (/failed to fetch|network/i.test(msg)) return 'Ingen forbindelse til serveren. Tjek internettet.'
  return msg
}
