import { supabase } from './supabase'
import { functionError, GAMMEL_FUNKTION, isOldFunction } from './address'
import type { BbrBygning, BbrData } from './types'

export async function fetchBbr(husnummerId: string): Promise<BbrData> {
  const { data, error } = await supabase.functions.invoke('bbr', { body: { husnummerId } })
  if (error) throw new Error(await functionError(error))
  if (data?.error) throw new Error(data.error)
  const bbr = data as BbrData
  if (isOldFunction(data)) bbr.advarsel = [bbr.advarsel, GAMMEL_FUNKTION].filter(Boolean).join(' ')
  return bbr
}

/** Bygningerne sorteret med den største først og litra A, B, C … som i tilstandsrapporten. */
export function withLitra(bygninger: BbrBygning[]) {
  return [...bygninger]
    .sort((a, b) => (b.byg038SamletBygningsareal ?? 0) - (a.byg038SamletBygningsareal ?? 0))
    .map((b, i) => ({ ...b, litra: String.fromCharCode(65 + (i % 26)) }))
}

// Kodelister fra BBR (de mest almindelige). Ukendte koder vises som "kode 123".
const ANVENDELSE: Record<string, string> = {
  '110': 'Stuehus til landbrugsejendom',
  '120': 'Fritliggende enfamiliehus',
  '121': 'Sammenbygget enfamiliehus',
  '122': 'Fritliggende enfamiliehus i tæt-lav bebyggelse',
  '130': 'Række-, kæde- eller dobbelthus',
  '131': 'Række-, kæde- og klyngehus',
  '132': 'Dobbelthus',
  '140': 'Etagebolig',
  '150': 'Kollegium',
  '160': 'Boligbygning til døgninstitution',
  '185': 'Anneks i tilknytning til helårsbolig',
  '190': 'Anden bygning til helårsbeboelse',
  '210': 'Erhvervsmæssig produktion, landbrug m.m.',
  '211': 'Stald til svin',
  '212': 'Stald til kvæg, får mv.',
  '213': 'Stald til fjerkræ',
  '214': 'Minkhal',
  '215': 'Væksthus',
  '216': 'Lade til foder, afgrøder mv.',
  '217': 'Maskinhus, garage mv. (landbrug)',
  '218': 'Lade til halm, hø mv.',
  '219': 'Anden bygning til landbrug mv.',
  '510': 'Sommerhus',
  '520': 'Feriecenter, campingplads mv.',
  '585': 'Anneks i tilknytning til fritids- og sommerhus',
  '590': 'Anden bygning til fritidsformål',
  '910': 'Garage',
  '920': 'Carport',
  '930': 'Udhus',
  '940': 'Drivhus',
  '950': 'Fritliggende overdækning',
  '960': 'Fritliggende udestue',
  '970': 'Tiloversbleven landbrugsbygning',
  '990': 'Faldefærdig bygning',
  '999': 'Ukendt bygning',
}

const TAG: Record<string, string> = {
  '1': 'Built-up',
  '2': 'Tagpap (med lille hældning)',
  '3': 'Fibercement, evt. med asbest',
  '4': 'Cementsten',
  '5': 'Tegl',
  '6': 'Metal',
  '7': 'Stråtag',
  '10': 'Fibercement (asbestfri)',
  '11': 'PVC',
  '12': 'Glas',
  '20': 'Grønne tage',
  '80': 'Ingen',
  '90': 'Andet materiale',
}

const YDERVAEG: Record<string, string> = {
  '1': 'Mursten',
  '2': 'Letbeton',
  '3': 'Fibercement, evt. med asbest',
  '4': 'Bindingsværk',
  '5': 'Træ',
  '6': 'Betonelementer',
  '8': 'Metal',
  '10': 'Fibercement (asbestfri)',
  '11': 'PVC',
  '12': 'Glas',
  '80': 'Ingen',
  '90': 'Andet materiale',
}

const label = (list: Record<string, string>, code: unknown) =>
  code == null || code === '' ? '' : (list[String(code)] ?? `kode ${code}`)

export const anvendelse = (c: unknown) => label(ANVENDELSE, c)
export const tag = (c: unknown) => label(TAG, c)
export const ydervaeg = (c: unknown) => label(YDERVAEG, c)
