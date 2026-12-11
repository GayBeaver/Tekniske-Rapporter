import { db } from './db'
import { supabase } from './supabase'
import { anvendelse, tag, ydervaeg } from './bbr'
import { damageNumbers, sortedBuildings, sortedRooms } from './damages'
import { findHustype, opmaerksomhedspunkter } from './hustyper'
import { loadPhoto, resizeImage } from './photos'
import { BEMAERKNING_TEKSTER, MATERIAL_KATEGORIER, materialTekst, medStandard } from './rapport'
import { gyldigTil } from './reportTexts'
import type { ImportInfo } from './pdfImport'
import { BYGNINGSDEL_LABEL, type Afgraensning, type BbrBygning, type Case, type CaseBuilding, type CaseRoom, type Company, type Damage, type DamagePhoto, type Profile } from './types'
import { sortBySlags } from '../visuel/Marker'
import { forsidePath, VISUEL_BUCKET, webPath, type VisuelIndstillinger, type VisuelSkade, type VisuelSnapshot } from '../visuel/types'

/**
 * Visuel tilstandsrapport: publicering fra sagen.
 * Kræver net. Data tages fra den lokale database (samme kilde som PDF-rapporten),
 * fotos skaleres ned til web og lægges i den private bucket 'visuel'.
 */

export interface PublicReport {
  id: string
  case_id: string
  company_id: string
  kode: string
  status: 'aktiv' | 'tilbagekaldt'
  indstillinger: VisuelIndstillinger
  snapshot: VisuelSnapshot
  publiceret_at: string
  udloeber: string | null
  visninger: number
  sidst_vist: string | null
}

/** Hvor længe et link virker efter (gen)publicering. */
export const GYLDIG_MAANEDER = 12

export function publicUrl(kode: string) {
  return `${window.location.origin}/r/${kode}`
}

