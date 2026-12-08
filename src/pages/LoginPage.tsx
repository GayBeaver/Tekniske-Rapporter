import { useState, type FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { supabase } from '../lib/supabase'

type Mode = 'login' | 'signup' | 'reset'

export function LoginPage() {
  const navigate = useNavigate()
  const [mode, setMode] = useState<Mode>('login')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [fullName, setFullName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    setInfo(null)
    try {
      if (mode === 'login') {
        const { error } = await supabase.auth.signInWithPassword({ email, password })
        if (error) throw error
        // Efter login starter man altid på sagslisten, uanset hvilken side man var på, da man loggede ud.
        navigate('/', { replace: true })
      } else if (mode === 'signup') {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { data: { full_name: fullName }, emailRedirectTo: window.location.origin },
        })
        if (error) throw error
        setInfo('Tjek din e-mail og klik på linket for at bekræfte kontoen. Derefter kan du logge ind.')
        setMode('login')
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email, {
          redirectTo: `${window.location.origin}/indstillinger`,
        })
        if (error) throw error
        setInfo('Hvis adressen findes, har vi sendt et link til at vælge ny adgangskode.')
        setMode('login')
      }
    } catch (err) {
      setError(translateError(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <div className="auth-logo">
          <img src="/logo.png" alt="" />
          Tekniske Rapporter
        </div>
        <h1>{mode === 'login' ? 'Log ind' : mode === 'signup' ? 'Opret konto' : 'Glemt adgangskode'}</h1>
        {!navigator.onLine && (
          <p className="notice warn">Du er offline. Første log ind kræver internet.</p>
        )}
        {info && <p className="notice ok">{info}</p>}
        {error && <p className="notice err">{error}</p>}

        {mode === 'signup' && (
          <label>
            Fulde navn
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" />
          </label>
        )}
        <label>
          E-mail
          <input
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
            autoComplete="email"
            autoFocus
          />
        </label>
        {mode !== 'reset' && (
          <label>
            Adgangskode
            <input
              type="password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
              minLength={mode === 'signup' ? 10 : undefined}
              autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
            />
            {mode === 'signup' && <small className="muted">Mindst 10 tegn.</small>}
          </label>
        )}
        <button className="btn primary big" disabled={busy}>
          {busy ? 'Vent…' : mode === 'login' ? 'Log ind' : mode === 'signup' ? 'Opret konto' : 'Send link'}
        </button>

        <div className="auth-links">
          {mode !== 'login' && (
            <button type="button" className="link" onClick={() => setMode('login')}>
              Tilbage til log ind
            </button>
          )}
          {mode === 'login' && (
            <>
              <button type="button" className="link" onClick={() => setMode('signup')}>
                Opret ny konto
              </button>
              <button type="button" className="link" onClick={() => setMode('reset')}>
                Glemt adgangskode?
              </button>
            </>
          )}
        </div>
      </form>
    </div>
  )
}

function translateError(err: unknown): string {
  const msg = err instanceof Error ? err.message : String(err)
  if (/invalid login credentials/i.test(msg)) return 'Forkert e-mail eller adgangskode.'
  if (/email not confirmed/i.test(msg)) return 'E-mailen er ikke bekræftet endnu. Tjek din indbakke.'
  if (/already registered/i.test(msg)) return 'Der findes allerede en konto med den e-mail.'
  if (/failed to fetch|network/i.test(msg)) return 'Ingen forbindelse til serveren.'
  return msg
}
