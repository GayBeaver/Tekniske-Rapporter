import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import type { Session } from '@supabase/supabase-js'
import { supabase } from '../lib/supabase'
import { db, getMeta, setMeta, wipeLocalData } from '../lib/db'
import { setSyncCompany } from '../lib/sync'
import type { Company, Membership, Profile, Role } from '../lib/types'

interface AuthState {
  loading: boolean
  session: Session | null
  /** true når brugeren har to-faktor slået til, men ikke har indtastet koden endnu */
  needsMfa: boolean
  profile: Profile | null
  memberships: Membership[]
  companies: Company[]
  activeCompany: Company | null
  role: Role | null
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
  const [loading, setLoading] = useState(true)
  const [session, setSession] = useState<Session | null>(null)
  const [needsMfa, setNeedsMfa] = useState(false)
  const [profile, setProfile] = useState<Profile | null>(null)
  const [memberships, setMemberships] = useState<Membership[]>([])
  const [companies, setCompanies] = useState<Company[]>([])
  const [activeId, setActiveId] = useState<string | null>(null)

  const loadUserData = useCallback(async (s: Session) => {
    const uid = s.user.id
    if (navigator.onLine) {
      try {
        await supabase.rpc('accept_invitations')
        const [p, m] = await Promise.all([
          supabase.from('profiles').select('*').eq('id', uid).single(),
          supabase.from('memberships').select('*').eq('user_id', uid),
        ])
        const ms = (m.data ?? []) as Membership[]
        const c = ms.length
          ? await supabase.from('companies').select('*').in('id', ms.map((x) => x.company_id))
          : { data: [] }
        // Gem i lokal database, så appen kan starte uden net.
        await db.transaction('rw', db.profiles, db.memberships, db.companies, async () => {
          if (p.data) await db.profiles.put(p.data as Profile)
          await db.memberships.where('user_id').equals(uid).delete()
          await db.memberships.bulkPut(ms)
          await db.companies.bulkPut((c.data ?? []) as Company[])
        })
      } catch {
        // Uden forbindelse bruger vi den lokale kopi nedenfor.
      }
    }
    const ms = await db.memberships.where('user_id').equals(uid).toArray()
    const cs = await db.companies.bulkGet(ms.map((x) => x.company_id))
    setProfile((await db.profiles.get(uid)) ?? null)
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
      profile,
      memberships,
      companies,
      activeCompany,
      role,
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
        await wipeLocalData()
      },
    }
  }, [loading, session, needsMfa, profile, memberships, companies, activeId, checkMfa, loadUserData])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}
