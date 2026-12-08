/**
 * Faste tekster i rapporten.
 *
 * En tilstandsrapport skal afgives på et skema, der er godkendt af myndigheden (bek. nr. 1587 af 10/11/2020 § 19).
 * Teksterne her følger derfor ordret skemaet i Husweb-rapporterne (version 10.0), og den byggetekniske rapport følger
 * Husweb's byggetekniske udgave af samme skema. Den officielle rapport dannes af Erhvervsstyrelsens system ved indberetning;
 * vores er en forhåndsvisning/udkast. Ret ikke ordlyden uden at sammenligne med en ny rapport fra styrelsen.
 */

import type { ReportType, Vurdering } from './types'

/** Navnet på rapporten inde i en sætning: "tilstandsrapporten" / "den byggetekniske rapport". */
export const RAPPORTEN: Record<ReportType, string> = {
  tilstandsrapport: 'tilstandsrapporten',
  byggeteknisk: 'den byggetekniske rapport',
}
const stort = (t: string) => t.charAt(0).toUpperCase() + t.slice(1)

export const VURDERING_TITEL: Record<Vurdering, string> = {
  kritisk: 'Kritiske skader',
  alvorlig: 'Alvorlige skader',
  mindre_alvorlig: 'Mindre alvorlige skader',
  mulig: 'Mulige skader',
}

/** Teksten i vurderingsikonet, som i styrelsens skema. */
export const VURDERING_IKON: Record<Vurdering, string> = {
  kritisk: 'RØD',
  alvorlig: 'GUL',
  mindre_alvorlig: 'GRÅ',
  mulig: '?',
}

export const VURDERING_FORKLARING: Record<Vurdering, string> = {
  kritisk:
    'Skader ved bygningsdelen, som allerede har medført eller vil medføre, at bygningsdelens funktion svigter på kort sigt. Dette svigt kan medføre eller kan allerede have medført skader på andre bygningsdele.',
  alvorlig: 'Skader ved bygningsdelen, som vil medføre, at bygningsdelens funktion svigter på længere sigt. Dette svigt kan medføre skader på andre bygningsdele.',
  mindre_alvorlig: 'Skader, som ikke har nogen indflydelse på bygningsdelens eller bygningens funktion.',
  mulig:
    'Forhold ved bygningsdelen, som bør undersøges for at afklare, om det er en skade. Det kan være en kritisk eller en alvorlig skade. Derfor bør du afklare den mulige skades omfang og konsekvenser. Hvis du vælger at købe ejendommen, uden at forholdet er undersøgt nærmere, bærer du selv risikoen.',
}

/** De fire korte tekster øverst i "Det skal du vide om …". */
export function omRapporten(type: ReportType): string[] {
  const r = RAPPORTEN[type]
  return [
    `${stort(r)} beskriver synlige skader eller tegn på skader på ejendommen. De skader, der er beskrevet i skadesoversigten, er baseret på den bygningssagkyndiges professionelle skøn og faglige vurdering.`,
    `Den bygningssagkyndige vurderer ejendommen ud fra, hvad der kan forventes af en bygning af samme alder og type. Derfor fremgår forhold, der er almindelige for bygningens alder og type ikke som skader i ${r}.`,
    `${stort(r)} indeholder kun skader, den bygningssagkyndige kan se eller kan kontrollere med enkle hjælpemidler.`,
    'Der er ikke nødvendigvis sammenhæng mellem den vurdering, som den bygningssagkyndige giver en skade og prisen på at udbedre skaden. Nogle skader kan udvikle sig over tid og dermed blive væsentligt dyrere at udbedre.',
  ]
}

export const HVAD_KIGGES_EFTER = {
  tekst: [
    'Den bygningssagkyndige kigger på skader, som reducerer bygningens funktion og værdi nævneværdigt.',
    'Det kan eksempelvis være svampeskader, konstruktionsfejl eller sætningsskader.',
  ],
  ikkeIntro: 'Her er en liste med eksempler på forhold, som den bygningssagkyndige IKKE kigger på:',
  ikke: [
    'El- og VVS-installationernes funktion',
    'sædvanligt slid og normal vedligeholdelsesstand',
    'bagatelagtige forhold, som ikke påvirker bygningens brug eller værdi væsentligt',
    'bygningens placering på grunden',
    'bygningens planløsning',
    'bygningens indretning',
    'løsøre, eksempelvis hårde hvidevarer',
    'udendørs svømmebassiner og pumpeanlæg',
    'markiser og baldakiner',
    'installationer uden for bygningerne',
    'bygningens æstetik og arkitektur',
    'bygningens lovlighed (bortset fra åbenlyse overtrædelser af bygningslovgivningen).',
  ],
}

