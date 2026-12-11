import { db } from '../db'
import { saveCase } from '../cases'
import { saveBuilding, saveDamage, saveRoom } from '../damages'
import { tomRapport } from '../rapport'
import type { Case, CaseBuilding, CaseRoom, Damage } from '../types'
import { extractPages } from './extract'
import { IkkeEnRapport, parseRapport, type ImportResultat } from './parse'

export { IkkeEnRapport, type ImportResultat }

/**
 * Det fra den indlæste PDF, der ikke passer ind i sagens almindelige felter.
 * Gemmes i cases.rapport.importeret og bruges, når den visuelle rapport bygges.
 * Findes feltet, er sagen lavet ud fra en færdig rapport: teksterne må ikke rettes,
 * men der kan tages fotos til skaderne.
 */
export interface ImportInfo {
  fil: string
  indlaest: string
  gyldig_fra: string | null
  gyldig_til: string | null
  ejendom: ImportResultat['ejendom']
  fagperson: ImportResultat['fagperson']
  hustype: ImportResultat['hustype']
  opmaerksomhed: ImportResultat['opmaerksomhed']
  tag_levetid: ImportResultat['tag_levetid']
  bemaerkninger: ImportResultat['bemaerkninger']
  /** Data og materialer pr. bygning (case_buildings.id) */
  bygninger: Record<string, { data: { label: string; vaerdi: string }[]; materialer: { titel: string; tekst: string }[] }>
}

export const MAX_PDF_MB = 25

/** Læser PDF'en i browseren. Intet sendes til en server. */
export async function laesRapport(file: File): Promise<ImportResultat> {
  if (file.size > MAX_PDF_MB * 1024 * 1024) throw new IkkeEnRapport(`Filen er for stor (over ${MAX_PDF_MB} MB).`)
  if (!/pdf$/i.test(file.type) && !/\.pdf$/i.test(file.name)) throw new IkkeEnRapport('Vælg en PDF-fil.')
  // pdf.js er stort, så det hentes først, når der skal læses en rapport.
  const [pdfjs, worker] = await Promise.all([import('pdfjs-dist'), import('pdfjs-dist/build/pdf.worker.min.mjs?url')])
  pdfjs.GlobalWorkerOptions.workerSrc = worker.default
  const data = new Uint8Array(await file.arrayBuffer())
  let doc
  try {
    doc = await pdfjs.getDocument({ data, fontExtraProperties: true }).promise
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    throw new IkkeEnRapport(/password/i.test(msg) ? 'PDF\'en er beskyttet med adgangskode. Brug en udgave uden kode.' : 'Filen kunne ikke åbnes som PDF.')
  }
  try {
    const pages = await extractPages(pdfjs as never, doc as never)
    return parseRapport(pages)
  } finally {
    void doc.loadingTask?.destroy()
  }
}

/** Findes der allerede en sag med samme løbenummer? */
export async function findEksisterende(companyId: string, lobenummer: string | null) {
  if (!lobenummer) return undefined
  return db.cases.where('company_id').equals(companyId).filter((c) => c.lobenummer === lobenummer).first()
}

/** Opretter sagen med bygninger, rum og skader ud fra rapporten. Gemmes lokalt og synkroniseres bagefter. */
export async function opretSagFraRapport(r: ImportResultat, opts: { fil: string; companyId: string; userId: string | null }): Promise<Case> {
  const now = new Date().toISOString()
  const caseId = crypto.randomUUID()
  const kommuneBfe = r.ejendom.find((e) => /BFE/i.test(e.label))?.vaerdi.match(/^(\d{1,4})\s*-\s*(\d+)/)

  const buildings: CaseBuilding[] = r.bygninger.map((b, i) => ({
    id: crypto.randomUUID(),
    case_id: caseId,
    company_id: opts.companyId,
    sort: i + 1,
    litra: b.litra,
    navn: b.navn,
    bbr_bygning_id: null,
    created_at: now,
    updated_at: now,
  }))

  const rooms: CaseRoom[] = []
  const roomOf = new Map<string, CaseRoom>()
  for (const s of r.skader) {
    if (s.placering !== 'indvendig') continue
    const key = `${s.bygning}|${s.etage ?? ''}|${s.rum ?? ''}`
    if (roomOf.has(key)) continue
    const room: CaseRoom = {
      id: crypto.randomUUID(),
      case_id: caseId,
      company_id: opts.companyId,
      sort: rooms.length + 1,
      building_id: buildings[s.bygning].id,
      etage: s.etage ?? '',
      navn: s.rum ?? s.sted,
      created_at: now,
      updated_at: now,
    }
    rooms.push(room)
    roomOf.set(key, room)
  }

  const damages: Damage[] = r.skader.map((s, i) => ({
    id: crypto.randomUUID(),
    case_id: caseId,
    company_id: opts.companyId,
    sort: i + 1,
    building_id: buildings[s.bygning].id,
    placering: s.placering,
    bygningsdel: s.placering === 'udvendig' ? s.bygningsdel : null,
    room_id: s.placering === 'indvendig' ? roomOf.get(`${s.bygning}|${s.etage ?? ''}|${s.rum ?? ''}`)!.id : null,
    vurdering: s.vurdering ?? 'mulig',
    skade: s.skade,
    risiko: s.risiko,
    bemaerkning: s.bemaerkning,
    skadestekst_id: null,
    created_by: opts.userId,
    created_at: now,
    updated_at: now,
  }))

  const importeret: ImportInfo = {
    fil: opts.fil,
    indlaest: now,
    gyldig_fra: r.gyldig_fra,
    gyldig_til: r.gyldig_til,
    ejendom: r.ejendom,
    fagperson: r.fagperson,
    hustype: r.hustype,
    opmaerksomhed: r.opmaerksomhed,
    tag_levetid: r.tag_levetid,
    bemaerkninger: r.bemaerkninger,
    bygninger: Object.fromEntries(buildings.map((b, i) => [b.id, { data: r.bygninger[i].data, materialer: r.bygninger[i].materialer }])),
  }

  // Sagen får status "I gang": serveren tillader ikke ændringer på indberettede sager,
  // og der skal kunne tilføjes fotos. Den visuelle rapport viser den alligevel som indberettet.
  const c = await saveCase({
    id: caseId,
    company_id: opts.companyId,
    report_type: r.type,
    status: 'i_gang',
    lobenummer: r.lobenummer,
    inspection_date: r.besigtiget,
    owner_name: null,
    address_text: r.adresse,
    postnr: r.postnr,
    city: r.by,
    kommunekode: kommuneBfe ? kommuneBfe[1].padStart(4, '0') : null,
    bfe_nr: kommuneBfe ? kommuneBfe[2] : null,
    dar_adresse_id: null,
    house_type: null,
    rapport: { ...tomRapport(), importeret },
    assigned_to: opts.userId,
    created_by: opts.userId,
    created_at: now,
    updated_at: now,
  })
  // I rækkefølge, så serveren får bygningen før rummet og rummet før skaden.
  for (const b of buildings) await saveBuilding(b)
  for (const room of rooms) await saveRoom(room)
  for (const d of damages) await saveDamage(d)
  return c
}

/** Er sagen lavet ud fra en indlæst PDF? */
export function erImporteret(c: Pick<Case, 'rapport'> | null | undefined): boolean {
  return Boolean(c?.rapport?.importeret)
}
