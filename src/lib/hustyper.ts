import type { BbrBygning, RapportData, ReportType } from './types'

/**
 * Hustypebeskrivelser og opmærksomhedspunkter.
 * Navnene følger hustyperne i Husweb-rapporterne. Teksterne er appens egne, generelle beskrivelser.
 * Når rapporten indberettes, danner Erhvervsstyrelsens system den officielle hustypebeskrivelse.
 */

export interface Hustype {
  navn: string
  /** Opførelsesår, som typisk hører til hustypen (bruges til forslag ud fra BBR) */
  fra?: number
  til?: number
  kendetegn: string[]
}

export const HUSTYPER: Hustype[] = [
  {
    navn: 'Bindingsværkshuse – frem til ca. 1900',
    til: 1900,
    kendetegn: [
      'Bindingsværkshuse er bygget med et bærende skelet af træ, hvor felterne mellem stolper og løsholter er udfyldt med ler, tegl eller kalksten. Husene står ofte direkte på syldsten eller kampesten uden egentligt fundament og uden fugtspærre.',
      'Træværket arbejder med fugt og temperatur, så der vil normalt være revner mellem tavl og træ. Træet skal kunne ånde, og tætte malinger eller cementpuds kan holde på fugten og give råd.',
      'Tagene er traditionelt stråtag eller tegl på hanebåndsspær. Gulvene ligger ofte direkte på jord eller på strøer over et lavt hulrum.',
    ],
  },
  {
    navn: 'Landhuse og mindre byhuse – frem til ca. 1920',
    til: 1920,
    kendetegn: [
      'Husene er typisk opført i massivt murværk af tegl, ofte pudset eller kalket, på fundamenter af kampesten, syldsten eller tegl. Der er sjældent fugtspærre mellem fundament og mur, så opstigende fugt i murværket er almindelig.',
      'Tagene er oftest tegl på hanebåndsspær med stejl taghældning. Etageadskillelser er træbjælker med indskud af ler eller sand. Mange af husene er moderniseret i flere omgange, og nye materialer er ofte kombineret med de oprindelige.',
    ],
  },
  {
    navn: 'Patriciervillaer – ca. 1860 – 1930',
    fra: 1860,
    til: 1930,
    kendetegn: [
      'Patriciervillaer er store, solidt byggede huse i flere etager med rig udsmykning: gesimser, karnapper, kviste og pudsede eller blanke facader. Ydervæggene er massivt murværk, de senere med hulmur.',
      'Husene har ofte fuld kælder med vægge af tegl og gulve af beton. Etageadskillelser er træbjælker med indskud. Tagene er stejle med tegl, skifer eller metal, og tagrummet er ofte udnyttet til beboelse.',
      'De oprindelige afløbsledninger er ofte af lerrør eller beton og har normalt kun ringe restlevetid, hvis de ikke er udskiftet.',
    ],
  },
  {
    navn: 'Funkishuse – ca. 1930 – 1950',
    fra: 1930,
    til: 1950,
    kendetegn: [
      'Funkishuse har enkle kubiske former, flade eller lave tage, store vinduespartier og hvide, pudsede facader eller gule mursten. Ydervæggene er typisk hulmur med trådbindere.',
      'Flade tage og tagpap kræver jævnlig vedligeholdelse, og inddækninger og afløb er udsatte steder. Mange huse har kælder i beton.',
    ],
  },
  {
    navn: 'Murermesterhuse – fra ca. 1900 – 1960',
    fra: 1900,
    til: 1960,
    kendetegn: [
      'Murermesterhuse er kendt for deres enkle, solide udtryk snarere end en bestemt byggemetode. Ydervægge og bærende indervægge er af tegl, og facaderne står oftest i blank mur, men kan være pudsede.',
      'Husene har ofte kælder med gulve og vægge af beton. Kælderen var oprindeligt ikke beregnet til beboelse. Etageadskillelser er træbjælker med indskud af ler eller sand.',
      'Fra omkring 1920 erstattes faste bindere af trådbindere, og hulmuren er i dag ofte efterisoleret. Taget er stejlt, ca. 45°, med tegl eller senere betontagsten, og tagrummet kan være udnyttet. Afløb fra perioden er ofte af lerrør eller beton.',
    ],
  },
  {
    navn: 'Enfamiliehuse – ca. 1940 – 1960',
    fra: 1940,
    til: 1960,
    kendetegn: [
      'Husene er typisk i én etage med udnyttet tagetage eller i halvanden plan, opført i hulmur af tegl med trådbindere. Mange har kælder eller krybekælder.',
      'Taget er sadeltag med tegl, betontagsten eller eternit. Isoleringen er oprindeligt beskeden, men er ofte forbedret senere.',
    ],
  },
  {
    navn: 'Enfamiliehuse fra perioden ca. 1960 – 1975',
    fra: 1960,
    til: 1975,
    kendetegn: [
      'Typiske parcelhuse i ét plan med lav taghældning, opført på betonfundament med terrændæk eller strøgulve. Ydervæggene er isoleret hulmur af tegl eller gasbeton, ofte med partier af træbeklædning.',
      'Tagene er ofte eternitbølgeplader, som før 1986 kan indeholde asbest. Mange materialer fra perioden kan indeholde asbest eller PCB, fx fuger, vinylgulve og ventilationsrør.',
      'Vådrum er ofte renoveret flere gange, og ældre vådrum kan mangle tilstrækkelig fugtsikring.',
    ],
  },
  {
    navn: 'Enfamiliehuse – ca. 1975 - 2000',
    fra: 1975,
    til: 2000,
    kendetegn: [
      'Husene er bedre isoleret end tidligere, efter skærpede krav i bygningsreglementet. Ydervæggene er isoleret hulmur, letbeton eller træ, og gulvene er betondæk med isolering.',
      'Tagene er typisk betontagsten, tegl eller eternit med 25–45° hældning og undertag. Fra 1986 er eternit asbestfrit. Huse fra før 1998 er ikke bygget med radonsikring.',
    ],
  },
  {
    navn: 'Enfamiliehuse – fra ca. 2000 og frem',
    fra: 2000,
    kendetegn: [
      'Moderne huse er velisolerede og tætte, ofte med mekanisk ventilation med varmegenvinding. Konstruktionerne er isoleret hulmur, letbeton eller træ på betonfundament med isoleret terrændæk.',
      'Fordi husene er tætte, er god ventilation vigtig for at undgå fugt og skimmel. Huse fra efter 1998 er bygget med radonsikring.',
    ],
  },
  {
    navn: 'Række- og kædehuse',
    kendetegn: [
      'Række- og kædehuse er sammenbyggede boliger med fælles skillevægge. Skillevæggene skal fungere som brandvæg og lydisolering mellem boligerne.',
      'Tag, tagrender og facader hænger sammen med naboernes, så vedligeholdelse ofte kræver aftale med naboer eller ejerforening.',
    ],
  },
  {
    navn: 'Sommerhuse af træ før 1960',
    til: 1960,
    kendetegn: [
      'Ældre sommerhuse er enkle trækonstruktioner, ofte på punktfundamenter eller stolper i jord, med ringe eller ingen isolering. De er bygget til brug om sommeren.',
      'Træ i jordkontakt og trægulve over et lavt hulrum er udsat for råd. Mange huse er udvidet og efterisoleret i flere omgange.',
    ],
  },
  {
    navn: 'Sommerhuse af træ efter 1960',
    fra: 1960,
    kendetegn: [
      'Sommerhusene er trækonstruktioner med træbeklædning, ofte på punktfundamenter eller et lavt betonfundament og med gulve over et ventileret hulrum. Taget er typisk tagpap, eternit eller betontagsten med lav hældning.',
      'Træbeklædning skal vedligeholdes jævnligt. Hulrummet under huset skal være godt ventileret for at undgå fugt og råd i gulvkonstruktionen. Mange sommerhuse står uopvarmede om vinteren, hvilket kan give kondens.',
    ],
  },
]