export function brugtHus(type: ReportType): string[] {
  const skadesoversigt = type === 'tilstandsrapport' ? 'I tilstandsrapportens skadesoversigt' : 'I den byggetekniske rapports skadesoversigt'
  return [
    'Når du køber et brugt hus, er det vigtigt at være opmærksom på, at det ikke kan sammenlignes med et nybygget hus. Tidligere byggemetoder var anderledes end i dag, og vind og vejr samt daglig brug har med tiden slidt på huset. Mange huse er renoveret og ombygget – nogle ad flere omgange. Der kan også være opført tilbygninger.',
    `${skadesoversigt} får du et overblik over, hvilke synlige skader bygningerne har. De tidstypiske byggetekniske forhold, man må forvente af et hus af den pågældende type og alder, er som udgangspunkt ikke registreret i skadesoversigten. Derfor fremgår eksempelvis manglende maling på vinduer og døre, fugtige kældre i ældre huse og andre skønhedsfejl og kosmetiske skader typisk ikke, da det helt naturligt følger med et brugt hus.`,
  ]
}

export function skadesoversigtIntro(type: ReportType): { tekst: string; fed?: boolean }[] {
  const t: { tekst: string; fed?: boolean }[] = [
    { tekst: 'I dette afsnit finder du en oversigt over de skader, der er fundet ved gennemgangen.' },
    { tekst: 'Den bygningssagkyndige kan knytte en bemærkning til skaden. En bemærkning er den bygningssagkyndiges skøn og vurdering af skadesårsag og konstruktioner.' },
  ]
  if (type === 'tilstandsrapport') t.push({ tekst: 'Vær opmærksom på, at ejerskifteforsikringen ikke dækker de registrerede skader.', fed: true })
  return t
}

export function vurderingIntro(type: ReportType): string[] {
  return [
    'Hver konstateret skade under gennemgangen får en vurdering, der viser, hvor alvorlig skaden er. Skadens alvor vurderes ud fra, hvor store konsekvenser den kan have for bygningsdelen, og hvor akut det er at få den udbedret.',
    `I ${type === 'tilstandsrapport' ? 'tilstandsrapporten' : 'den byggetekniske rapport'} kan du læse om følgende typer af skader:`,
  ]
}

export const KORT_SIGT =
  'Kort sigt er, når den bygningssagkyndige ud fra sin indsigt og erfaring skønner, at skaden udvikler sig negativt indenfor en periode på op til cirka 2 år. Det kan være meget individuelt, hvordan en skade udvikler sig. Det kan være væsentligt hurtigere end 2 år. Det er også muligt, at den negative udvikling allerede er begyndt.'

export function materialerIntro(type: ReportType): { titel: string; tekst: string[] } {
  return {
    titel: type === 'tilstandsrapport' ? 'Oplysninger til ejerskifteforsikring' : 'Oplysninger til materialer',
    tekst: [
      `Oplysningerne i dette afsnit omhandler bygningskonstruktioner. Oplysningerne er henvendt til ejerskifteforsikringen, men vedlægges ${RAPPORTEN[type]} som bilag.`,
      'Oplysningerne kan ikke betragtes som en garanti for korrekt materialeangivelse eller konstruktionsudformning.',
    ],
  }
}

type Afsnit = { overskrift?: string; tekst?: string[]; punkter?: string[] }

