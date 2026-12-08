import type { SaelgerData } from './types'

/**
 * Spørgeskemaet til sælgeroplysninger, som i Husweb (tilstandsrapport version 10.0).
 * Spørgsmål med `hvis` vises kun, når et andet spørgsmål har et bestemt svar, og numrene (fx 4.6)
 * tælles kun for de spørgsmål, der vises. Derfor kan nummereringen variere fra sag til sag, som i Husweb.
 */

export type SpType = 'janej' | 'valg' | 'tal' | 'tekst'

export interface Spoergsmaal {
  id: string
  tekst: string
  type: SpType
  valg?: string[]
  /** Vis kun når et andet spørgsmål har dette svar */
  hvis?: { id: string; svar: string }
  /** Uddybning, der vises ved dette svar (standard: Ja) */
  uddyb?: { tekst: string; hint?: string[]; ved?: string }
}

export interface Afsnit {
  titel: string
  spoergsmaal: Spoergsmaal[]
}

const VI_VIL_GERNE_VIDE = 'Vi vil gerne vide:'

export const SAELGER_AFSNIT: Afsnit[] = [
  {
    titel: 'Oplysninger om bestilling af tilstandsrapporten',
    spoergsmaal: [
      {
        id: 'fandt',
        tekst: 'Hvordan fandt du den bygningssagkyndige?',
        type: 'valg',
        valg: [
          'På en liste over bygningssagkyndige udleveret af min ejendomsmægler',
          'Min ejendomsmægler bad et forsikringsselskab om at finde en',
          'Jeg kender den bygningssagkyndige i forvejen',
          'Ved hjælp af familie, venner eller bekendte',
          'På internettet, i aviser eller andre medier mv.',
          'På anden vis',
        ],
      },
      {
        id: 'maegler',
        tekst: 'Har du en ejendomsmægler til at hjælpe med salget af din ejendom?',
        type: 'janej',
        uddyb: { tekst: 'Firmanavn, lokal afdeling og adresse' },
      },
    ],
  },
  {
    titel: 'Generelle oplysninger',
    spoergsmaal: [
      { id: 'ejet_aar', tekst: 'Hvor mange år har du ejet ejendommen?', type: 'tal' },
      { id: 'boet', tekst: 'I hvilken periode har du boet på ejendommen?', type: 'tekst' },
    ],
  },
  {
    titel: 'Udførte byggearbejder på ejendommen',
    spoergsmaal: [
      {
        id: 'tilbyg',
        tekst: 'Har du kendskab til, at der er udført tilbygninger med boligformål?',
        type: 'janej',
        uddyb: { tekst: 'Beskriv hvilke tilbygninger der er opført, byggeåret, og om det er udført som selvbyg.' },
      },
      {
        id: 'ombyg',
        tekst: 'Har du kendskab til, at der er udført ombygninger af eksisterende bolig?',
        type: 'janej',
        uddyb: { tekst: 'Beskriv hvilke ombygninger der er blevet udført, byggeåret og om det er selvbyg.' },
      },
      {
        id: 'renov',
        tekst: 'Har du kendskab til, at der er udført større renoveringer i eller af boligen?',
        type: 'janej',
        uddyb: { tekst: 'Beskriv hvilke renoveringer der er blevet udført, byggeåret for disse og om det er selvbyg.' },
      },
      {
        id: 'andre_byg',
        tekst: 'Har du kendskab til, at der er opført andre bygninger?',
        type: 'janej',
        uddyb: { tekst: 'Beskriv hvilke bygninger der er blevet opført, byggeåret og om det er selvbyg.' },
      },
    ],
  },
  {
    titel: 'Tage',
    spoergsmaal: [
      {
        id: 'tag_utaet',
        tekst: 'Har du kendskab til, at det nuværende tag er eller har været utæt?',
        type: 'janej',
        uddyb: {
          tekst: VI_VIL_GERNE_VIDE,
          hint: ['Hvor taget er eller har været utæt', 'Hvad der er eller har været utæt', 'Er skaden udbedret', 'Hvornår det er udbedret', 'Er det udført som selvbyg'],
        },
      },
      {
        id: 'tag_rep',
        tekst: 'Har du kendskab til, at taget (tagkonstruktionen) er blevet repareret efter fugt-, råd-, svampe- eller insektskader?',
        type: 'janej',
        uddyb: {
          tekst: VI_VIL_GERNE_VIDE,
          hint: ['Hvor på taget der er eller har været skader', 'Hvilke skader', 'Er skaden udbedret', 'Hvornår det er udbedret', 'Er det udbedret som selvbyg'],
        },
      },
      { id: 'tagrum', tekst: 'Er huset med tagrum (loftsrum)?', type: 'janej' },
      {
        id: 'tagrum_adgang',
        tekst: 'Er der adgang til tagrummet (loftrummet)?',
        type: 'janej',
        hvis: { id: 'tagrum', svar: 'Ja' },
        uddyb: { tekst: 'Hvor i huset er adgangen placeret?' },
      },
      { id: 'skunk', tekst: 'Er huset med skunkrum?', type: 'janej' },
      {
        id: 'skunk_adgang',
        tekst: 'Er der adgang til skunkrummet?',
        type: 'janej',
        hvis: { id: 'skunk', svar: 'Ja' },
        uddyb: { tekst: 'Hvor i huset er adgangen placeret?' },
      },
      { id: 'skorsten', tekst: 'Er der skorsten på huset?', type: 'janej' },
      {
        id: 'skorsten_skade',
        tekst: 'Har du kendskab til, at der er eller har været skader på skorstenen?',
        type: 'janej',
        hvis: { id: 'skorsten', svar: 'Ja' },
        uddyb: { tekst: 'Hvilke skader?' },
      },
      {
        id: 'skorsten_fejer',
        tekst: 'Har du kendskab til, at der har været bemærkninger fra skorstensfejer?',
        type: 'janej',
        hvis: { id: 'skorsten', svar: 'Ja' },
        uddyb: { tekst: 'Hvilke bemærkninger?' },
      },
    ],
  },
  {
    titel: 'Ydermur',
    spoergsmaal: [
      {
        id: 'yder_revner',
        tekst: 'Har du kendskab til, at der er eller har været revner i ydermur?',
        type: 'janej',
        uddyb: { tekst: 'Beskriv placeringen af revner' },
      },
      {
        id: 'yder_fugt',
        tekst: 'Har du kendskab til, at der er eller har været fugtproblemer på ydermurene?',
        type: 'janej',
        uddyb: {
          tekst: VI_VIL_GERNE_VIDE,
          hint: ['Hvor der har været fugtproblemer', 'Hvornår der har været fugtproblemer', 'Er der stadig fugtproblemer', 'Er fugtproblemerne udbedret'],
        },
      },
      {
        id: 'yder_rep',
        tekst: 'Har du kendskab til, at ydermur er blevet repareret efter fugt-, råd-, svampe- eller insektskader?',
        type: 'janej',
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['Hvor har der været skader', 'Hvilke skader har der været?', 'Hvornår er det blevet repareret'] },
      },
    ],
  },
  {
    titel: 'Indervægge/skillevægge',
    spoergsmaal: [
      {
        id: 'inder_revner',
        tekst: 'Har du kendskab til, at der er eller har været revner i indervægge/skillevægge?',
        type: 'janej',
        uddyb: { tekst: 'Beskriv placeringen af revner' },
      },
      {
        id: 'inder_fugt',
        tekst: 'Har du kendskab til, at der er eller har været fugtproblemer på indervægge/skillevægge?',
        type: 'janej',
        uddyb: {
          tekst: VI_VIL_GERNE_VIDE,
          hint: ['Hvor der har været fugtproblemer', 'Hvornår der har været fugtproblemer', 'Er der stadig fugtproblemer', 'Er fugtproblemerne udbedret'],
        },
      },
      {
        id: 'inder_rep',
        tekst: 'Har du kendskab til, at indervægge/skillevægge er blevet repareret efter fugt-, råd-, svampe- eller insektskader?',
        type: 'janej',
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['Hvor har der været skader', 'Hvilke skader har der været?', 'Hvornår er det blevet repareret'] },
      },
    ],
  },
  {
    titel: 'Fundamenter/sokler',
    spoergsmaal: [
      {
        id: 'fund_revner',
        tekst: 'Har du kendskab til, at der er eller har været revner i fundamenter/sokler?',
        type: 'janej',
        uddyb: {
          tekst: VI_VIL_GERNE_VIDE,
          hint: ['Hvor er eller har der været revner', 'Er skaden udbedret', 'Hvornår det er udbedret', 'Er det udbedret som selvbyg'],
        },
      },
      {
        id: 'efterfunderet',
        tekst: 'Har du kendskab til, at huset er efterfunderet, understøbt eller piloteret efter opførelsen?',
        type: 'janej',
        uddyb: { tekst: 'Hvor og hvornår?' },
      },
      { id: 'geoteknisk', tekst: 'Har du kendskab til, at der er udarbejdet geoteknisk rapport?', type: 'janej' },
    ],
  },
  {
    titel: 'Kælder/krybekælder',
    spoergsmaal: [
      { id: 'kaelder', tekst: 'Er der kælder?', type: 'janej' },
      {
        id: 'kaelder_vand',
        tekst: 'Har du kendskab til, at der er trukket vand (ikke kun fugt) ind i kælderen?',
        type: 'janej',
        hvis: { id: 'kaelder', svar: 'Ja' },
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['Hvor der er trukket vand ind', 'Hvornår der er trukket vand ind'] },
      },
      {
        id: 'kaelder_rep',
        tekst: 'Har du kendskab til, at kælderen er blevet repareret efter fugt-, råd-, svampe- eller insektskader?',
        type: 'janej',
        hvis: { id: 'kaelder', svar: 'Ja' },
        uddyb: { tekst: 'Hvor, hvilke skader og hvornår?' },
      },
      {
        id: 'kaelder_draen',
        tekst: 'Har du kendskab til at, der er dræn, helt eller delvist, langs ydersiden af kælderens vægge?',
        type: 'janej',
        hvis: { id: 'kaelder', svar: 'Ja' },
      },
      {
        id: 'grundvandspumpe',
        tekst: 'Har du kendskab til, at der er en grundvandspumpe?',
        type: 'janej',
        hvis: { id: 'kaelder', svar: 'Ja' },
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['Hvor er pumpen placeret', 'Virker pumpen'] },
      },
      { id: 'kryb', tekst: 'Er der krybekælder?', type: 'janej', uddyb: { tekst: 'Hvor i huset er adgangen placeret?' } },
      {
        id: 'kryb_vand',
        tekst: 'Har du kendskab til at der har trukket vand (ikke kun fugt) ind i krybekælderen?',
        type: 'janej',
        hvis: { id: 'kryb', svar: 'Ja' },
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['Hvor der er trukket vand ind', 'Hvornår der er trukket vand ind'] },
      },
      {
        id: 'kryb_rep',
        tekst: 'Har du kendskab til at krybekælderen er blevet repareret efter fugt-, råd-, svampe- eller insektskader?',
        type: 'janej',
        hvis: { id: 'kryb', svar: 'Ja' },
        uddyb: { tekst: 'Hvor, hvilke skader og hvornår?' },
      },
      {
        id: 'kryb_draen',
        tekst: 'Har du kendskab til at der er dræn, helt eller delvist, langs ydersiden af krybekælderens vægge?',
        type: 'janej',
        hvis: { id: 'kryb', svar: 'Ja' },
      },
    ],
  },
  {
    titel: 'Gulve',
    spoergsmaal: [
      {
        id: 'gulv_rep',
        tekst: 'Har du kendskab til, at gulve er blevet repareret efter fugt-, råd-, svampe- eller insektskader?',
        type: 'janej',
        uddyb: {
          tekst: VI_VIL_GERNE_VIDE,
          hint: ['I hvilke rum er eller har der været skader', 'Hvilken type skade', 'Er skaden udbedret og hvornår', 'Er det udbedret som selvbyg'],
        },
      },
      {
        id: 'gulv_skader',
        tekst: 'Har du kendskab til, at der er eller har været øvrige skader på gulve?',
        type: 'janej',
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['I hvilke rum er skaderne', 'Hvilke type skader'] },
      },
    ],
  },
  {
    titel: 'Vinduer og døre',
    spoergsmaal: [
      {
        id: 'termoruder',
        tekst: 'Har du kendskab til, at der er punkterede termoruder, energiruder osv.?',
        type: 'janej',
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['Hvor de punkterede ruder er placeret?'] },
      },
    ],
  },
  {
    titel: 'Lofter/etageadskillelser',
    spoergsmaal: [
      {
        id: 'etage_rep',
        tekst: 'Har du kendskab til, at etageadskillelsen, herunder træværk, bjælker, gulve osv., er blevet repareret efter fugt-, råd-, svampe- eller insektskader?',
        type: 'janej',
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['Hvad der har været beskadiget', 'Hvor er skaden', 'Er skaden udbedret som selvbyg'] },
      },
      {
        id: 'nedhaengt',
        tekst: 'Har du kendskab til, at der er udført nedhængte, forsænkede eller nedsænkede lofter?',
        type: 'janej',
        uddyb: { tekst: 'I hvilke rum?' },
      },
    ],
  },
  {
    titel: 'Vådrum',
    spoergsmaal: [
      {
        id: 'fliser',
        tekst: 'Har du kendskab til, at der er løse eller revnede fliser på gulv eller vægge?',
        type: 'janej',
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['I hvilke rum', 'Hvor i rummet'] },
      },
    ],
  },
  {
    titel: 'VVS',
    spoergsmaal: [
      {
        id: 'varmekilde',
        tekst: 'Hvilken hovedvarmekilde er der i ejendommen?',
        type: 'valg',
        valg: ['Fjernvarme', 'Gasfyr', 'Oliefyr', 'Luft/vand varmepumpe', 'Jordvarme', 'Elvarme', 'Biokedel', 'Træpillefyr', 'Andet'],
      },
      {
        id: 'vand_paafyld',
        tekst: 'Fyldes der vand på varmeanlægget mere end en gang årligt?',
        type: 'janej',
        uddyb: { tekst: 'Hvor mange gange årligt?' },
      },
      {
        id: 'roerskader',
        tekst: 'Har du kendskab til, at der er eller har været rørskader (utætte rør) i gulve eller vægge?',
        type: 'janej',
        uddyb: {
          tekst: VI_VIL_GERNE_VIDE,
          hint: ['I hvilke rum er rørene placeret og hvor i rummet', 'Er skaden udbedret og hvornår', 'Er skaden udbedret som selvbyg'],
        },
      },
      {
        id: 'kloak',
        tekst: 'Har du kendskab til, at der indenfor de sidste 5 år har været behov for at rense kloakerne, fx ved hjælp af slamsuger?',
        type: 'janej',
        uddyb: { tekst: VI_VIL_GERNE_VIDE, hint: ['Hvor mange gange', 'Hvornår er kloakerne sidst renset', 'Hvad var årsagen til rensningen'] },
      },
      {
        id: 'varme_virker',
        tekst: 'Har du kendskab til, at der er varmeinstallationer eller termostatventiler, som ikke virker?',
        type: 'janej',
        uddyb: { tekst: 'Hvor?' },
      },
      {
        id: 'vvs_autorisation',
        tekst: 'Har du kendskab til, at dele af VVS-installationen, er udført uden autorisation?',
        type: 'janej',
        uddyb: { tekst: 'Hvilke dele?' },
      },
    ],
  },
  {
    titel: 'Rotter og asbest',
    spoergsmaal: [
      {
        id: 'asbest',
        tekst: 'Har du kendskab til, at der er brugt asbestholdige materialer i huset?',
        type: 'janej',
        uddyb: { tekst: 'Hvilke materialer drejer det sig om? Og hvor er de anvendt?' },
      },
      {
        id: 'rotter',
        tekst: 'Har du kendskab til, at der har været eller er rotter på ejendommen?',
        type: 'janej',
        uddyb: { tekst: 'Hvornår og hvor?' },
      },
      { id: 'rotter_anmeldt', tekst: 'Har du anmeldt det til kommunen?', type: 'janej', hvis: { id: 'rotter', svar: 'Ja' } },
    ],
  },
]

