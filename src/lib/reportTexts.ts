/**
 * Faste tekster i rapporten (egne formuleringer, i samme opbygning som Husweb-rapporterne).
 * Teksterne er generelle og kan rettes her. Den officielle rapport dannes af Erhvervsstyrelsens system ved indberetning.
 */

export const OM_RAPPORTEN: { titel: string; tekst: string }[] = [
  {
    titel: 'Synlige skader',
    tekst:
      'Tilstandsrapporten beskriver synlige skader og tegn på skader. Skaderne i skadesoversigten bygger på den bygningssagkyndiges faglige skøn og vurdering.',
  },
  {
    titel: 'Alder og type',
    tekst:
      'Ejendommen vurderes ud fra, hvad man kan forvente af en bygning af samme alder og type. Forhold, der er almindelige for bygningens alder og type, er derfor ikke skader i rapporten.',
  },
  {
    titel: 'Enkle hjælpemidler',
    tekst: 'Rapporten indeholder kun skader, som den bygningssagkyndige kan se eller kontrollere med enkle hjælpemidler.',
  },
  {
    titel: 'Vurdering og pris',
    tekst:
      'Der er ikke nødvendigvis sammenhæng mellem vurderingen af en skade og prisen på at udbedre den. Nogle skader kan udvikle sig over tid og blive væsentligt dyrere at udbedre.',
  },
]

export const HVAD_KIGGES_EFTER = {
  tekst:
    'Den bygningssagkyndige kigger efter skader, som nedsætter bygningens funktion eller værdi nævneværdigt, fx svampeskader, konstruktionsfejl og sætningsskader.',
  ikke: [
    'el- og VVS-installationernes funktion',
    'sædvanligt slid og normal vedligeholdelsesstand',
    'bagatelagtige forhold, som ikke påvirker bygningens brug eller værdi væsentligt',
    'bygningens placering på grunden, planløsning og indretning',
    'løsøre, fx hårde hvidevarer',
    'udendørs svømmebassiner og pumpeanlæg, markiser og baldakiner',
    'installationer uden for bygningerne',
    'bygningens æstetik og arkitektur',
    'bygningens lovlighed, bortset fra åbenlyse overtrædelser af bygningslovgivningen',
  ],
}

export const BRUGT_HUS =
  'Et brugt hus kan ikke sammenlignes med et nyt. Byggemetoderne var anderledes tidligere, og vejr, vind og daglig brug slider på huset over tid. Mange huse er renoveret, ombygget eller tilbygget, nogle i flere omgange. Skadesoversigten viser de synlige skader. Tidstypiske forhold, som man må forvente af et hus af den type og alder, fx manglende maling på vinduer og døre, fugtige kældre i ældre huse og kosmetiske fejl, står som udgangspunkt ikke i skadesoversigten.'

export const SKADESOVERSIGT_INTRO =
  'Her er de skader, der blev fundet ved gennemgangen. Den bygningssagkyndige kan knytte en bemærkning til skaden med sit skøn over årsag og konstruktion. Vær opmærksom på, at ejerskifteforsikringen ikke dækker de registrerede skader.'

export const KORT_SIGT =
  'Kort sigt er, når den bygningssagkyndige skønner, at skaden udvikler sig negativt inden for cirka 2 år. Udviklingen kan gå hurtigere, og den kan allerede være begyndt.'