/** 22 tegn (base64url), 128 bit tilfældighed. */
export function newKode() {
  const b = crypto.getRandomValues(new Uint8Array(16))
  return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

export async function fetchPublicReport(caseId: string): Promise<PublicReport | null> {
  const { data, error } = await supabase.from('public_reports').select('*').eq('case_id', caseId).maybeSingle()
  if (error) throw new Error(hint(error.message))
  return (data as PublicReport | null) ?? null
}

function hint(msg: string) {
  return /relation|schema cache|column|bucket/i.test(msg) ? `${msg}. Databasen mangler en opdatering: kør supabase/migrations/0008_visuel.sql i Supabase.` : msg
}

// ---------------------------------------------------------------- Data til rapporten

export interface CaseData {
  c: Case
  buildings: CaseBuilding[]
  rooms: CaseRoom[]
  damages: Damage[]
  photos: DamagePhoto[]
  fagperson: Profile | undefined
}

export async function loadCaseData(caseId: string): Promise<CaseData | null> {
  const c = await db.cases.get(caseId)
  if (!c) return null
  const [buildings, rooms, damages, photos, fagperson] = await Promise.all([
    db.case_buildings.where('case_id').equals(caseId).toArray(),
    db.case_rooms.where('case_id').equals(caseId).toArray(),
    db.damages.where('case_id').equals(caseId).toArray(),
    db.damage_photos.where('case_id').equals(caseId).toArray(),
    c.assigned_to ? db.profiles.get(c.assigned_to) : Promise.resolve(undefined),
  ])
  return { c, buildings: sortedBuildings(buildings), rooms: sortedRooms(rooms), damages, photos, fagperson }
}

const m2 = (n: number | null | undefined) => (n ? `${n} m²` : null)

function pairs(list: [string, string | number | null | undefined][]) {
  return list.filter(([, v]) => v !== null && v !== undefined && v !== '').map(([label, v]) => ({ label, vaerdi: String(v) }))
}

/** Bygger øjebliksbilledet. Ejernavn og sælgeroplysninger kommer ikke med. */
export function buildSnapshot(d: CaseData, company: Company, ind: VisuelIndstillinger): VisuelSnapshot {
  const { c, buildings, rooms, damages, photos, fagperson } = d
  const r = medStandard(c.rapport)
  const skjulte = new Set(ind.skjulte ?? [])
  const bbrById = new Map((c.bbr?.bygninger ?? []).map((b) => [b.id_lokalId, b]))
  const bbrOf = (b: CaseBuilding): BbrBygning | undefined => (b.bbr_bygning_id ? bbrById.get(b.bbr_bygning_id) : undefined)
  const main = buildings.map(bbrOf).find(Boolean) ?? c.bbr?.bygninger[0]
  const numbers = damageNumbers(buildings, rooms, damages)
  const roomById = new Map(rooms.map((x) => [x.id, x]))

  const skader: VisuelSkade[] = damages
    .filter((x) => numbers.has(x.id))
    .sort((a, b) => numbers.get(a.id)! - numbers.get(b.id)!)
    .map((x) => {
      const room = x.room_id ? roomById.get(x.room_id) : undefined
      const sted = x.placering === 'udvendig' ? (x.bygningsdel ? BYGNINGSDEL_LABEL[x.bygningsdel] : 'Udvendigt') : [room?.etage, room?.navn].filter(Boolean).join(' – ') || 'Indvendigt'
      return {
        id: x.id,
        nr: numbers.get(x.id)!,
        vurdering: x.vurdering,
        bygning_id: x.building_id,
        placering: x.placering,
        sted,
        skade: x.skade,
        risiko: x.risiko || null,
        bemaerkning: x.bemaerkning || null,
        fotos: sortBySlags(photos.filter((p) => p.damage_id === x.id && !skjulte.has(p.id)).sort((a, b) => a.sort - b.sort)).map((p) => ({
          id: p.id,
          tekst: p.tekst || null,
          slags: p.slags ?? null,
          markering: p.slags === 'oversigt' ? (p.markering ?? null) : null,
        })),
      }
    })

  const navn = (id: string | null) => buildings.find((b) => b.id === id)?.navn || 'Ejendommen'
  const linjer = (rows: Afgraensning[]) =>
    rows.filter((a) => a.tekst.trim() || a.del.trim()).map((a) => `${navn(a.building_id)}: ${[a.del.trim(), a.tekst.trim()].filter(Boolean).join(' – ')}`)
  const T = BEMAERKNING_TEKSTER
  const undtaget = r.undtaget.filter((u) => u.navn.trim() || u.tekst.trim()).map((u) => `${u.navn || 'Bygning'}: ${u.tekst}`)
  const termo = buildings.filter((b) => r.termoruder.includes(b.id)).map((b) => b.navn)
  const bemaerkninger = [
    { titel: T.undtaget.titel, linjer: undtaget.length ? undtaget : [T.undtaget.ingen] },
    { titel: T.ikke_besigtiget.titel, linjer: linjer(r.ikke_besigtiget).length ? linjer(r.ikke_besigtiget) : [T.ikke_besigtiget.ingen] },
    { titel: T.utilgaengelig.titel, linjer: linjer(r.utilgaengelig).length ? linjer(r.utilgaengelig) : [T.utilgaengelig.ingen] },
    ...(termo.length ? [{ titel: T.termoruder.titel, linjer: [T.termoruder.tekst, ...termo] }] : []),
    { titel: T.bbr.titel, linjer: linjer(r.bbr_afvigelser).length ? linjer(r.bbr_afvigelser) : [T.bbr.ingen] },
  ]

  const h = findHustype(c.house_type)
  const forside = ind.forside && (ind.forside === 'upload' || photos.some((p) => p.id === ind.forside && !skjulte.has(p.id))) ? ind.forside : null
  const firmaAdresse = [company.address, [company.postnr, company.city].filter(Boolean).join(' ')].filter(Boolean).join(', ') || null

  const snap: VisuelSnapshot = {
    v: 1,
    lavet: new Date().toISOString(),
    rapport: {
      type: c.report_type,
      indberettet: c.status === 'indberettet',
      lobenummer: c.lobenummer,
      besigtiget: c.inspection_date,
      gyldig_til: c.report_type === 'tilstandsrapport' ? gyldigTil(c.inspection_date) : null,
      adresse: c.address_text ?? '',
      postnr: c.postnr,
      by: c.city,
      hustype: c.house_type,
    },
    firma: { navn: company.name, cvr: company.cvr, adresse: firmaAdresse, telefon: company.phone, email: company.email },
    fagperson: fagperson ? { navn: fagperson.full_name || fagperson.email || '', telefon: fagperson.phone || company.phone, email: fagperson.email || company.email } : null,
    noegletal: pairs([
      ['Opført', main?.byg026Opfoerelsesaar],
      ['Om-/tilbygget', main?.byg027OmTilbygningsaar],
      ['Boligareal', m2(main?.byg039BygningensSamledeBoligAreal)],
      ['Bebygget areal', m2(main?.byg041BebyggetAreal)],
      ['Tag', main ? tag(main.byg033Tagdaekningsmateriale) : null],
      ['Ydervægge', main ? ydervaeg(main.byg032YdervaeggensMateriale) : null],
    ]),
    forside,
    bygninger: buildings.map((b) => {
      const bb = bbrOf(b)
      const m = r.materialer[b.id] ?? {}
      return {
        id: b.id,
        litra: b.litra,
        navn: b.navn || 'Bygning',
        data: pairs([
          ['Anvendelse', bb ? anvendelse(bb.byg021BygningensAnvendelse) : null],
          ['Opført', bb?.byg026Opfoerelsesaar],
          ['Boligareal', m2(bb?.byg039BygningensSamledeBoligAreal)],
          ['Samlet areal', m2(bb?.byg038SamletBygningsareal)],
        ]),
        materialer: MATERIAL_KATEGORIER.map((k) => ({ titel: k.titel, tekst: m[k.id]?.ingen ? '' : (materialTekst(k, m[k.id]) ?? '') })).filter((x) => x.tekst),
      }
    }),
    skader,
    hustype: h ? { navn: h.navn, kendetegn: h.kendetegn } : null,
    opmaerksomhed: opmaerksomhedspunkter(r, main?.byg026Opfoerelsesaar ?? null),
    tag_levetid: r.tag_levetid.filter((t) => t.type).map((t) => ({ del: t.del, type: t.type, etableret: t.etableret, levetid: t.levetid })),
    bemaerkninger,
  }
  return r.importeret ? medImport(snap, r.importeret, buildings) : snap
}

/**
 * Sagen er lavet ud fra en færdig rapport (PDF). Det, der ikke ligger i sagens egne felter
 * (nøgletal, materialer, bemærkninger, hustype osv.), tages fra det, der blev læst i PDF'en.
 */
function medImport(snap: VisuelSnapshot, imp: ImportInfo, buildings: CaseBuilding[]): VisuelSnapshot {
  const ej = (re: RegExp) => imp.ejendom.find((e) => re.test(e.label))?.vaerdi ?? null
  const forste = buildings[0] ? imp.bygninger[buildings[0].id] : undefined
  const fra = (label: string) => forste?.data.find((d) => d.label === label)?.vaerdi ?? null
  const fp = imp.fagperson
  return {
    ...snap,
    kilde: 'pdf',
    rapport: {
      ...snap.rapport,
      indberettet: true,
      gyldig_til: snap.rapport.type === 'tilstandsrapport' ? imp.gyldig_til : null,
      hustype: ej(/^Ejendomstype/),
    },
    firma: fp.firma ? { navn: fp.firma, cvr: snap.firma.navn === fp.firma ? snap.firma.cvr : null, adresse: fp.adresse, telefon: fp.telefon, email: fp.email } : snap.firma,
    fagperson: fp.navn ? { navn: fp.navn, telefon: fp.telefon, email: fp.email } : snap.fagperson,
    noegletal: pairs([
      ['Opført', ej(/^Byggeår/)],
      ['Bebygget areal', fra('Bebygget areal')],
      ['Boligareal', fra('Boligareal')],
      ['Kælder', fra('Kælder')],
    ]),
    bygninger: snap.bygninger.map((b) => ({ ...b, data: imp.bygninger[b.id]?.data ?? [], materialer: imp.bygninger[b.id]?.materialer ?? [] })),
    hustype: imp.hustype,
    opmaerksomhed: imp.opmaerksomhed,
    tag_levetid: imp.tag_levetid,
    bemaerkninger: imp.bemaerkninger,
  }
}

// ---------------------------------------------------------------- Publicering

async function upload(path: string, blob: Blob) {
  const { error } = await supabase.storage.from(VISUEL_BUCKET).upload(path, blob, { upsert: true, contentType: 'image/jpeg' })
  if (error) throw new Error(hint(`Kunne ikke sende foto: ${error.message}`))
}

/** Eget forsidefoto (fx taget med kameraet). */
export async function uploadForside(companyId: string, caseId: string, file: Blob) {
  await upload(forsidePath(companyId, caseId), await resizeImage(file, 1600, 0.8))
}

export interface PublishProgress {
  done: number
  total: number
}

/**
 * Publicér eller opdatér den visuelle rapport. Linket (koden) beholdes ved opdatering,
 * så det, der allerede er sendt til mægler og købere, stadig virker.
 */
export async function publish(
  caseId: string,
  company: Company,
  ind: VisuelIndstillinger,
  existing: PublicReport | null,
  onProgress: (p: PublishProgress) => void,
): Promise<PublicReport> {
  if (!navigator.onLine) throw new Error('Der skal være net for at publicere.')
  const d = await loadCaseData(caseId)
  if (!d) throw new Error('Sagen findes ikke på denne enhed.')
  const snapshot = buildSnapshot(d, company, ind)

  // Web-udgaver af de fotos, der vises. Fotos ændres ikke efter de er taget, så de sendes kun én gang.
  const sendt = new Set(ind.sendt ?? [])
  const vis = d.photos.filter((p) => snapshot.skader.some((s) => s.fotos.some((f) => f.id === p.id)))
  const mangler = vis.filter((p) => !sendt.has(p.id))
  let done = 0
  onProgress({ done, total: mangler.length })
  const fejl: string[] = []
  for (const p of mangler) {
    const blob = await loadPhoto(p.id, p.storage_path)
    if (!blob) {
      fejl.push(p.id)
    } else {
      await upload(webPath(company.id, caseId, p.id, 'w'), await resizeImage(blob, 1600, 0.8))
      await upload(webPath(company.id, caseId, p.id, 't'), await resizeImage(blob, 480, 0.75))
      sendt.add(p.id)
    }
    onProgress({ done: ++done, total: mangler.length })
  }
  if (fejl.length) {
    throw new Error(`${fejl.length} foto${fejl.length > 1 ? 's' : ''} kunne ikke hentes. Vent til synkroniseringen er færdig, og prøv igen.`)
  }

  const now = new Date()
  const udloeber = new Date(now)
  udloeber.setMonth(udloeber.getMonth() + GYLDIG_MAANEDER)
  const row = {
    case_id: caseId,
    company_id: company.id,
    status: 'aktiv' as const,
    indstillinger: { ...ind, sendt: [...sendt] },
    snapshot,
    publiceret_at: now.toISOString(),
    udloeber: udloeber.toISOString(),
  }
  const res = existing
    ? await supabase.from('public_reports').update(row).eq('id', existing.id).select('*').single()
    : await supabase.from('public_reports').insert({ ...row, kode: newKode() }).select('*').single()
  if (res.error) throw new Error(hint(res.error.message))
  return res.data as PublicReport
}

export async function setStatus(r: PublicReport, status: PublicReport['status']) {
  const res = await supabase.from('public_reports').update({ status }).eq('id', r.id).select('*').single()
  if (res.error) throw new Error(hint(res.error.message))
  return res.data as PublicReport
}

/** Nyt link: det gamle holder op med at virke med det samme. */
export async function newLink(r: PublicReport) {
  const res = await supabase.from('public_reports').update({ kode: newKode(), status: 'aktiv' }).eq('id', r.id).select('*').single()
  if (res.error) throw new Error(hint(res.error.message))
  return res.data as PublicReport
}
