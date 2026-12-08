import { useState, type FormEvent } from 'react'
import { supabase } from '../lib/supabase'
import { useAuth } from '../auth/AuthProvider'

export function MfaChallengePage() {
  const { reload, signOut } = useAuth()
  const [code, setCode] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  async function submit(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    setError(null)
    try {
      const { data: factors, error: fErr } = await supabase.auth.mfa.listFactors()
      if (fErr) throw fErr
      const totp = factors.totp.find((f) => f.status === 'verified')
      if (!totp) throw new Error('Ingen to-faktor-app fundet på kontoen.')
      const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: totp.id, code: code.trim() })
      if (error) throw error
      await reload()
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err))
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
        <h1>To-faktor</h1>
        <p>Indtast den 6-cifrede kode fra din godkendelses-app.</p>
        {error && <p className="notice err">{error}</p>}
        <label>
          Kode
          <input
            inputMode="numeric"
            pattern="[0-9]{6}"
            maxLength={6}
            value={code}
            onChange={(e) => setCode(e.target.value)}
            autoComplete="one-time-code"
            autoFocus
            required
          />
        </label>
        <button className="btn primary big" disabled={busy}>
          Bekræft
        </button>
        <button type="button" className="link" onClick={() => void signOut()}>
          Log ud
        </button>
      </form>
    </div>
  )
}