/** Afsnit bagerst i en tilstandsrapport (kun tilstandsrapporten). */
export const OM_ORDNINGEN: { titel: string; afsnit: Afsnit[]; nySide?: boolean }[] = [
  {
    titel: 'Om huseftersynsordningen',
    nySide: true,
    afsnit: [
      {
        tekst: [
          'Huseftersynsordningen omfatter en gennemgang af bygningernes tilstand og elinstallationer. Det resulterer i en tilstandsrapport og en elinstallationsrapport, som er en forudsætning for at tegne en ejerskifteforsikring. Når sælger gør brug af huseftersynsordningen, er sælger fritaget for det normale 10-årige sælgeransvar. Det vil sige, at der skal udarbejdes en elinstallationsrapport og en tilstandsrapport, og sælger skal give køber et tilbud om ejerskifteforsikring samt tilbyde at betale halvdelen af den tilbudte ejerskifteforsikring.',
          'Bemærk: Har du som køber modtaget rapporterne inden deres udløbsdatoer, skal der ikke udarbejdes nye rapporter, selvom købet gennemføres efter gyldighedsperiodens udløb.',
        ],
      },
    ],
  },
  {
    titel: 'Bygningseftersyn',
    afsnit: [
      {
        overskrift: 'Hvordan er bygningseftersynet udført?',
        tekst: [
          'Bygningerne vurderes ud fra det, den bygningssagkyndige umiddelbart kan se.',
          'Eksempelvis løftes væg-til-væg-tæpper ikke, og isolering i skunke eller tagrum fjernes ikke for at kigge på de bagvedliggende konstruktioner.',
          'Derfor kan der være skjulte skader, som den bygningssagkyndige ikke kan se, og som derfor ikke fremgår af tilstandsrapporten.',
        ],
      },
      {
        overskrift: 'Hvad omfatter bygningseftersynet ikke?',
        tekst: [
          'Forhold, der er typiske for boligens type og alder, samt almindeligt slid er ikke en del af bygningseftersynet og fremgår ikke af tilstandsrapporten. Disse forhold er ikke dækket af ejerskifteforsikringen.',
          'Derudover undersøger den bygningssagkyndige ikke bagatelagtige forhold og løsøre. Det er eksempelvis hårde hvidevarer, almindeligt slid, udendørs svømmebassiner, markiser og baldakiner med mere.',
        ],
      },
    ],
  },
  {
    titel: 'Om ejerskifteforsikringen',
    nySide: true,
    afsnit: [
      {
        overskrift: 'Hvordan tegnes en ejerskifteforsikring?',
        tekst: [
          'Når du køber et hus, kan du købe en ejerskifteforsikring, hvis der er udarbejdet en tilstandsrapport og en elinstallationsrapport. Rapporterne er altså grundlaget for ejerskifteforsikringen.',
          'Det er køber, der afgør, om der skal købes en forsikring. Sælger skal fremskaffe et tilbud på en ejerskifteforsikring og tilbyde at betale halvdelen af det fremlagte tilbud. Du kan, som køber, indhente tilbud fra andre forsikringsselskaber, men uanset om du vælger et dyrere eller billigere tilbud, skal sælger betale halvdelen af præmien af sit fremlagte forsikringstilbud.',
        ],
      },
      {
        overskrift: 'Hvad sker der, hvis der ikke tegnes en ejerskifteforsikring?',
        tekst: [
          'Hvis du som køber ikke tegner en ejerskifteforsikring, skal du normalt selv betale alle udgifter til udbedring af husets skader, hvad enten de er nævnt i en rapport eller ej. Sælger kan i visse tilfælde stadig have et ansvar - se afsnittet om ”sælgeransvar”.',
        ],
      },
      {
        overskrift: 'Hvad dækker ejerskifteforsikringen?',
        tekst: [
          'Skader og fysiske forhold',
          'Ejerskifteforsikringen dækker udbedringen af aktuelle skader samt fysiske forhold ved bygningen, der giver nærliggende risiko for skader. Såvel skader som de fysiske forhold skal afvige nævneværdigt fra tilsvarende ejendomme af samme alder og type, for at forsikringen dækker. Størrelsen på erstatningen afhænger af bygningsdelens alder og forsikringsbetingelserne. Det er dog en forudsætning, at skaden var tilstede inden du som køber overtog ejendommen, og at du ikke kendte til skaden på overtagelsestidspunktet.',
          'VVS-installationer',
          'Udbedring af manglende eller væsentligt nedsat funktion af VVS-installationer i og under de forsikrede bygninger ud til ydersiden af bygningens fundament, samt lovliggørelse af ulovlige forhold ved sådanne installationer.',
          'Elinstallationer',
          'Udbedring af manglende eller nedsat funktion af elinstallationer i og på de forsikrede bygninger, samt lovliggørelse af ulovlige forhold ved sådanne installationer.',
          'Der kan være forskel på, hvad forsikringen dækker – men det fremgår af tilbuddet og betingelserne fra forsikringsselskabet. Det er derfor en god ide at læse disse betingelser. Lovgivningen fastsætter dog nogle minimumskrav for dækningens omfang, herunder en forsikringsperiode på minimum 5 år. Du kan læse mere om ejerskifteforsikring på www.forsikringsoplysningen.dk',
        ],
      },
      {
        overskrift: 'Hvad dækker ejerskifteforsikringen ikke?',
        tekst: [
          'Skader og fysiske forhold, der er nævnt i tilstandsrapporten eller elinstallationsrapporten, er ikke dækket, medmindre disse forhold er klart forkert beskrevet i rapporten. Det fremgår af forsikringsbetingelserne, hvornår et forhold anses for klart forkert beskrevet. Hvis det fremgår af en af rapporterne, at der er forhold, som er gjort utilgængelige, vil de ikke være omfattet af forsikringen. Herudover kan der være andre undtagelser for dækningen, som fremgår af forsikringsbetingelserne og bekendtgørelsen om ejerskifteforsikringens dækningsomfang. Eventuelle forbehold for forsikringens dækning vil fremgå af forsikringspolicen.',
          'Når man køber et brugt hus, må man forvente, at huset er præget af alder og brug. Derfor vil ejerskifteforsikringen ikke dække forhold, der alene består i slid og manglende vedligeholdelse, forhold der er normale for husets type og alder, eller forhold, som køber havde kendskab til ved handlens indgåelse.',
          'Ejerskifteforsikringen dækker ikke købers individuelle ønsker om en særlig anvendelse af ejendommen, eller det forhold i sig selv, at en bygningsdel består af et andet materiale end beskrevet i tilstandsrapporten eller elinstallationsrapporten.',
        ],
      },
      {
        overskrift: 'Rapportens gyldighedsperiode',
        tekst: [
          'Tilstandsrapporten er gyldig i 6 måneder, og herefter skal der laves en ny.',
          'Elinstallationsrapporten har en gyldighedsperiode på 12 måneder, og herefter skal der laves en ny.',
        ],
      },
      {
        overskrift: 'Sælgeransvar',
        tekst: [
          'Sælger kan blive fritaget for det normale 10-årige sælgeransvar, hvis sælger præsenterer en gyldig tilstandsrapport og elinstallationsrapport for køber sammen med et tilbud om en ejerskifteforsikring, inden køber underskriver købsaftalen.',
          'Sælger skal sikre sig, at køber er klar over, at det 10-årige sælgeransvar er bortfaldet.',
          'Sælger kan fortsat komme til at hæfte for:',
        ],
        punkter: [
          'Forhold uden for bygningen (eksempelvis. forurenet jord)',
          'Ulovligheder (eksempelvis bygninger eller bygningsdele, der er opført i strid med gældende regler)',
          'Hvis sælger bevidst eller groft uagtsomt har givet ukorrekte oplysninger i forbindelse med huseftersynet (eksempelvis ved at fortie skjulte skader, som sælger har kendskab til)',
        ],
      },
    ],
  },
  {
    titel: 'Tillæg og revisioner',
    afsnit: [
      {
        overskrift: 'Hvad er en revision?',
        tekst: [
          'En revision betyder, at den bygningssagkyndige har ændret en eller flere oplysninger i tilstandsrapporten efter at den første gang er inddateret. Det er kun muligt at foretage en revision af rapporten inden for tilstandsrapportens gyldighedsperiode, som er 6 måneder.',
          'Hvis der er foretaget en revision af rapporten fremgår det af rapportens side 2, hvad der er ændret. Revisionen ændrer ikke på rapportens gyldighedsperiode.',
        ],
      },
      {
        overskrift: 'Hvad er et tillæg?',
        tekst: [
          'Tilstandsrapporten kan være suppleret af et tillæg. Tillægget kan indeholde oplysninger om forhold, som ikke skal fremgå af tilstandsrapporten, men det kan også indeholde oplysninger, som uddyber tilstandsrapportens oplysninger. Tillægget er ikke en del af tilstandsrapporten og er ikke omfattet af huseftersynsordningen.',
        ],
      },
    ],
  },
  {
    titel: 'Klager',
    afsnit: [
      {
        overskrift: 'Hvor kan jeg klage over tilstandsrapporten?',
        tekst: [
          'Den bygningssagkyndige bør finde alle synlige skader og forhold, som kan give skader. Du kan naturligvis klage, hvis den sagkyndige har overset synlige skader eller lavet andre fejl, så tilstandsrapporten giver et forkert indtryk af huset.',
          'Du kan klage til Disciplinær- og klagenævnet for beskikkede bygningssagkyndige, som behandler klager fra både købere og sælgere over tilstandsrapporter, der er udarbejdet af beskikkede bygningssagkyndige.',
          'Du skal forelægge din klage for den bygningssagkyndige, inden du klager til nævnet www.husklage.dk.',
        ],
      },
    ],
  },
  {
    titel: 'Vil du vide mere?',
    afsnit: [
      {
        tekst: [
          'Vil du vide mere om huseftersynsordningen generelt og om bygningseftersynet, kan du finde flere informationer og detaljer på www.boligejer.dk sammen med de digitale rapporter.',
        ],
      },
    ],
  },
]

/** Besigtigelsesdato + 6 måneder (som i Husweb). */
export function gyldigTil(isoDate: string | null) {
  if (!isoDate) return null
  const [y, m, d] = isoDate.slice(0, 10).split('-').map(Number)
  const t = new Date(Date.UTC(y, m - 1 + 6, d))
  return t.toISOString().slice(0, 10)
}
