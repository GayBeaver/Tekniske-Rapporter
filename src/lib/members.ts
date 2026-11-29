import { useEffect } from 'react'
import { useLiveQuery } from 'dexie-react-hooks'
import { db } from './db'
import { supabase } from './supabase'
import type { Membership, Profile } from './types'

export interface Member extends Membership {
  profile: Profile | undefined
}

/** Firmaets brugere. Hentes fra serveren når der er net og gemmes lokalt. */
export function useCompanyMembers(companyId: string | undefined) {
  useEffect(() => {
    if (!companyId || !navigator.onLine) return
    void refreshMembers(companyId)
  }, [companyId])

  return (
    useLiveQuery(async () => {
      if (!companyId) return []
      const ms = await db.memberships.where('company_id').equals(companyId).toArray()
      const ps = await db.profiles.bulkGet(ms.map((m) => m.user_id))
      return ms.map((m, i) => ({ ...m, profile: ps[i] })) as Member[]
    }, [companyId]) ?? []
  )
}

export async function refreshMembers(companyId: string) {
  const m = await supabase.from('memberships').select('*').eq('company_id', companyId)
  if (m.error) return
  const ms = m.data as Membership[]
  const p = await supabase.from('profiles').select('*').in('id', ms.map((x) => x.user_id))
  await db.transaction('rw', db.memberships, db.profiles, async () => {
    await db.memberships.where('company_id').equals(companyId).delete()
    await db.memberships.bulkPut(ms)
    if (p.data) await db.profiles.bulkPut(p.data as Profile[])
  })
}

export function memberName(members: Member[], userId: string | null | undefined) {
  if (!userId) return ''
  const m = members.find((x) => x.user_id === userId)
  return m?.profile?.full_name || m?.profile?.email || ''
}
