import type { BbrBygning, CaseBuilding, RapportData, MaterialValg, Afgraensning } from './types'

/**
 * Rapportens indhold ud over skader og sælgeroplysninger:
 * bemærkninger, materialer pr. bygning (oplysninger til ejerskifteforsikring) og tagets restlevetid.
 * Valgmulighederne er de standardformuleringer, der går igen i firmaets 27 Husweb-rapporter
 * (se /mnt/project-files/Til APP), så rapporterne kommer til at ligne dem, kunderne kender.
 */

// ---------------------------------------------------------------- Materialer

export interface MaterialGruppe {
  titel: string
  valg: string[]
}

export interface MaterialKategori {
  id: string
  titel: string
  grupper: MaterialGruppe[]
}

export const MATERIAL_KATEGORIER: MaterialKategori[] = [
  {
    id: 'tag',
    titel: 'Tag',
    grupper: [
      { titel: 'Tagform', valg: ['Sadeltag', 'Valmtag', 'Halvvalmtag', 'Ensidigt fald', 'Fladt tag', 'Mansardtag', 'Pyramidetag'] },
      {
        titel: 'Konstruktion',
        valg: [
          'tagkonstruktion af bjælkespær',
          'tagkonstruktion af gitterspær eller saksespær',
          'tagkonstruktion af hanebånds- eller manzardspær',
          'tagkonstruktion af metal',
        ],
      },
      {
        titel: 'Hældning',
        valg: ['taghældning mellem 0° og 1°', 'taghældning mellem 1° og 15°', 'taghældning mellem 15° og 35°', 'taghældning over 35°'],
      },
      {
        titel: 'Tagbelægning',
        valg: [
          'tagbelægning af tegltagsten',
          'tagbelægning af betontagsten',
          'tagbelægning af eternitbølgeplader',
          'tagbelægning af eternitbølgeplader med asbest',
          'tagbelægning af eternitskifer',
          'tagbelægning af eternitskifer med asbest',
          'tagbelægning af naturskifer',
          'tagbelægning af tagpap eller -dug',
          'tagbelægning af metalplader',
          'tagbelægning af plastplader',
          'tagbelægning af glas',
          'tagbelægning af strå',
          'grønt tag (sedum)',
        ],
      },
      {
        titel: 'Undertag',
        valg: ['undertag af plast (tekstil)', 'undertag af plast (banevare)', 'undertag af plast (bitumen)', 'under- / overstrygning mørtel', 'intet undertag'],
      },
      { titel: 'Tagrender og inddækning', valg: ['tagrender af metal', 'tagrender af plast', 'skjulte tagrender', 'skotrender', 'ingen tagrender'] },
      { titel: 'Skorsten', valg: ['muret skorsten', 'stålskorsten'] },
    ],
  },
  {
    id: 'ydervaegge',
    titel: 'Ydervægge',
    grupper: [
      {
        titel: 'Konstruktion',
        valg: ['Hulmur', 'Massiv murværk', 'Trækonstruktion', 'Bindingsværk', 'Betonelementer', 'Letbeton', 'Metalkonstruktion med glas', 'Stolper i jord'],
      },
      {
        titel: 'Facade',
        valg: [
          'facader af tegl/kalksandsten',
          'facader af murværk med puds',
          'facader af træbeklædning',
          'facader af pladebeklædning',
          'facader af eternit med asbest',
          'facader af gasbetonblokke',
          'facader med udvendig isolering og puds',
          'facader af zink',
        ],
      },
    ],
  },
  { id: 'vinduer', titel: 'Vinduer, døre og porte', grupper: [{ titel: 'Materiale', valg: ['Træ', 'Træ / alu', 'Plast', 'Metal'] }] },
  {
    id: 'fundament',
    titel: 'Fundament/sokler',
    grupper: [
      {
        titel: 'Fundament',
        valg: ['Beton / fundablokke / lecablokke', 'Punktfundamenter', 'Stolper i jord', 'Teglsten', 'Kampesten / syldsten', 'Trærem på jord'],
      },
    ],
  },
  {
    id: 'kaelder',
    titel: 'Kældre/krybekældre',
    grupper: [
      { titel: 'Type', valg: ['Kælder', 'Krybekælder / ventileret hulrum'] },
      {
        titel: 'Vægge',
        valg: ['kælderydervægge af beton / lecablokke', 'kælderydervægge af teglsten', 'kælderydervægge er isoleret og beklædt indvendigt'],
      },
      { titel: 'Gulv', valg: ['kapillarbrydende lag ikke oplyst', 'kapillarbrydende lag af singels eller leca', 'betongulv'] },
    ],
  },
  {
    id: 'vaadrum',
    titel: 'Vådrum (badeværelse, toilet og bryggers)',
    grupper: [
      {
        titel: 'Gulve',
        valg: [
          'Gulvfliser på uorganisk konstruktion',
          'Gulvfliser på organisk konstruktion',
          'vinylgulv på uorganisk konstruktion',
          'vinylgulv på organisk konstruktion',
          'Terrazzogulv',
        ],
      },
      {
        titel: 'Vægge',
        valg: [
          'vægfliser på uorganisk konstruktion',
          'vægfliser på organisk konstruktion',
          'maling på uorganisk vægkonstruktion',
          'maling på organisk vægkonstruktion',
          'vinyl på organisk vægkonstruktion',
          'træbeklædning på vægge',
        ],
      },
    ],
  },
  {
    id: 'gulve',
    titel: 'Gulvkonstruktion og etageadskillelser',
    grupper: [
      {
        titel: 'Kapillarbrydende lag',
        valg: ['Kapillarbrydende lag ikke oplyst', 'Kapillarbrydende lag af singels eller leca', 'Kapillarbrydende lag af polystyren'],
      },
      {
        titel: 'Konstruktion',
        valg: ['gulvkonstruktion af beton', 'gulvkonstruktion med strøer', 'etageadskillelse af bjælkekonstruktion', 'etageadskillelse af betondæk'],
      },
      {
        titel: 'Gulvbelægning',
        valg: [
          'gulvbelægning af massive trægulve',
          'gulvbelægning af svømmende gulve på undergulv',
          'gulvbelægning af fliser',
          'vinyl/linoleum',
          'tæpper',
          'gulvbelægning af beton eller anden fugefri belægning',
          'terrazzo',
        ],
      },
    ],
  },
  {
    id: 'indervaegge',
    titel: 'Bagmure og indervægge',
    grupper: [
      {
        titel: 'Vægge',
        valg: [
          'Murværk',
          'Letbeton / porebeton',
          'Beton eller betonelementer',
          'Let væg med gips eller lignende',
          'Let væg med træbeklædning',
          'isoleret forsatsvæg af gips eller lignende',
        ],
      },
    ],
  },
  {
    id: 'lofter',
    titel: 'Lofter',
    grupper: [{ titel: 'Lofter', valg: ['Gips', 'Pudsede', 'Pladelofter', 'Profilbrædder', 'Træpaneler', 'Træplader', 'Træbeton'] }],
  },
  { id: 'trapper', titel: 'Indvendige trapper', grupper: [{ titel: 'Materiale', valg: ['Træ', 'Beton', 'Stål'] }] },
  {
    id: 'vvs',
    titel: 'VVS-installationer',
    grupper: [
      {
        titel: 'Opvarmning',
        valg: [
          'fjernvarme',
          'gas/centralvarme',
          'olie/centralvarme',
          'luft/vand varmepumpe',
          'luft/luft varmepumpe',
          'jordvarme',
          'el-varme',
          'gulvvarme',
          'brændeovn',
          'lukket pejs',
          'træpilleovn',
          'Ingen fast varmekilde',
        ],
      },
      { titel: 'Øvrigt', valg: ['vand', 'mekanisk ventilation', 'solceller', 'solpaneler'] },
    ],
  },
]

