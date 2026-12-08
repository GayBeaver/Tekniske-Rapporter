import { useEffect, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthProvider'
import { supabase } from '../lib/supabase'
import { refreshMembers, useCompanyMembers } from '../lib/members'
import { sendInvitation } from '../lib/invitations'
import type { Company, Profile, Role } from '../lib/types'

export function SettingsPage() {
  const { role, isPlatformAdmin } = useAuth()
  return (
    <div className="settings">
      <h1>Indstillinger</h1>
      {!navigator.onLine && <p className="notice warn">Du er offline. Indstillinger kan kun gemmes med net.</p>}
      <ProfileSection />
      <CompanySection />
      {role === 'admin' && <MembersSection />}
      {isPlatformAdmin && <PlatformSection />}
      <SecuritySection />
    </div>
  )
}

function useSaved() {
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  return {
    msg,
    show: (ok: boolean, text: string) => {
      setMsg({ ok, text })
      setTimeout(() => setMsg(null), 4000)
    },
  }
}

function ProfileSection() {
  const { profile, reload } = useAuth()
  const [p, setP] = useState<Profile | null>(profile)
  const saved = useSaved()
  useEffect(() => setP(profile), [profile])
  if (!p) return null

  async function submit(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase
      .from('profiles')
      .update({ full_name: p!.full_name, title: p!.title, phone: p!.phone })
      .eq('id', p!.id)
    saved.show(!error, error ? error.message : 'Gemt')
    if (!error) await reload()
  }

  return (
    <form className="card grid2" onSubmit={submit}>
      <h2 className="span2">Din profil</h2>
      <p className="muted span2">Bruges under "Udarbejdet af" i rapporterne.</p>
      <label>
        Navn
        <input value={p.full_name ?? ''} onChange={(e) => setP({ ...p, full_name: e.target.value })} />
      </label>
      <label>
        Titel
        <input
          value={p.title ?? ''}
          placeholder="Bygningssagkyndig"
          onChange={(e) => setP({ ...p, title: e.target.value })}
        />
      </label>
      <label>
        Telefon
        <input type="tel" value={p.phone ?? ''} onChange={(e) => setP({ ...p, phone: e.target.value })} />
      </label>
      <label>
        E-mail
        <input value={p.email ?? ''} disabled />
      </label>
      <div className="span2 row-gap">
        <button className="btn primary">Gem profil</button>
        {saved.msg && <span className={saved.msg.ok ? 'ok-text' : 'err-text'}>{saved.msg.text}</span>}
      </div>
    </form>
  )
}

function CompanySection() {
  const { activeCompany, role, reload } = useAuth()
  const [c, setC] = useState<Company | null>(activeCompany)
  const saved = useSaved()
  useEffect(() => setC(activeCompany), [activeCompany])
  if (!c) return null
  const isAdmin = role === 'admin'

  const field = (k: keyof Company, label: string, extra: Record<string, unknown> = {}) => (
    <label>
      {label}
      <input
        value={(c[k] as string | null) ?? ''}
        onChange={(e) => setC({ ...c, [k]: e.target.value })}
        disabled={!isAdmin}
        {...extra}
      />
    </label>
  )

  async function submit(e: FormEvent) {
    e.preventDefault()
    const { id: _id, ...rest } = c!
    const { error } = await supabase
      .from('companies')
      .update({ ...rest, cvr: rest.cvr || null })
      .eq('id', c!.id)
    saved.show(!error, error ? error.message : 'Gemt')
    if (!error) await reload()
  }

  return (
    <form className="card grid2" onSubmit={submit}>
      <h2 className="span2">Firma</h2>
      {field('name', 'Firmanavn', { required: true })}
      {field('cvr', 'CVR-nr.', { inputMode: 'numeric', pattern: '[0-9]{8}' })}
      {field('address', 'Adresse')}
      <div className="grid2 inner">
        {field('postnr', 'Postnr.', { inputMode: 'numeric', maxLength: 4 })}
        {field('city', 'By')}
      </div>
      {field('phone', 'Telefon', { type: 'tel' })}
      {field('email', 'E-mail', { type: 'email' })}
      {isAdmin ? (
        <div className="span2 row-gap">
          <button className="btn primary">Gem firma</button>
          {saved.msg && <span className={saved.msg.ok ? 'ok-text' : 'err-text'}>{saved.msg.text}</span>}
        </div>
      ) : (
        <p className="muted span2">Kun administratorer kan rette firmaoplysninger.</p>
      )}
    </form>
  )
}

interface Invitation {
  id: string
  email: string
  role: Role
  created_at: string
}

function MembersSection() {
  const { activeCompany, session } = useAuth()
  const members = useCompanyMembers(activeCompany?.id)
  const [invites, setInvites] = useState<Invitation[]>([])
  const [email, setEmail] = useState('')
  const [role, setRole] = useState<Role>('fagperson')
  const saved = useSaved()
  const [sending, setSending] = useState<string | null>(null)
  const cid = activeCompany!.id

  async function loadInvites() {
    const { data } = await supabase
      .from('invitations')
      .select('id,email,role,created_at')
      .eq('company_id', cid)
      .is('accepted_at', null)
    setInvites((data ?? []) as Invitation[])
  }
  useEffect(() => {
    void loadInvites()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cid])

  async function invite(e: FormEvent) {
    e.preventDefault()
    const { data, error } = await supabase
      .from('invitations')
      .insert({ company_id: cid, email: email.trim().toLowerCase(), role, created_by: session!.user.id })
      .select('id')
      .single()
    if (error) {
      return saved.show(false, /invitations_open_uniq|duplicate/i.test(error.message) ? 'Den e-mail er allerede inviteret.' : error.message)
    }
    setEmail('')
    await loadInvites()
    await resend(data.id)
  }

  async function resend(id: string) {
    setSending(id)
    try {
      saved.show(true, await sendInvitation(id))
    } catch (err) {
      saved.show(false, `Invitationen er gemt, men mailen blev ikke sendt: ${err instanceof Error ? err.message : err}`)
    } finally {
      setSending(null)
    }
  }

  async function changeRole(userId: string, r: Role) {
    const { error } = await supabase.from('memberships').update({ role: r }).eq('company_id', cid).eq('user_id', userId)
    if (error) saved.show(false, error.message)
    await refreshMembers(cid)
  }

  async function remove(userId: string, name: string) {
    if (!window.confirm(`Fjern ${name} fra firmaet?`)) return
    const { error } = await supabase.from('memberships').delete().eq('company_id', cid).eq('user_id', userId)
    if (error) saved.show(false, error.message)
    await refreshMembers(cid)
  }

  async function cancelInvite(id: string) {
    await supabase.from('invitations').delete().eq('id', id)
    await loadInvites()
  }

  return (
    <section className="card">
      <h2>Brugere i firmaet</h2>
      <table className="simple-table">
        <tbody>
          {members.map((m) => {
            const name = m.profile?.full_name || m.profile?.email || 'Ukendt'
            const me = m.user_id === session?.user.id
            return (
              <tr key={m.user_id}>
                <td>
                  {name}
                  <div className="muted small">{m.profile?.email}</div>
                </td>
                <td>
                  <select
                    value={m.role}
                    disabled={me}
                    onChange={(e) => void changeRole(m.user_id, e.target.value as Role)}
                    aria-label="Rolle"
                  >
                    <option value="admin">Administrator</option>
                    <option value="fagperson">Fagperson</option>
                  </select>
                </td>
                <td>
                  {!me && (
                    <button className="btn small danger" onClick={() => void remove(m.user_id, name)}>
                      Fjern
                    </button>
                  )}
                </td>
              </tr>
            )
          })}
          {invites.map((i) => (
            <tr key={i.id}>
              <td>
                {i.email}
                <div className="muted small">Inviteret, har ikke logget ind endnu</div>
              </td>
              <td>{i.role === 'admin' ? 'Administrator' : 'Fagperson'}</td>
              <td className="row-gap">
                <button className="btn small" disabled={sending === i.id} onClick={() => void resend(i.id)}>
                  {sending === i.id ? 'Sender…' : 'Send igen'}
                </button>
                <button className="btn small" onClick={() => void cancelInvite(i.id)}>
                  Annuller
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>

      <form className="invite-row" onSubmit={invite}>
        <input
          type="email"
          placeholder="kollega@firma.dk"
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          required
          aria-label="E-mail på ny bruger"
        />
        <select value={role} onChange={(e) => setRole(e.target.value as Role)} aria-label="Rolle">
          <option value="fagperson">Fagperson</option>
          <option value="admin">Administrator</option>
        </select>
        <button className="btn primary" disabled={sending !== null}>Inviter</button>
      </form>
      <p className="muted small">
        Den inviterede får en mail med et link, vælger selv adgangskode og kommer direkte ind i firmaet. Kun
        inviterede kan få en konto.
      </p>
      {saved.msg && <p className={saved.msg.ok ? 'ok-text' : 'err-text'}>{saved.msg.text}</p>}
    </section>
  )
}

interface PlatformCompany {
  id: string
  name: string
  cvr: string | null
  created_at: string
}

/** Kun for os, der driver appen: opret et nyt kundefirma og inviter dets første administrator. */
function PlatformSection() {
  const { reload } = useAuth()
  const [list, setList] = useState<PlatformCompany[]>([])
  const [name, setName] = useState('')
  const [cvr, setCvr] = useState('')
  const [adminEmail, setAdminEmail] = useState('')
  const [busy, setBusy] = useState(false)
  const saved = useSaved()

  async function load() {
    const { data } = await supabase.from('companies').select('id,name,cvr,created_at').order('created_at', { ascending: false })
    setList((data ?? []) as PlatformCompany[])
  }
  useEffect(() => {
    void load()
  }, [])

  async function create(e: FormEvent) {
    e.preventDefault()
    setBusy(true)
    try {
      const { data, error } = await supabase.rpc('create_company', {
        p_name: name.trim(),
        p_cvr: cvr.trim() || null,
        p_admin_email: adminEmail.trim().toLowerCase(),
      })
      if (error) throw new Error(error.message)
      const res = data as { company_id: string; invitation_id: string | null }
      setName('')
      setCvr('')
      setAdminEmail('')
      await load()
      if (res.invitation_id) {
        try {
          saved.show(true, `Firmaet er oprettet. ${await sendInvitation(res.invitation_id)}`)
        } catch (err) {
          saved.show(false, `Firmaet er oprettet, men mailen blev ikke sendt: ${err instanceof Error ? err.message : err}`)
        }
      } else {
        await reload()
        saved.show(true, 'Firmaet er oprettet, og du er administrator. Skift firma i menuen øverst.')
      }
    } catch (err) {
      saved.show(false, err instanceof Error ? err.message : String(err))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className="card">
      <h2>Kundefirmaer</h2>
      <p className="muted small">Kun platform-administratorer ser dette. Nye firmaer kan kun oprettes her.</p>
      <table className="simple-table">
        <tbody>
          {list.map((c) => (
            <tr key={c.id}>
              <td>
                {c.name}
                {c.cvr && <div className="muted small">CVR {c.cvr}</div>}
              </td>
              <td className="muted small">Oprettet {new Date(c.created_at).toLocaleDateString('da-DK')}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <form className="grid2" onSubmit={create}>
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
        <label className="span2">
          E-mail på firmaets administrator
          <input type="email" value={adminEmail} onChange={(e) => setAdminEmail(e.target.value)} required />
        </label>
        <div className="span2 row-gap">
          <button className="btn primary" disabled={busy}>
            {busy ? 'Opretter…' : 'Opret firma og send invitation'}
          </button>
          {saved.msg && <span className={saved.msg.ok ? 'ok-text' : 'err-text'}>{saved.msg.text}</span>}
        </div>
      </form>
    </section>
  )
}

function SecuritySection() {
  const { signOut } = useAuth()
  const [factorId, setFactorId] = useState<string | null>(null)
  const [hasMfa, setHasMfa] = useState<boolean | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [secret, setSecret] = useState<string | null>(null)
  const [code, setCode] = useState('')
  const [newPw, setNewPw] = useState('')
  const saved = useSaved()

  useEffect(() => {
    void supabase.auth.mfa.listFactors().then(({ data }) => {
      setHasMfa(Boolean(data?.totp.some((f) => f.status === 'verified')))
    })
  }, [])

  async function startEnroll() {
    // Ryd op i tidligere halvfærdige forsøg.
    const { data: list } = await supabase.auth.mfa.listFactors()
    for (const f of list?.all ?? []) {
      if (f.status === 'unverified') await supabase.auth.mfa.unenroll({ factorId: f.id })
    }
    const { data, error } = await supabase.auth.mfa.enroll({ factorType: 'totp', friendlyName: 'Godkendelses-app' })
    if (error) return saved.show(false, error.message)
    setFactorId(data.id)
    setQr(data.totp.qr_code)
    setSecret(data.totp.secret)
  }

  async function verify(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: factorId!, code: code.trim() })
    if (error) return saved.show(false, 'Forkert kode, prøv igen.')
    setQr(null)
    setSecret(null)
    setHasMfa(true)
    saved.show(true, 'To-faktor er slået til')
  }

  async function changePassword(e: FormEvent) {
    e.preventDefault()
    const { error } = await supabase.auth.updateUser({ password: newPw })
    saved.show(!error, error ? error.message : 'Adgangskoden er skiftet')
    if (!error) setNewPw('')
  }

  return (
    <section className="card">
      <h2>Sikkerhed</h2>

      <h3>To-faktor</h3>
      {hasMfa === null ? (
        <p className="muted">Henter…</p>
      ) : hasMfa ? (
        <p className="ok-text">To-faktor er slået til på din konto.</p>
      ) : qr ? (
        <form onSubmit={verify} className="mfa-enroll">
          <p>Scan koden med en godkendelses-app (fx Microsoft Authenticator eller Google Authenticator).</p>
          <img src={qr} alt="QR-kode til to-faktor" width={180} height={180} />
          <p className="muted small">
            Kan du ikke scanne, så indtast: <code>{secret}</code>
          </p>
          <div className="row-gap">
            <input
              inputMode="numeric"
              pattern="[0-9]{6}"
              maxLength={6}
              placeholder="6 cifre"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              required
            />
            <button className="btn primary">Bekræft</button>
          </div>
        </form>
      ) : (
        <>
          <p className="notice warn">To-faktor er ikke slået til. Det anbefales til alle brugere.</p>
          <button className="btn" onClick={() => void startEnroll()}>
            Slå to-faktor til
          </button>
        </>
      )}

      <h3>Skift adgangskode</h3>
      <form className="row-gap" onSubmit={changePassword}>
        <input
          type="password"
          minLength={10}
          placeholder="Ny adgangskode (mindst 10 tegn)"
          value={newPw}
          onChange={(e) => setNewPw(e.target.value)}
          autoComplete="new-password"
          required
        />
        <button className="btn">Skift</button>
      </form>

      {saved.msg && <p className={saved.msg.ok ? 'ok-text' : 'err-text'}>{saved.msg.text}</p>}

      <h3>Log ud</h3>
      <p className="muted small">Når du logger ud, slettes alle sager fra denne enhed. De ligger stadig på serveren.</p>
      <button className="btn danger" onClick={() => void signOut()}>
        Log ud og slet lokale data
      </button>
    </section>
  )
}
