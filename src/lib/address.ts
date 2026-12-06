import { supabase } from './supabase'

/**
 * Adressesøgning via Adressevælgeren (Klimadatastyrelsen), som afløste DAWA's autocomplete.
 * Tokenet er ikke hemmeligt: Klimadatastyrelsen beder alle bruge den samme værdi,
 * indtil de indfører brugerkonti (ventes ultimo 2026 / primo 2027).
 */
const BASE = 'https://adressevaelger.dk'
const TOKEN = (import.meta.env.VITE_ADRESSEVAELGER_TOKEN as string | undefined) || 'adressevaelger123'

export interface AddressHit {
  /** 'husnummer' = en konkret adresse. 'vej' = et vejnavn i et postnummer, hvor husnummeret mangler. */
  type: 'husnummer' | 'vej'
  id: string // DAR husnummer-id (eller vejens id)
  titel: string // fx "Skovvej 12, 4000 Roskilde"
  vejnavn?: string
  postnr?: string
  postdistrikt?: string
}

type Fund = {
  id?: string
  husnummerId?: string
  titel?: string
  type?: string
  vejnavn?: string
  postnr?: string | number
  postdistrikt?: string
}

export interface AddressDetails {
  husnummerId: string
  adresse: string // "Skovvej 12"
  postnr: string | null
  by: string | null
  kommunekode: string | null
  jordstykkeId: string | null
}

let useProxy = false

/** Den version af serverfunktionen "bbr", som denne udgave af appen forventer. */
export const BBR_FUNKTION_VERSION = '6'
export const GAMMEL_FUNKTION =
  'Serverfunktionen "bbr" i Supabase er en ældre udgave. Læg den nye op (se README, "Læg serverfunktionen op").'

export function isOldFunction(body: unknown) {
  return String((body as { version?: unknown } | null)?.version ?? '') !== BBR_FUNKTION_VERSION
}

export async function searchAddresses(tekst: string, signal?: AbortSignal): Promise<AddressHit[]> {
  const q = tekst.trim()
  if (q.length < 2) return []
  let body: { fund?: Fund[] }
  if (!useProxy) {
    try {
      // Søg både husnumre og veje, så der kommer forslag allerede efter få bogstaver af vejnavnet
      // (ligesom DAWA's autocomplete): først vej, så husnummer.
      const url = `${BASE}/soeg?${new URLSearchParams({
        tekst: q,
        maal: 'husnummer,navngivenvejpostnummer',
        maksimum: '10',
        token: TOKEN,
      })}`
      const res = await fetch(url, { signal, headers: { Accept: 'application/json' } })
      if (!res.ok) throw new Error(`Adressevælgeren svarede ${res.status}`)
      body = await res.json()
    } catch (e) {
      if ((e as Error).name === 'AbortError') throw e
      // Kan browseren ikke kalde Adressevælgeren direkte, går vi via vores serverfunktion.
      useProxy = true
      return searchAddresses(tekst, signal)
    }
  } else {
    const { data, error } = await supabase.functions.invoke('bbr', { body: { soeg: q } })
    if (error) throw new Error(await functionError(error))
    body = data
  }
  const hits: AddressHit[] = []
  for (const f of body.fund ?? []) {
    if (f.type === 'navngivenvejpostnummer') {
      const postnr = f.postnr != null ? String(f.postnr) : undefined
      const vejnavn = f.vejnavn ?? f.titel?.replace(/\s*\d{4}.*$/, '')
      if (!vejnavn) continue
      hits.push({
        type: 'vej',
        id: String(f.id ?? `${vejnavn}-${postnr}`),
        titel: postnr ? `${vejnavn}, ${postnr} ${f.postdistrikt ?? ''}`.trim() : vejnavn,
        vejnavn,
        postnr,
        postdistrikt: f.postdistrikt,
      })
    } else if (!f.type || f.type === 'husnummer') {
      const id = String(f.husnummerId ?? f.id ?? '')
      if (id && f.titel) hits.push({ type: 'husnummer', id, titel: String(f.titel) })
    }
  }
  // Adressevælgeren søger fonetisk og finder ofte først vejen, når næsten hele navnet er skrevet.
  // Indtil da supplerer vi med vejnavne, der begynder med teksten (DAR via serverfunktionen).
  if (hits.length === 0 && !/\d/.test(q) && q.length >= 2 && q.length <= 60) {
    const veje = await vejePrefix(q)
    if (signal?.aborted) throw new DOMException('Afbrudt', 'AbortError')
    for (const vejnavn of veje) {
      hits.push({ type: 'vej', id: `prefix-${vejnavn}`, titel: vejnavn, vejnavn })
    }
  }
  // Har man skrevet et husnummer, skal de konkrete adresser stå øverst.
  if (/\d/.test(q.replace(/\b\d{4}\b/g, ''))) hits.sort((a, b) => (a.type === b.type ? 0 : a.type === 'husnummer' ? -1 : 1))
  // Ens vejforslag fra flere postnumre er nyttige, men dubletter er ikke.
  const seen = new Set<string>()
  return hits.filter((h) => (seen.has(h.titel) ? false : (seen.add(h.titel), true))).slice(0, 10)
}

async function vejePrefix(tekst: string): Promise<string[]> {
  try {
    const { data, error } = await supabase.functions.invoke('bbr', { body: { vejprefix: tekst } })
    if (error || !Array.isArray(data?.veje)) return []
    return data.veje as string[]
  } catch {
    return []
  }
}

/** Slår et husnummer op og finder postnr., by og kommunekode. Falder tilbage på søgeteksten. */
export async function getAddressDetails(hit: AddressHit): Promise<AddressDetails> {
  const fromTitle = splitTitle(hit.titel)
  const base: AddressDetails = { husnummerId: hit.id, jordstykkeId: null, kommunekode: null, ...fromTitle }
  try {
    const res = await fetch(`${BASE}/husnumre/${encodeURIComponent(hit.id)}?token=${TOKEN}`, {
      headers: { Accept: 'application/json' },
    })
    if (!res.ok) return base
    const body = await res.json()
    const h = body.husnummer ?? body
    return {
      ...base,
      postnr: h?.postnummer?.postnr ?? base.postnr,
      by: h?.postnummer?.navn ?? base.by,
      kommunekode: h?.navngivenvejkommunedel?.kommune ?? h?.kommunekode ?? null,
      jordstykkeId: typeof h?.jordstykke === 'string' ? h.jordstykke : (h?.jordstykke?.id_lokalId ?? null),
    }
  } catch {
    return base
  }
}

/** "Skovvej 12, 4000 Roskilde" -> { adresse: "Skovvej 12", postnr: "4000", by: "Roskilde" } */
export function splitTitle(titel: string) {
  const m = titel.match(/^(.*),\s*(\d{4})\s+(.+)$/)
  if (!m) return { adresse: titel, postnr: null, by: null }
  return { adresse: m[1].trim(), postnr: m[2], by: m[3].trim() }
}

export async function functionError(error: unknown): Promise<string> {
  // Supabase lægger serverfunktionens svar i error.context
  const ctx = (error as { context?: Response }).context
  if (ctx && typeof ctx.json === 'function') {
    try {
      const b = await ctx.json()
      if (b?.error) return isOldFunction(b) ? `${b.error} ${GAMMEL_FUNKTION}` : b.error
    } catch {
      /* ignorer */
    }
  }
  const msg = error instanceof Error ? error.message : String(error)
  if (/failed to send a request|not found|404/i.test(msg)) {
    return 'Serverfunktionen "bbr" er ikke lagt op i Supabase endnu. Se README, afsnittet om BBR.'
  }
  return msg
}