/** Teksten til rapporten: valgte formuleringer i fast rækkefølge + fritekst, fx "Sadeltag, taghældning over 35°." */
export function materialTekst(k: MaterialKategori, v: MaterialValg | undefined) {
  if (!v) return null
  const order = k.grupper.flatMap((g) => g.valg)
  const valgt = order.filter((x) => v.valgt.includes(x))
  // Valg, der ikke længere står på listen, beholdes til sidst.
  const ekstra = v.valgt.filter((x) => !order.includes(x))
  const dele = [...valgt, ...ekstra, ...(v.fritekst?.trim() ? [v.fritekst.trim().replace(/\.$/, '')] : [])]
  if (!dele.length) return null
  const s = dele.join(', ')
  return s.charAt(0).toUpperCase() + s.slice(1) + '.'
}

/** Forslag ud fra BBR-koder (byg033 tagdækning, byg032 ydervæg). Tilføjer kun, fjerner aldrig. */
const BBR_TAG: Record<string, string> = {
  '2': 'tagbelægning af tagpap eller -dug',
  '3': 'tagbelægning af eternitbølgeplader med asbest',
  '4': 'tagbelægning af betontagsten',
  '5': 'tagbelægning af tegltagsten',
  '6': 'tagbelægning af metalplader',
  '7': 'tagbelægning af strå',
  '10': 'tagbelægning af eternitbølgeplader',
  '11': 'tagbelægning af plastplader',
  '12': 'tagbelægning af glas',
  '20': 'grønt tag (sedum)',
}
const BBR_VAEG: Record<string, string[]> = {
  '1': ['facader af tegl/kalksandsten'],
  '2': ['Letbeton'],
  '3': ['facader af eternit med asbest'],
  '4': ['Bindingsværk'],
  '5': ['Trækonstruktion', 'facader af træbeklædning'],
  '6': ['Betonelementer'],
  '8': ['facader af pladebeklædning'],
  '10': ['facader af pladebeklædning'],
  '12': ['Metalkonstruktion med glas'],
}