export const SAELGER_INTRO_AFSNIT = [
  'Sælgeren af en ejendom skal give oplysninger om alle bygninger på grunden ud fra sit kendskab til ejendommen. Du skal i den forbindelse være opmærksom på, at sælger ikke i alle tilfælde har et dækkende kendskab til forholdene ved ejendommen. Det kan f.eks. være tilfældet, hvor forholdene ligger før sælgers overtagelse af ejendommen eller adskillige år tilbage. Oplysningerne er grundlag for den bygningssagkyndiges gennemgang af ejendommen, når der skal udarbejdes en tilstandsrapport.',
  'Du skal være opmærksom på, at sælgers besvarelse ikke har garantivirkning.',
]
export const SAELGER_INTRO = SAELGER_INTRO_AFSNIT.join(' ')

export function tomSaelger(): SaelgerData {
  return { svar: {}, uddyb: {} }
}

export function synlig(q: Spoergsmaal, s: SaelgerData) {
  return !q.hvis || s.svar[q.hvis.id] === q.hvis.svar
}

export function visUddyb(q: Spoergsmaal, s: SaelgerData) {
  return Boolean(q.uddyb) && s.svar[q.id] === (q.uddyb?.ved ?? 'Ja')
}

/** Afsnit med de synlige spørgsmål og deres numre (fx "4.6"). */
export function nummereret(s: SaelgerData) {
  return SAELGER_AFSNIT.map((a, i) => ({
    ...a,
    nr: i + 1,
    spoergsmaal: a.spoergsmaal.filter((q) => synlig(q, s)).map((q, j) => ({ ...q, nr: `${i + 1}.${j + 1}` })),
  }))
}

export function status(s: SaelgerData | null | undefined) {
  const data = s ?? tomSaelger()
  const qs = nummereret(data).flatMap((a) => a.spoergsmaal)
  const besvaret = qs.filter((q) => (data.svar[q.id] ?? '').trim() !== '').length
  return { besvaret, ialt: qs.length, underskrevet: Boolean(data.underskrift), tilStede: Boolean(data.til_stede) }
}
