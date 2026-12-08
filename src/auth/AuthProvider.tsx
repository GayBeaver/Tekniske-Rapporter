import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { useNavigate } from 'react-router-dom'
import { clearPasswordReason, passwordReason, supabase } from '../lib/supabase'
import { db, getMeta, setMeta, wipeLocalData } from '../lib/db'
import { setSyncCompany } from '../lib/sync'
import type { Company, Membership, Profile, Role } from '../lib/types'

interface AuthState {
  loading: boolean
  session: Session | null
  /** true når brugeren har to-faktor slået til, men ikke har indtastet koden endnu */
  needsMfa: boolean
  /** Fejl ved hentning af firma og profil fra serveren (fx manglende adgang i databasen) */
  loadError: string | null
  profile: Profile | null
  memberships: Membership[]
  companies: Company[]
  activeCompany: Company | null
  role: Role | null
  /** Driver appen og må oprette nye firmaer (tabellen platform_admins) */
  isPlatformAdmin: boolean
  /** Kom fra et invitations- eller nulstillingslink og skal vælge adgangskode */
  needsPassword: 'invite' | 'recovery' | null
  passwordChosen: () => void
  setActiveCompany: (id: string) => Promise<void>
  reload: () => Promise<void>
  signOut: () => Promise<void>
}

const Ctx = createContext<AuthState | null>(null)

export function useAuth() {
  const v = useContext(Ctx)
  if (!v) throw new Error('useAuth skal bruges inde i AuthProvider')
  return v
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const navigate = useNavigate()
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [needsMfa, setNeedsMfa] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [companies, setCompanies] = useState<Company[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [isPlatformAdmin, setIsPlatformAdmin] = useState(false)
  const [needsPassword, setNeedsPassword] = useState(passwordReason)

  const loadUserData = useCallback(async (s: Session) => {
    const uid = s.user.id
    if (navigator.onLine) {
      try {
        const inv = await supabase.rpc('accept_invitations')
        if (inv.error) throw new Error(`Invitationer: ${inv.error.message}`)
        const [p, m, pa] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', uid).maybeSingle(),
          supabase.from('memberships').select('*').eq('user_id', uid),
          // Findes tabellen ikke endnu (0011 ikke kørt), er man bare ikke platform-administrator.
          supabase.from('platform_admins').select('user_id').eq('user_id', uid).maybeSingle(),
        ])
        const admin = !pa.error && Boolean(pa.data)
        await setMeta('platformAdmin', admin)
        if (p.error) throw new Error(`Profil: ${p.error.message}`)
        if (m.error) throw new Error(`Firmaer: ${m.error.message}`)
        const ms = (m.data ?? []) as Membership[]
        const c = ms.length
          ? await supabase.from('companies').select('*').in('id', ms.map((x) => x.company_id))
          : { data: [], error: null }
        if (c.error) throw new Error(`Firmaoplysninger: ${c.error.message}`)
        // Gem i lokal database, så appen kan starte uden net.
        await db.transaction('rw', db.profiles, db.memberships, db.companies, async () => {
          if (p.data) await db.profiles.put(p.data as Profile)
          await db.memberships.where('user_id').equals(uid).delete()
          await db.memberships.bulkPut(ms)
          await db.companies.bulkPut((c.data ?? []) as Company[])
        })
        setLoadError(null)
      } catch (e) {
        // Vi bruger den lokale kopi nedenfor, men viser fejlen, så den ikke forsvinder i stilhed.
        const msg = e instanceof Error ? e.message : String(e)
        console.error('Kunne ikke hente brugerdata fra serveren:', msg)
        setLoadError(/failed to fetch|network/i.test(msg) ? null : msg)
      }
    }
    const ms = await db.memberships.where('user_id').equals(uid).toArray()
    const cs = await db.companies.bulkGet(ms.map((x) => x.company_id))
    setProfile((await db.profiles.get(uid)) ?? null)
    setIsPlatformAdmin(Boolean(await getMeta<boolean>('platformAdmin')))
    setMemberships(ms)
    setCompanies(cs.filter((x): x is Company => Boolean(x)))

    const stored = await getMeta<string>('activeCompany')
    const id = ms.some((x) => x.company_id === stored) ? stored! : (ms[0]?.company_id ?? null)
    setActiveId(id)
    setSyncCompany(id)
  }, [])

  const checkMfa = useCallback(async () => {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel()
    setNeedsMfa(Boolean(data && data.nextLevel === 'aal2' && data.currentLevel !== 'aal2'))
  }, [])

  useEffect(() => {
    let cancelled = false
    const handle = async (s: Session | null) => {
      if (cancelled) return
      setSession(s)
      if (s) {
        await checkMfa()
        await loadUserData(s)
      } else {
        setNeedsMfa(false)
        setProfile(null)
        setMemberships([])
        setCompanies([])
        setActiveId(null)
        setSyncCompany(null)
        setIsPlatformAdmin(false)
      }
      if (!cancelled) setLoading(false)
    }
    supabase.auth.getSession().then(({ data }) => handle(data.session))
    const { data: sub } = supabase.auth.onAuthStateChange((event, s) => {
      if (event === 'SIGNED_IN' || event === 'SIGNED_OUT' || event === 'MFA_CHALLENGE_VERIFIED' || event === 'USER_UPDATED') {
        // Kør uden for callbacken, som Supabase anbefaler.
        setTimeout(() => void handle(s), 0)
      } else if (event === 'TOKEN_REFRESHED') {
        setSession(s)
      }
    })
    return () => {
      cancelled = true
      sub.subscription.unsubscribe()
    }
  }, [checkMfa, loadUserData])

  const value = useMemo<AuthState>(() => {
    const activeCompany = companies.find((c) => c.id === activeId) ?? null
    const role = memberships.find((m) => m.company_id === activeId)?.role ?? null
    return {
      loading,
      session,
      needsMfa,
      loadError,
      profile,
      memberships,
      companies,
      activeCompany,
      role,
      isPlatformAdmin,
      needsPassword,
      passwordChosen: () => {
        clearPasswordReason()
        setNeedsPassword(null)
      },
      setActiveCompany: async (id) => {
        await setMeta('activeCompany', id)
        setActiveId(id)
        setSyncCompany(id)
      },
      reload: async () => {
        if (session) {
          await checkMfa()
          await loadUserData(session)
        }
      },
      signOut: async () => {
        const pending = await db.outbox.count()
        if (
          pending > 0 &&
          !window.confirm(
            `Der er ${pending} ændring(er), som ikke er sendt til serveren endnu. Logger du ud nu, går de tabt. Vil du fortsætte?`,
          )
        ) {
          return
        }
        await supabase.auth.signOut({ scope: 'local' })
        clearPasswordReason()
        setNeedsPassword(null)
        await wipeLocalData()
        // Næste login starter på sagslisten.
        navigate('/', { replace: true })
      },
    }
  }, [loading, session, needsMfa, loadError, profile, memberships, companies, activeId, isPlatformAdmin, needsPassword, checkMfa, loadUserData, navigate])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
