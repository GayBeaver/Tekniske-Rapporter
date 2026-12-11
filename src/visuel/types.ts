import type { ReportType, Vurdering } from '../lib/types'
import type { FotoSlags, Markering } from './Marker'

/**
 * Den visuelle rapport, som den gemmes i public_reports.snapshot ved publicering.
 * Indeholder kun det, køberen må se: ingen ejernavn, sælgeroplysninger eller underskrift.
 * Fotos står kun som id; Edge Function "visuel" lægger kortlivede links til dem ved.
 * Hæv `v`, hvis formatet ændres, så køberens side kan vise gamle rapporter.
 */
export interface VisuelSnapshot {
  v: 1
  lavet: string
  rapport: {
    type: ReportType
    indberettet: boolean
    lobenummer: string | null
    besigtiget: string | null
    gyldig_til: string | null
    adresse: string
    postnr: string | null
    by: string | null
    hustype: string | null
  }
  firma: { navn: string; cvr: string | null; adresse: string | null; telefon: string | null; email: string | null }
  fagperson: { navn: string; telefon: string | null; email: string | null } | null
  noegletal: { label: string; vaerdi: string }[]
  /** 'upload' = eget forsidefoto, ellers id på et skadefoto, null = intet */
  forside: string | null
  bygninger: VisuelBygning[]
  skader: VisuelSkade[]
  hustype: { navn: string; kendetegn: string[] } | null
  opmaerksomhed: { titel: string; tekst: string }[]
  tag_levetid: { del: string; type: string; etableret: number | null; levetid: number | null }[]
  bemaerkninger: { titel: string; linjer: string[] }[]
  /** 'pdf' = lavet ud fra en færdig rapport, som er indlæst i appen. Nøgletallene kommer så fra rapporten, ikke fra BBR. */
  kilde?: 'pdf'
}

export interface VisuelBygning {
  id: string
  litra: string | null
  navn: string
  data: { label: string; vaerdi: string }[]
  materialer: { titel: string; tekst: string }[]
}

export interface VisuelSkade {
  id: string
  nr: number
  vurdering: Vurdering
  bygning_id: string
  placering: 'udvendig' | 'indvendig'
  /** Fx "Tag" eller "Stueplan – Badeværelse" */
  sted: string
  skade: string
  risiko: string | null
  bemaerkning: string | null
  /** Oversigtsfotos først, så nærfotos */
  fotos: { id: string; tekst: string | null; slags: FotoSlags | null; markering: Markering | null }[]
}

/** Svaret fra Edge Function "visuel". */
export interface VisuelSvar {
  snapshot: VisuelSnapshot
  /** foto-id → signerede links. 'forside' er forsidefotoet. */
  fotos: Record<string, { stor: string; lille: string }>
  udloeber: string | null
}

export interface VisuelIndstillinger {
  forside?: string | null
  skjulte?: string[]
  /** Fotos, hvis web-udgaver allerede ligger i bucket 'visuel' */
  sendt?: string[]
}

export const VISUEL_BUCKET = 'visuel'
export const webPath = (companyId: string, caseId: string, photoId: string, size: 'w' | 't') => `${companyId}/${caseId}/${size}/${photoId}.jpg`
export const forsidePath = (companyId: string, caseId: string) => `${companyId}/${caseId}/forside.jpg`