export const HOUSE_TYPE_NAMES = HUSTYPER.map((h) => h.navn)

/** Hustyper fra før denne liste, så gamle sager stadig finder deres beskrivelse. */
const ALIAS: Record<string, string> = {
  'Bindingsværkshuse før 1900': 'Bindingsværkshuse – frem til ca. 1900',
  'Murermesterhuse 1900–1960': 'Murermesterhuse – fra ca. 1900 – 1960',
  'Funkishuse 1930–1950': 'Funkishuse – ca. 1930 – 1950',
  'Parcelhuse 1960–1975': 'Enfamiliehuse fra perioden ca. 1960 – 1975',
  'Enfamiliehuse 1975–2000': 'Enfamiliehuse – ca. 1975 - 2000',
  'Huse efter 2000': 'Enfamiliehuse – fra ca. 2000 og frem',
  Rækkehuse: 'Række- og kædehuse',
  Fritidshuse: 'Sommerhuse af træ efter 1960',
}

export function findHustype(navn: string | null | undefined) {
  if (!navn) return undefined
  const n = ALIAS[navn] ?? navn
  return HUSTYPER.find((h) => h.navn === n)
}

/** Forslag ud fra BBR: anvendelse og opførelsesår for hovedbygningen. */
export function foreslaaHustype(b: BbrBygning | undefined): string | null {
  if (!b) return null
  const anv = String(b.byg021BygningensAnvendelse ?? '')
  const aar = b.byg026Opfoerelsesaar ?? null
  if (['130', '131', '132', '121', '122'].includes(anv)) return 'Række- og kædehuse'
  if (['510', '585'].includes(anv)) return aar && aar < 1960 ? 'Sommerhuse af træ før 1960' : 'Sommerhuse af træ efter 1960'
  if (!aar) return null
  if (aar < 1900) return 'Landhuse og mindre byhuse – frem til ca. 1920'
  if (aar < 1940) return 'Murermesterhuse – fra ca. 1900 – 1960'
  if (aar < 1960) return 'Enfamiliehuse – ca. 1940 – 1960'
  if (aar < 1975) return 'Enfamiliehuse fra perioden ca. 1960 – 1975'
  if (aar < 2000) return 'Enfamiliehuse – ca. 1975 - 2000'
  return 'Enfamiliehuse – fra ca. 2000 og frem'
}