/** Afsnit bagerst i en tilstandsrapport. */
export const OM_ORDNINGEN: { titel: string; afsnit: { overskrift?: string; tekst: string }[] }[] = [
  {
    titel: 'Om huseftersynsordningen',
    afsnit: [
      {
        tekst:
          'Huseftersynsordningen består af en tilstandsrapport og en elinstallationsrapport. De er en forudsætning for, at køber kan tegne en ejerskifteforsikring. Bruger sælger ordningen, er sælger fritaget for det normale 10-årige sælgeransvar, når sælger også giver køber et tilbud på ejerskifteforsikring og tilbyder at betale halvdelen af den.',
      },
      {
        overskrift: 'Hvordan er bygningseftersynet udført?',
        tekst:
          'Bygningerne vurderes ud fra det, den bygningssagkyndige umiddelbart kan se. Fx løftes tæpper ikke, og isolering i skunke og tagrum fjernes ikke. Der kan derfor være skjulte skader, som ikke fremgår af rapporten.',
      },
      {
        overskrift: 'Hvad omfatter bygningseftersynet ikke?',
        tekst:
          'Forhold, der er typiske for boligens type og alder, almindeligt slid, bagatelagtige forhold og løsøre er ikke en del af eftersynet og står ikke i rapporten.',
      },
    ],
  },
  {
    titel: 'Om ejerskifteforsikringen',
    afsnit: [
      {
        tekst:
          'Køber kan tegne en ejerskifteforsikring, når der er en tilstandsrapport og en elinstallationsrapport. Det er køber, der beslutter, om forsikringen skal tegnes. Sælger skal skaffe et tilbud og tilbyde at betale halvdelen af præmien.',
      },
      {
        overskrift: 'Hvad dækker forsikringen?',
        tekst:
          'Forsikringen dækker udbedring af skader og fysiske forhold, der giver nærliggende risiko for skader, når de afviger nævneværdigt fra tilsvarende ejendomme af samme alder og type og var til stede ved overtagelsen. Den dækker også visse fejl ved VVS- og elinstallationer. Læs forsikringsselskabets betingelser for den præcise dækning.',
      },
      {
        overskrift: 'Hvad dækker forsikringen ikke?',
        tekst:
          'Skader og forhold, der står i tilstandsrapporten eller elinstallationsrapporten, er ikke dækket, medmindre de er klart forkert beskrevet. Forhold, der er gjort utilgængelige, slid, manglende vedligeholdelse og forhold, der er normale for husets type og alder, er heller ikke dækket.',
      },
    ],
  },
  {
    titel: 'Gyldighed, sælgeransvar og klager',
    afsnit: [
      {
        overskrift: 'Rapportens gyldighedsperiode',
        tekst: 'Tilstandsrapporten er gyldig i 6 måneder. Elinstallationsrapporten er gyldig i 12 måneder.',
      },
      {
        overskrift: 'Sælgeransvar',
        tekst:
          'Sælger kan stadig hæfte for forhold uden for bygningen (fx forurenet jord), ulovligheder og for bevidst eller groft uagtsomt at have givet forkerte oplysninger ved huseftersynet.',
      },
      {
        overskrift: 'Tillæg og revisioner',
        tekst:
          'En revision betyder, at den bygningssagkyndige har ændret oplysninger efter den første indberetning. Det kan kun ske inden for gyldighedsperioden. Et tillæg kan uddybe rapporten, men er ikke en del af tilstandsrapporten.',
      },
      {
        overskrift: 'Klager',
        tekst:
          'Har den bygningssagkyndige overset synlige skader eller lavet andre fejl, kan du klage. Klagen skal først forelægges den bygningssagkyndige og derefter Disciplinær- og klagenævnet for beskikkede bygningssagkyndige (husklage.dk).',
      },
      {
        overskrift: 'Vil du vide mere?',
        tekst: 'Der er mere om huseftersynsordningen på boligejer.dk.',
      },
    ],
  },
]

/** Afsnit, som appen endnu ikke kan udfylde. Vises som påmindelse i udkast. */
export const MANGLER_ENDNU: { titel: string; tekst: string }[] = [
  {
    titel: 'Bemærkninger',
    tekst:
      'Undtagne bygninger, bygningsdele der ikke kunne besigtiges eller var gjort utilgængelige, termoruder, afvigelser fra BBR, materiale der forelå, verdenshjørner og energimærke.',
  },
  { titel: 'Sælgeroplysninger', tekst: 'Sælgers svar på spørgeskemaet (tag, ydermur, kælder, vådrum, VVS osv.) og underskrift.' },
  {
    titel: 'Oplysninger til ejerskifteforsikring',
    tekst: 'Materialer og konstruktioner pr. bygning: tag, ydervægge, vinduer, fundament, kælder, vådrum, gulve, vægge, lofter, trapper og VVS.',
  },
  { titel: 'Hustypebeskrivelse og tagets restlevetid', tekst: 'Beskrivelse af hustypen, opmærksomhedspunkter og forventet levetid for taget.' },
]

/** Tilsynsdato + 6 måneder (som i Husweb). */
export function gyldigTil(isoDate: string | null) {
  if (!isoDate) return null
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + 6, d))
  return t.toISOString().slice(0, 10)
}