export function materialerFraBbr(r: BbrBygning): Record<string, string[]> {
  const out: Record<string, string[]> = {}
  const t = BBR_TAG[String(r.byg033Tagdaekningsmateriale ?? '')]
  if (t) out.tag = [t]
  const v = BBR_VAEG[String(r.byg032YdervaeggensMateriale ?? '')]
  if (v) out.ydervaegge = v
  return out
}

// ---------------------------------------------------------------- Bemærkninger

export const UNDTAGET_FORSLAG = [
  'Bygningen skønnes ikke at have nogen byggeteknisk værdi og er udeladt af rapporten.',
  'Bygningen skønnes at have en materialeværdi på under 20.000 kr. ekskl. montage og er derfor undtaget.',
]

export const IKKE_BESIGTIGET_FORSLAG = [
  'kunne ikke besigtiges grundet opmagasinering',
  'er ikke besigtiget grundet manglende adgangsmulighed',
  'er ikke besigtiget grundet højde over terræn',
  'er besigtiget fra loftslem',
  'var begrænset besigtiget grundet møblering',
]

export const DEL_FORSLAG = ['Tag', 'Ydervægge', 'Sokkel', 'Tagrum', 'Skunke', 'Krybekælder', 'Kælder', 'Loftsrum', 'Hanebåndsloft']