// ---------------------------------------------------------------- Opmærksomhedspunkter

export interface Punkt {
  titel: string
  tekst: string
}

/**
 * Opmærksomhedspunkterne dannes ud fra materialerne på sagen og byggeåret (som i Husweb).
 * Hvert punkt vises kun én gang, selv om materialet findes i flere bygninger.
 */
const PUNKTER: { titel: string; tekst: string; naar: (alle: string[], aar: number | null) => boolean }[] = [
  {
    titel: 'Asbest',
    tekst:
      'Asbest blev brugt i mange byggematerialer, fordi det er stærkt og tåler varme. Asbeststøv er sundhedsskadeligt, og det har været forbudt at bygge med asbest siden 1986. Asbest er normalt ikke farligt, så længe materialet sidder urørt. Før en renovering skal du være opmærksom på, at asbestholdige materialer skal håndteres efter arbejdsmiljøreglerne, fx ved udskiftning af tag, gulvbelægning eller gamle rørisoleringer.',
    naar: (a, aar) => a.some((x) => /asbest/i.test(x)) || (aar !== null && aar < 1986),
  },
  {
    titel: 'Betonfundament',
    tekst:
      'Betonsokler har ofte områder, hvor pudsen skaller af, eller mindre revner. De fleste revner er svindrevner, der opstår kort efter opførelsen. Ændringer i grundvandet eller lange tørre eller våde perioder kan også give revner. Sokler helt uden revner er sjældne.',
    naar: (a) => a.some((x) => /^Beton \/ fundablokke/.test(x)),
  },
  {
    titel: 'Eternittag',
    tekst:
      'Mos og alger på eternitplader er almindeligt og skader normalt ikke pladerne. Store mængder mos kan dog hindre vandet i at løbe af. Sørg for, at taget kan bære, før det afrenses. Maling forlænger normalt ikke levetiden, men kan gøre taget for tæt.',
    naar: (a) => a.some((x) => /eternit(bølgeplader|skifer)/.test(x)),
  },
  {
    titel: 'Tegl- og betontagsten',
    tekst:
      'Tagsten kan med tiden få mos, og enkelte sten kan revne eller skride. Mørtelfuger ved rygning og gavle skal holdes ved lige. Et tag uden undertag er mere udsat for fygesne og slagregn.',
    naar: (a) => a.some((x) => /tagbelægning af (tegl|beton)tagsten/.test(x)),
  },
  {
    titel: 'Tagpap',
    tekst:
      'Tagpap og tagdug har en begrænset levetid og er følsomme ved samlinger, inddækninger og afløb. Lavt hældende tage skal holdes fri for blade og mos, så vandet kan løbe af.',
    naar: (a) => a.some((x) => /tagpap/.test(x)),
  },
  {
    titel: 'Murværk',
    tekst:
      'Ældre murede facader er massive eller delvis hule. Frem til 1970’erne er der kuldebroer, hvor for- og bagmur er muret sammen, og de kan give mørke skjolder indvendigt, især bag møbler tæt på kolde vægge. Huse fra før ca. 1900 har ofte ingen fugtspærre mellem fundament og mur.',
    naar: (a) => a.some((x) => /Hulmur|Massiv murværk|facader af tegl/.test(x)),
  },
  {
    titel: 'Træfacader',
    tekst:
      'Træbeklædning skal behandles jævnligt for at holde. Den nederste del af beklædningen skal holdes fri af terræn, så den ikke suger vand og rådner.',
    naar: (a) => a.some((x) => /træbeklædning|Trækonstruktion/.test(x)),
  },
  {
    titel: 'Trævinduer og -døre',
    tekst: 'Udvendigt træværk på vinduer og døre skal males jævnligt. Afskallet maling og utætte kitfalse kan give råd i bundstykker og rammer.',
    naar: (a) => a.some((x) => /^Træ( \/ alu)?$/.test(x)),
  },
  {
    titel: 'Lofter',
    tekst:
      'Pudsede lofter og gipslofter får med tiden mindre revner, især i samlinger, hjørner og mod væggene. Lofter under dårligt isolerede loftsrum kan få mørke striber under spærene eller langs ydervæggen, hvor der er kuldebroer.',
    naar: (a) => a.some((x) => /^(Gips|Pudsede|Pladelofter)$/.test(x)),
  },
  {
    titel: 'Vådrum på organisk underlag',
    tekst:
      'Fliser og vinyl på træ- eller gipsunderlag er mere følsomme over for fugt end på beton. Membranen skal være tæt, især ved bruseniche, gulvafløb og rørgennemføringer. Sørg for god ventilation hele døgnet.',
    naar: (a) => a.some((x) => /på organisk/.test(x)),
  },
  {
    titel: 'Vådrumsmaling',
    tekst:
      'Malede vægge i vådrum kræver ekstra opmærksomhed ved bruseren. Malingen slides og skal holdes intakt, så fugt ikke trænger ind i væggen bagved. Sørg for god ventilation hele døgnet.',
    naar: (a) => a.some((x) => /^maling på/.test(x)),
  },
  {
    titel: 'Terrazzo og fugefri gulve',
    tekst: 'Fugefrie gulve skal være hele og tætte, især omkring rørgennemføringer, så vand ikke kommer under gulvet.',
    naar: (a) => a.some((x) => /[Tt]errazzo|fugefri/.test(x)),
  },
  {
    titel: 'Krybekælder og strøgulve',
    tekst:
      'Trægulve på strøer og krybekældre skal være godt ventilerede. Lukkede ventilationsriste eller fugt i hulrummet kan give skimmel og råd i gulvkonstruktionen.',
    naar: (a) => a.some((x) => /Krybekælder|strøer/.test(x)),
  },
  {
    titel: 'Kælder',
    tekst:
      'Ældre kældre er sjældent fugtsikrede som nye. Fugt i vægge og gulv er derfor almindelig og kræver god ventilation og opvarmning, hvis kælderen bruges til ophold.',
    naar: (a) => a.includes('Kælder'),
  },
  {
    titel: 'Radon',
    tekst:
      'Radon er en usynlig, radioaktiv gas fra undergrunden, som kan give lungekræft. Den kan trække op i boligen, hvis huset ikke er radonsikret. Huse bygget efter 1998 er bygget med radonsikring. Du kan se radonniveauet i dit område og læse om måling og sikring på radonguiden.dk.',
    naar: () => true,
  },
]

