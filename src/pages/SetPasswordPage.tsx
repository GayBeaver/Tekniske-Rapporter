import { useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { db } from '../lib/db'

/** Vises efter et invitationslink (ny bruger) eller et link til ny adgangskode. */
export function SetPasswordPage() {
  const { session, profile, needsPassword, passwordChosen, reload, signOut } = useAuth()
  const invite = needsPassword === 'invite'
  const [fullName, setFullName] = useState(profile?.full_name ?? '')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { error } = await supabase.auth.updateUser({
        password,
        ...(invite ? { data: { full_name: fullName.trim() } } : {}),
      })
      if (error) throw error
      if (invite && session) {
        const name = fullName.trim()
        const { error: pErr } = await supabase.from('profiles').update({ full_name: name }).eq('id', session.user.id)
        if (pErr) throw pErr
        await db.profiles.update(session.user.id, { full_name: name })
      }
      passwordChosen()
      await reload()
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err)
      setError(
        /same.*password|different from the old/i.test(msg)
          ? 'Den nye adgangskode skal være forskellig fra den gamle.'
          : /weak|at least/i.test(msg)
            ? 'Adgangskoden er for svag. Brug mindst 10 tegn.'
            : msg,
      )
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <div className="auth-logo">
          <img src="/icon.svg" alt="" />
          Tekniske Rapporter
        </div>
        <h1>{invite ? 'Velkommen' : 'Vælg ny adgangskode'}</h1>
        <p>
          {invite ? 'Du er inviteret som ' : 'Du er logget ind som '}
          <strong>{session?.user.email}</strong>.{' '}
          {invite ? 'Skriv dit navn og vælg en adgangskode, så du kan logge ind næste gang.' : ''}
        </p>
        {error && <p className="notice err">{error}</p>}
        {invite && (
          <label>
            Fulde navn
            <input value={fullName} onChange={(e) => setFullName(e.target.value)} required autoComplete="name" autoFocus />
          </label>
        )}
        <label>
          {invite ? 'Adgangskode' : 'Ny adgangskode'}
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
            minLength={10}
            autoComplete="new-password"
            autoFocus={!invite}
          />
          <small className="muted">Mindst 10 tegn.</small>
        </label>
        <button className="btn primary big" disabled={busy}>
          {busy ? 'Gemmer…' : invite ? 'Kom i gang' : 'Gem adgangskode'}
        </button>
        <button type="button" className="link" onClick={() => void signOut()}>
          Log ud
        </button>
      </form>
    </div>
  )
}