export const BEMAERKNING_TEKSTER = {
  intro: [
    'Nedenfor kan du læse om bygninger og bygningsdele, som af forskellige årsager ikke er besigtiget.',
    'Du skal være opmærksom på, at der er forskel på, hvordan du er dækket i ejerskifteforsikringen i forhold til disse undtagelser. Du kan læse mere i forsikringsbetingelserne.',
  ],
  undtaget: {
    titel: 'Bygninger, som den bygningssagkyndige har undtaget',
    tekst: 'Alle bygninger er som udgangspunkt en del af eftersynet. Men den bygningssagkyndige kan undtage konkrete bygninger på grund af ringe byggeteknisk eller brugsmæssig værdi.',
    ingen: 'Der er ingen bygninger der er undtaget fra dette eftersyn',
  },
  ikke_besigtiget: {
    titel: 'Bygningsdele, som den bygningssagkyndige ikke kunne besigtige',
    tekst: 'Hvis der er bygningsdele eller rum, der normalt er tilgængelige, men som den bygningssagkyndige i denne gennemgang ikke har kunnet besigtige, er de ikke omfattet af eftersynet.',
    ingen: 'Alle rum og bygningsdele var tilgængelige',
  },
  utilgaengelig: {
    titel: 'Bygningsdele, der var gjort utilgængelige under bygningseftersynet',
    tekst: 'Hvis bygningsdele eller rum er gjort utilgængelige under eftersynet, kan den bygningssagkyndige ikke besigtige dem. Af denne årsag er de ikke omfattet af eftersynet og er normalvis ikke dækket af ejerskifteforsikringen.',
    ingen: 'Ingen rum eller bygningsdele, var gjort utilgængelige',
  },
  termoruder: {
    titel: 'Bemærkninger vedrørende termoruder',
    tekst: 'Der kan forekomme punkterede termoruder, som ikke kunne konstateres visuelt på besigtigelsestidspunktet. Synligt punkterede ruder vil fremgå af skadesoversigten.',
  },
  bbr: {
    titel: 'Afvigelser fra Bygnings- og Boligregistret (BBR)',
    tekst: 'Afvigelserne er den bygningssagkyndiges markering af de åbenlyse afvigelser i forhold til BBR. Oplysningerne er ikke baseret på en faktisk opmåling. Ejer har pligt til at sikre, at oplysningerne i BBR er korrekte.',
    ingen: 'Der er ingen afvigelser fra BBR',
  },
}

export const VERDENSHJOERNE_FORSLAG = (retning: string) => `Facaden mod vej bliver i rapporten betragtet som vende mod ${retning}.`
export const RETNINGER = ['nord', 'nordøst', 'øst', 'sydøst', 'syd', 'sydvest', 'vest', 'nordvest']

export const OEVRIGE_FORSLAG = [
  'Kælderen er besigtiget som kælder eller disponible rum, selv om sælger bruger den til beboelse. Den bygningssagkyndige har ikke forholdt sig til, om det er lovligt at bruge kælderen til bolig.',
  'Alderen på taget er anslået ud fra tidligere tilstandsrapport.',
  'Tagets alder er sat ud fra sælgers oplysninger.',
]

// ---------------------------------------------------------------- Tagets restlevetid

export type TagDel = 'Tagbelægning' | 'Undertag' | 'Inddækninger'

/**
 * Statistisk levetid i år. Tal markeret "rapporter" er aflæst i firmaets Husweb-rapporter (SBi-levetidstabeller);
 * de øvrige er skøn og kan rettes på sagen. Tjek tabellen, når vi får adgang til Erhvervsstyrelsens opslag.
 */
export const TAG_LEVETID: Record<TagDel, { type: string; aar: number }[]> = {
  Tagbelægning: [
    { type: 'Betontagsten', aar: 80 }, // rapporter
    { type: 'Røde vingetagsten', aar: 100 }, // rapporter
    { type: 'Falstagsten', aar: 100 }, // rapporter
    { type: 'Glaserede/engoberede tegltagsten', aar: 100 },
    { type: 'Eternitbølgeplader med asbest', aar: 80 }, // rapporter
    { type: 'Eternitbølgeplader uden asbest', aar: 30 }, // rapporter
    { type: 'Eternitskifer med asbest', aar: 50 },
    { type: 'Eternitskifer uden asbest', aar: 30 },
    { type: 'Naturskifer', aar: 100 },
    { type: 'Stål- og aluminium', aar: 60 }, // rapporter
    { type: 'Zink og kobber', aar: 80 },
    { type: 'Tagpap/tagduge', aar: 30 }, // rapporter
    { type: 'Plastplader', aar: 20 },
    { type: 'Stråtag', aar: 40 },
  ],
  Undertag: [
    { type: 'Banevare/tekstil', aar: 40 }, // rapporter (20 eller 40 år)
    { type: 'Banevare/plast', aar: 40 }, // rapporter (20 eller 40 år)
    { type: 'Banevare/bitumen/pap f.eks. oliehærdede træfiberplader', aar: 30 },
    { type: 'Brædder med tagpap', aar: 40 },
  ],
  Inddækninger: [
    { type: 'Skotrender', aar: 40 },
    { type: 'Zinkinddækninger', aar: 40 },
    { type: 'Blyinddækninger', aar: 60 },
  ],
}

