import { supabase } from './supabase'
import { functionError, GAMMEL_FUNKTION, isOldFunction } from './address'
import { RET_FELTER, type BbrBygning, type BbrData, type RetFelt } from './types'

export async function fetchBbr(husnummerId: string): Promise<BbrData> {
  const { data, error } = await supabase.functions.invoke('bbr', { body: { husnummerId } })
  if (error) throw new Error(await functionError(error))
  if (data?.error) throw new Error(data.error)
  const bbr = data as BbrData
  if (isOldFunction(data)) bbr.advarsel = [bbr.advarsel, GAMMEL_FUNKTION].filter(Boolean).join(' ')
  return bbr
}

/** Arealet fra BBR, også hvis fagpersonen har rettet det, så litra ikke skifter, når arealet rettes. */
function sorteringsAreal(b: BbrBygning) {
  if (b.egen) return -1 // egne bygninger kommer sidst
  const fra = b.fra_bbr && 'byg038SamletBygningsareal' in b.fra_bbr ? b.fra_bbr.byg038SamletBygningsareal : b.byg038SamletBygningsareal
  return fra ?? 0
}

/** Bygningerne sorteret med den største først og litra A, B, C … som i tilstandsrapporten. */
export function withLitra(bygninger: BbrBygning[]) {
  return [...bygninger]
    .sort((a, b) => sorteringsAreal(b) - sorteringsAreal(a))
    .map((b, i) => ({ ...b, litra: String.fromCharCode(65 + (i % 26)) }))
}

/** Navnet på bygningen: anvendelsen fra BBR, eller det navn fagpersonen har givet en egen bygning. */
export function bygningsnavn(b: BbrBygning) {
  return b.egen ? b.navn || 'Bygning' : anvendelse(b.byg021BygningensAnvendelse) || 'Bygning'
}

/** Ret et felt (fx areal eller opførelsesår). BBR's værdi gemmes, så den kan vises og hentes tilbage. */
export function retBygning(b: BbrBygning, felt: RetFelt, v: number | null): BbrBygning {
  const fra = { ...(b.fra_bbr ?? {}) }
  if (!b.egen && !(felt in fra)) fra[felt] = b[felt] ?? null
  if (felt in fra && (fra[felt] ?? null) === v) delete fra[felt]
  return { ...b, [felt]: v, fra_bbr: Object.keys(fra).length ? fra : undefined }
}

/** Er feltet rettet i forhold til BBR? */
export function erRettet(b: BbrBygning, felt: RetFelt) {
  return Boolean(b.fra_bbr && felt in b.fra_bbr)
}

/** En bygning, der mangler i BBR (fx en carport), så den kan få areal og opførelsesår. */
export function nyEgenBygning(navn: string): BbrBygning {
  return { id_lokalId: `egen-${crypto.randomUUID()}`, egen: true, navn }
}

/**
 * Nye BBR-data, hvor fagpersonens rettelser og egne bygninger fra de gamle data beholdes.
 * Rettede felter beholder den rettede værdi, mens BBR's nye værdi gemmes som "fra BBR".
 */
export function fletBbr(ny: BbrData, gammel: BbrData | null | undefined): BbrData {
  if (!gammel) return ny
  const gamle = new Map(gammel.bygninger.map((b) => [b.id_lokalId, b]))
  const bygninger = ny.bygninger.map((nb) => {
    const ob = gamle.get(nb.id_lokalId)
    if (!ob?.fra_bbr) return nb
    let out: BbrBygning = { ...nb }
    for (const felt of RET_FELTER) {
      if (felt in ob.fra_bbr) out = retBygning({ ...out, fra_bbr: out.fra_bbr }, felt, ob[felt] ?? null)
    }
    return out
  })
  const egne = gammel.bygninger.filter((b) => b.egen)
  return { ...ny, bygninger: [...bygninger, ...egne] }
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

const VARME: Record<string, string> = {
  '1': 'Fjernvarme/blokvarme',
  '2': 'Centralvarme med én fyringsenhed',
  '3': 'Ovn til fast og flydende brændsel',
  '5': 'Varmepumpe',
  '6': 'Centralvarme med to fyringsenheder',
  '7': 'Elvarme',
  '8': 'Gasradiator',
  '9': 'Ingen varmeinstallation',
  '99': 'Blandet',
}

const OPVARMNINGSMIDDEL: Record<string, string> = {
  '1': 'Elektricitet',
  '2': 'Gasværksgas',
  '3': 'Flydende brændsel (olie)',
  '4': 'Fast brændsel',
  '6': 'Halm',
  '7': 'Naturgas',
  '9': 'Andet',
}

const VAND: Record<string, string> = {
  '1': 'Alment vandforsyningsanlæg',
  '2': 'Privat, alment vandforsyningsanlæg',
  '3': 'Enkeltindvindingsanlæg (egen boring)',
  '4': 'Brønd',
  '6': 'Ikke alment vandforsyningsanlæg',
  '7': 'Blandet vandforsyning',
  '9': 'Ingen vandforsyning',
}

const AFLOEB: Record<string, string> = {
  '1': 'Afløb til kloaksystem',
  '2': 'Afløb til samletank',
  '9': 'Ingen afløbsforhold',
}

const label = (list: Record<string, string>, code: unknown) =>
  code == null || code === '' ? '' : (list[String(code)] ?? `kode ${code}`)

export const anvendelse = (c: unknown) => label(ANVENDELSE, c)
export const tag = (c: unknown) => label(TAG, c)
export const ydervaeg = (c: unknown) => label(YDERVAEG, c)
export const varme = (c: unknown) => label(VARME, c)
export const opvarmningsmiddel = (c: unknown) => label(OPVARMNINGSMIDDEL, c)
export const vandforsyning = (c: unknown) => label(VAND, c)
export const afloeb = (c: unknown) => label(AFLOEB, c)
