import { supabase } from './supabase'
import { db } from './db'
import { runSync } from './sync'
import { newKode } from './visuel'
import type { SaelgerData } from './types'

/** Link til sælger, så sælger selv kan udfylde sælgeroplysningerne (tabellen saelger_links, 0010). */
export interface SaelgerLink {
  id: string
  case_id: string
  company_id: string
  kode: string
  status: 'aktiv' | 'lukket'
  svar: SaelgerData | null
  aabnet_at: string | null
  gemt_at: string | null
  indsendt_at: string | null
  hentet_at: string | null
}

export const saelgerLinkUrl = (kode: string) => `${window.location.origin}/s/${kode}`

function hint(msg: string) {
  if (/saelger_links|does not exist|schema cache/i.test(msg)) return 'Databasen mangler tabellen til sælgerlinks. Kør supabase/migrations/0010_saelger_link.sql i Supabase (SQL Editor).'
  return msg
}

export async function fetchSaelgerLink(caseId: string): Promise<SaelgerLink | null> {
  const { data, error } = await supabase.from('saelger_links').select('*').eq('case_id', caseId).maybeSingle()
  if (error) throw new Error(hint(error.message))
  return data as SaelgerLink | null
}

/** Lav linket. Sagen skal være sendt til serveren først, så det sørger vi for. */
export async function createSaelgerLink(caseId: string, companyId: string, svar: SaelgerData): Promise<SaelgerLink> {
  const insert = () =>
    supabase.from('saelger_links').insert({ case_id: caseId, company_id: companyId, kode: newKode(), svar }).select('*').single()
  let res = await insert()
  if (res.error && (res.error.code === '23503' || /foreign key|row-level security/i.test(res.error.message))) {
    // Sagen er ikke nået til serveren endnu.
    await runSync()
    if (await db.outbox.where('rowId').equals(caseId).count()) throw new Error('Sagen er ikke sendt til serveren endnu. Prøv igen, når der er net.')
    res = await insert()
  }
  if (res.error) throw new Error(hint(res.error.message))
  return res.data as SaelgerLink
}

export async function setSaelgerLinkStatus(link: SaelgerLink, status: SaelgerLink['status']) {
  const res = await supabase.from('saelger_links').update({ status }).eq('id', link.id).select('*').single()
  if (res.error) throw new Error(hint(res.error.message))
  return res.data as SaelgerLink
}

export async function markHentet(link: SaelgerLink) {
  const res = await supabase.from('saelger_links').update({ hentet_at: new Date().toISOString() }).eq('id', link.id).select('*').single()
  if (res.error) throw new Error(hint(res.error.message))
  return res.data as SaelgerLink
}

/** Er der svar fra sælger, som ikke er hentet ind på sagen endnu? */
export function harNyeSvar(link: SaelgerLink | null) {
  if (!link?.svar || !link.gemt_at) return false
  return !link.hentet_at || link.gemt_at > link.hentet_at
}

const udfyldte = (r: Record<string, string> | undefined) => Object.fromEntries(Object.entries(r ?? {}).filter(([, v]) => v !== '' && v != null))

/** Sælgers svar lægges oven på det, der står på sagen. Det sælger har svaret, vinder; resten bevares. */
export function fletSaelgerSvar(lokal: SaelgerData, fraSaelger: SaelgerData): SaelgerData {
  return {
    ...lokal,
    svar: { ...lokal.svar, ...udfyldte(fraSaelger.svar) },
    uddyb: { ...lokal.uddyb, ...udfyldte(fraSaelger.uddyb) },
    yderligere: fraSaelger.yderligere || lokal.yderligere || null,
    navn: fraSaelger.navn || lokal.navn || null,
    dato: fraSaelger.dato || lokal.dato || null,
    underskrift: fraSaelger.underskrift || lokal.underskrift || null,
  }
}