export function opmaerksomhedspunkter(r: RapportData, aar: number | null): Punkt[] {
  const alle = Object.values(r.materialer).flatMap((m) => Object.values(m).flatMap((v) => (v.ingen ? [] : v.valgt)))
  return PUNKTER.filter((p) => p.naar(alle, aar)).map(({ titel, tekst }) => ({ titel, tekst }))
}

export const HUSTYPE_INTRO_AFSNIT = [
  'Hustypebeskrivelsen giver dig generel information om kendetegn og byggeteknik ved huse af den pågældende type. Du skal være opmærksom på, at der er tale om standardiserede beskrivelser, der ikke er udarbejdet af den bygningssagkyndige.',
  'Informationen om hustypen er generel, og den bygningssagkyndige kan derfor ikke gøres ansvarlig for indholdet i hustypebeskrivelsen. Den har heller ikke indflydelse på ejerskifteforsikringen.',
]
export const HUSTYPE_INTRO = HUSTYPE_INTRO_AFSNIT.join(' ')

/** "Om opmærksomhedspunkter" som i styrelsens skema. */
export function opmaerksomhedIntro(type: ReportType): string[] {
  const t = type === 'tilstandsrapport'
  return [
    `Hustypebeskrivelsen indeholder en række konkrete opmærksomhedspunkter, der relaterer sig til beliggenheden og materialerne i huset i denne ${t ? 'tilstandsrapport' : 'byggetekniske rapport'}.`,
    'Opmærksomhedspunkterne tager højde for eventuelle ændringer som følge af til- eller ombygninger.',
    `Du skal være opmærksom på, at det er standardiserede beskrivelser, der er dannet ud fra materialeoversigten sidst i ${t ? 'tilstandsrapporten' : 'den byggetekniske rapport'}. Den bygningssagkyndige kan derfor ikke gøres ansvarlig for indholdet, og opmærksomhedspunkterne har heller ikke indflydelse på ejerskifteforsikringen.`,
  ]
}
