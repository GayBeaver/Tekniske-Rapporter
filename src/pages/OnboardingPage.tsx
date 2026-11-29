import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

export function OnboardingPage() {
  const { reload, signOut, session } = useAuth()
  const [name, setName] = useState('')
  const [cvr, setCvr] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    const { error } = await supabase.rpc('create_company', { p_name: name.trim(), p_cvr: cvr.trim() || null })
    setBusy(false)
    if (error) return setError(error.message)
    await reload()
  }

  return (
    <div className="auth-wrap">
      <form className="card auth-card" onSubmit={submit}>
        <h1>Velkommen</h1>
        <p>
          Du er logget ind som <strong>{session?.user.email}</strong>, men er ikke tilknyttet et firma endnu.
        </p>
        <p className="muted">
          Skal du ind i et eksisterende firma, så bed firmaets administrator invitere din e-mail og tryk derefter
          "Tjek invitationer".
        </p>
        <button type="button" className="btn" onClick={() => void reload()}>
          Tjek invitationer
        </button>
        <hr />
        <h2>Opret nyt firma</h2>
        {error && <p className="notice err">{error}</p>}
        <label>
          Firmanavn
          <input value={name} onChange={(e) => setName(e.target.value)} required />
        </label>
        <label>
          CVR-nummer
          <input value={cvr} onChange={(e) => setCvr(e.target.value)} inputMode="numeric" pattern="[0-9]{8}" />
        </label>
        <button className="btn primary big" disabled={busy}>
          Opret firma
        </button>
        <button type="button" className="link" onClick={() => void signOut()}>
          Log ud
        </button>
      </form>
    </div>
  )
}