export function standardLevetid(del: TagDel, type: string) {
  return TAG_LEVETID[del].find((x) => x.type === type)?.aar ?? null
}

/** Forslag til tagbelægning ud fra BBR's tagkode. */
export function tagFraBbr(code: unknown): string | null {
  const m: Record<string, string> = {
    '2': 'Tagpap/tagduge',
    '3': 'Eternitbølgeplader med asbest',
    '4': 'Betontagsten',
    '5': 'Røde vingetagsten',
    '6': 'Stål- og aluminium',
    '7': 'Stråtag',
    '10': 'Eternitbølgeplader uden asbest',
    '11': 'Plastplader',
  }
  return m[String(code ?? '')] ?? null
}

export const RESTLEVETID_TEKST = [
  'Oplysningerne om tagets restlevetid er baseret på et tabelopslag. Det er altså ikke en konkret vurdering af tilstanden på beboelsesbygningens tag.',
  'Levetidstabellerne fra Statens Byggeforskningsinstitut lægger til grund for den illustrerede restlevetid, og tager højde for tagets alder og materialer.',
  'Du skal være opmærksom på, at et tags reelle levetid kan variere meget, alt efter vind, vejr og vedligeholdelse.',
  'Hvis der er konstateret en skade på det konkrete tag, vil det fremgå af skadesoversigten.',
  'De væsentligste bygningsdele i tagkonstruktionen, som sikrer bygningen mod klimaet, er tagbelægningen samt eventuelt undertag og inddækninger.',
]

// ---------------------------------------------------------------- Tomme data og status

export function tomRapport(): RapportData {
  return { undtaget: [], ikke_besigtiget: [], utilgaengelig: [], termoruder: [], bbr_afvigelser: [], materialer: {}, tag_levetid: [] }
}

/** Gamle eller delvise data fra serveren udfyldes med tomme lister. */
export function medStandard(r: RapportData | null | undefined): RapportData {
  return { ...tomRapport(), ...(r ?? {}) }
}

export function nyAfgraensning(building_id: string | null): Afgraensning {
  return { id: crypto.randomUUID(), building_id, del: '', tekst: '' }
}

export function bygningUdfyldt(r: RapportData, b: CaseBuilding) {
  const m = r.materialer[b.id]
  if (!m) return 0
  return MATERIAL_KATEGORIER.filter((k) => materialTekst(k, m[k.id]) || m[k.id]?.ingen).length
}

/** Hvad mangler i rapportens indhold? Bruges på sagen og som påmindelse i udkastet. */
export function manglerIndhold(r: RapportData | null | undefined, buildings: CaseBuilding[], houseType: string | null) {
  const d = medStandard(r)
  const out: { titel: string; tekst: string }[] = []
  if (!houseType) out.push({ titel: 'Hustype', tekst: 'Vælg hustype på sagen, så hustypebeskrivelsen kommer med.' })
  if (!d.tag_levetid.some((t) => t.del === 'Tagbelægning' && t.type))
    out.push({ titel: 'Tagets restlevetid', tekst: 'Angiv tagbelægning og årstal for beboelsesbygningens tag.' })
  const manglende = buildings.filter((b) => bygningUdfyldt(d, b) < MATERIAL_KATEGORIER.length)
  if (manglende.length)
    out.push({
      titel: 'Materialer pr. bygning',
      tekst: `Materialer er ikke udfyldt for alle bygningsdele i: ${manglende.map((b) => [b.litra, b.navn].filter(Boolean).join(' ')).join(', ')}.`,
    })
  if (!d.bbr_meddelelse && !d.andre_bygningsoplysninger)
    out.push({ titel: 'Materiale der forelå', tekst: 'Angiv dato for BBR-ejermeddelelse og andet materiale, der forelå.' })
  if (!d.verdenshjoerner) out.push({ titel: 'Verdenshjørner', tekst: 'Angiv, hvilken facade der betragtes som nord, syd osv.' })
  return out
}
