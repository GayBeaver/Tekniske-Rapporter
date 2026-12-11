/**
 * Læser en færdig tilstandsrapport eller byggeteknisk rapport (PDF fra Erhvervsstyrelsens
 * skema, version 10.0, fx dannet i Husweb) og trækker indholdet ud, så den kan laves om
 * til en visuel rapport.
 *
 * Filen må kun bruge typer fra andre filer (import type), så testscriptet kan køre den
 * direkte i Node: node --experimental-strip-types scripts/pdfimport/test.mjs <pdf'er>
 */

export type Vurdering = 'kritisk' | 'alvorlig' | 'mindre_alvorlig' | 'mulig'
export type Bygningsdel = 'tag' | 'ydervaegge' | 'fundament_sokkel' | 'doere_vinduer_porte'

/** Et stykke tekst på siden. y er afstanden fra sidens top til tekstens grundlinje. f = skrifttype. */
export interface PdfItem {
  x: number
  y: number
  w: number
  s: string
  f: string
}

/** Et lille billede (vurderingsikon). y er billedets top. farve = gennemsnitsfarve (RGB). */
export interface PdfImage {
  x: number
  y: number
  w: number
  h: number
  farve: [number, number, number] | null
  id?: string
}

export interface PdfPage {
  n: number
  items: PdfItem[]
  images: PdfImage[]
}

export interface ImportBygning {
  litra: string | null
  /** Anvendelse, fx "Beboelse" */
  navn: string
  data: { label: string; vaerdi: string }[]
  materialer: { titel: string; tekst: string }[]
}

export interface ImportSkade {
  nr: number
  /** Index i bygninger */
  bygning: number
  placering: 'udvendig' | 'indvendig'
  bygningsdel: Bygningsdel | null
  /** Overskriften fra rapporten, fx "TAG" eller "Stueplan - Badeværelse" */
  sted: string
  etage: string | null
  rum: string | null
  vurdering: Vurdering | null
  skade: string
  risiko: string | null
  bemaerkning: string | null
}

export interface ImportResultat {
  type: 'tilstandsrapport' | 'byggeteknisk'
  adresse: string
  postnr: string | null
  by: string | null
  lobenummer: string | null
  /** ISO-dato (yyyy-mm-dd) */
  besigtiget: string | null
  gyldig_fra: string | null
  gyldig_til: string | null
  ejendom: { label: string; vaerdi: string }[]
  fagperson: { navn: string | null; firma: string | null; adresse: string | null; telefon: string | null; email: string | null; samarbejde: string | null }
  hustype: { navn: string; kendetegn: string[] } | null
  opmaerksomhed: { titel: string; tekst: string }[]
  tag_levetid: { del: string; type: string; etableret: number | null; levetid: number | null }[]
  bygninger: ImportBygning[]
  bemaerkninger: { titel: string; linjer: string[] }[]
  skader: ImportSkade[]
  /** Ting, brugeren bør kigge efter, fx skader uden vurdering */
  advarsler: string[]
}

export class IkkeEnRapport extends Error {}

// ---------------------------------------------------------------- Linjer

interface Line {
  page: number
  y: number
  x: number
  right: number
  items: PdfItem[]
  text: string
  bold: boolean
}

const norm = (s: string) => s.replace(/\s+/g, ' ').trim()

function toLines(pages: PdfPage[], boldFonts: Set<string>): Line[] {
  const out: Line[] = []
  for (const p of pages) {
    const sorted = [...p.items].sort((a, b) => a.y - b.y || a.x - b.x)
    let cur: PdfItem[] = []
    const flush = () => {
      if (!cur.length) return
      const items = cur.sort((a, b) => a.x - b.x)
      const text = norm(joinItems(items))
      const y = items[0].y
      // Sidefod: "Version: 10.0" og sidetal "12/29"
      if (!(y > 770 && (/^Version:/.test(text) || /^\d+\/\d+$/.test(text) || /^Version: [\d.]+ \d+\/\d+$/.test(text)))) {
        out.push({ page: p.n, y, x: items[0].x, right: Math.max(...items.map((i) => i.x + i.w)), items, text, bold: items.every((i) => boldFonts.has(i.f)) })
      }
      cur = []
    }
    for (const it of sorted) {
      if (cur.length && Math.abs(it.y - cur[0].y) > 2.5) flush()
      cur.push(it)
    }
    flush()
  }
  return out
}

function joinItems(items: PdfItem[]) {
  let s = ''
  let end = -Infinity
  for (const it of items) {
    if (s && it.x - end > 1.5 && !s.endsWith(' ') && !it.s.startsWith(' ')) s += ' '
    s += it.s
    end = it.x + it.w
  }
  return s
}

/** Samler linjer til én tekst. Orddeling ("informatio-" + "ner") samles. */
function joinText(parts: string[]) {
  let s = ''
  for (const raw of parts) {
    const p = norm(raw)
    if (!p) continue
    if (!s) s = p
    else if (/[a-zæøå]-$/.test(s) && /^[a-zæøå]/.test(p)) s = s.slice(0, -1) + p
    else s += ' ' + p
  }
  return s
}

const tom = (s: string | null | undefined) => {
  const t = norm(s ?? '')
  return t === '' || t === '-' || t === '.' ? null : t
}

function sentence(s: string) {
  const lower = s.toLocaleLowerCase('da-DK')
  return (lower.charAt(0).toLocaleUpperCase('da-DK') + lower.slice(1)).replace(/\(bbr\)/, '(BBR)').replace(/bygnings- og boligregistret/, 'Bygnings- og Boligregistret')
}

function capitalize(s: string) {
  const t = norm(s)
  if (t === t.toLocaleUpperCase('da-DK')) return sentence(t)
  return t.charAt(0).toLocaleUpperCase('da-DK') + t.slice(1)
}

const MAANEDER = ['januar', 'februar', 'marts', 'april', 'maj', 'juni', 'juli', 'august', 'september', 'oktober', 'november', 'december']

/** "19.02.2026" eller "15. juli 2026" → "2026-02-19" */
export function parseDato(s: string | null | undefined): string | null {
  if (!s) return null
  let m = s.match(/(\d{1,2})\.(\d{1,2})\.(\d{4})/)
  if (m) return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`
  m = s.toLowerCase().match(/(\d{1,2})\.\s*([a-zæøå]+)\s+(\d{4})/)
  if (m) {
    const i = MAANEDER.indexOf(m[2])
    if (i >= 0) return `${m[3]}-${String(i + 1).padStart(2, '0')}-${m[1].padStart(2, '0')}`
  }
  return null
}

/** Vurderingsikonets farve: rød = kritisk, gul = alvorlig, grå = mindre alvorlig, mørk = mulig skade. */
export function vurderingAfFarve(f: [number, number, number] | null): Vurdering | null {
  if (!f) return null
  const [r, g, b] = f
  if (r > 150 && g < 110 && b < 110) return 'kritisk'
  if (r > 180 && g > 120 && b < 100) return 'alvorlig'
  const max = Math.max(r, g, b)
  const min = Math.min(r, g, b)
  if (max - min < 30) return max >= 85 ? 'mindre_alvorlig' : 'mulig'
  return null
}

// ---------------------------------------------------------------- Selve læsningen

const BYGNINGSDEL: Record<string, Bygningsdel> = {
  TAG: 'tag',
  YDERVÆGGE: 'ydervaegge',
  'DØRE/VINDUER/PORTE': 'doere_vinduer_porte',
  'FUNDAMENT/SOKKEL': 'fundament_sokkel',
}

/** Overskrifter, som afslutter skadesoversigten. */
const EFTER_SKADER = /^(SÆLGEROPLYSNINGER|OPLYSNINGER (TIL|OM) |DENNE RAPPORT ER UDARBEJDET|GENERELT OM|OM HUSEFTERSYNSORDNINGEN|BYGNINGSOPLYSNINGER|YDERLIGERE BEMÆRKNINGER)/

const STD_BEMAERKNINGER = [
  'BYGNINGER, SOM DEN BYGNINGSSAGKYNDIGE HAR UNDTAGET',
  'BYGNINGSDELE, SOM DEN BYGNINGSSAGKYNDIGE IKKE KUNNE BESIGTIGE',
  'BYGNINGSDELE, DER VAR GJORT UTILGÆNGELIGE UNDER BYGNINGSEFTERSYNET',
  'BEMÆRKNINGER VEDRØRENDE TERMORUDER',
  'AFVIGELSER FRA BYGNINGS- OG BOLIGREGISTRET (BBR)',
]
const EKSTRA_BEMAERKNINGER: Record<string, string> = {
  'FØLGENDE MATERIALE FORELÅ:': 'Følgende materiale forelå',
  'ØVRIGE OPLYSNINGER:': 'Øvrige oplysninger',
}

export function parseRapport(pages: PdfPage[]): ImportResultat {
  const first = pages[0]?.items ?? []
  const firstText = first.map((i) => i.s).join(' ')
  const type: ImportResultat['type'] | null = /BYGGETEKNISK RAPPORT/.test(firstText) ? 'byggeteknisk' : /TILSTANDSRAPPORT/.test(firstText) ? 'tilstandsrapport' : null
  if (!type || !pages.some((p) => p.items.some((i) => /SKADESOVERSIGT/.test(i.s)))) {
    throw new IkkeEnRapport('Filen ligner ikke en tilstandsrapport eller byggeteknisk rapport fra Erhvervsstyrelsens skema. Er det den rigtige PDF?')
  }
  // Overskrifter står med fed skrift. Find de fede skrifttyper ud fra kendte overskrifter.
  const KENDT_FED = /^(EJENDOMSINFORMATION|LØBENUMMER:|GYLDIGHEDSPERIODE:|BESIGTIGELSE:|Bygningssagkyndig:|Firma:|Nr\.|Vurdering|Skade|Risiko|Bemærkning|SKADESOVERSIGT|BEMÆRKNINGER|Litra|Anvendelse)$/
  const alleFonte = new Set(pages.flatMap((p) => p.items.map((i) => i.f)))
  let boldFonts = new Set([...alleFonte].filter((f) => /bold|black|heavy|semibold|demi/i.test(f)))
  if (!boldFonts.size) boldFonts = new Set(pages.flatMap((p) => p.items).filter((i) => KENDT_FED.test(i.s.trim())).map((i) => i.f))
  const lines = toLines(pages, boldFonts)
  const advarsler: string[] = []

  // ---- Forside
  const p1 = lines.filter((l) => l.page === 1)
  const titelIdx = p1.findIndex((l) => /^(TILSTANDSRAPPORT|BYGGETEKNISK RAPPORT)$/.test(l.text))
  const adrLinje = titelIdx >= 0 ? p1[titelIdx + 1]?.text ?? '' : ''
  const am = adrLinje.match(/^(.*?)\s+-\s+(\d{4})\s+(.+)$/)
  const adresse = am ? am[1] : adrLinje
  const efter = (label: RegExp) => {
    const l = p1.find((x) => label.test(x.text))
    return l ? norm(l.text.replace(label, '')) : null
  }
  const gyld = efter(/^GYLDIGHEDSPERIODE:/)
  const gm = gyld?.match(/(\d{1,2}\.\d{1,2}\.\d{4})\s*-\s*(\d{1,2}\.\d{1,2}\.\d{4})/)
  const lobenummer = efter(/^LØBENUMMER:/)
  let besigtiget = parseDato(efter(/^BESIGTIGELSE:/))

  // Ejendomsinformation (venstre) og "Denne rapport er udarbejdet af" (højre)
  const infoStart = p1.find((l) => /^EJENDOMSINFORMATION/.test(l.text))
  const infoSlut = p1.find((l) => /^DET SKAL DU VIDE/.test(l.text))
  const felter = (venstre: boolean) => {
    const items = (pages[0]?.items ?? [])
      .filter((i) => (!infoStart || i.y > infoStart.y + 2) && (!infoSlut || i.y < infoSlut.y - 2))
      .filter((i) => (venstre ? i.x < 300 : i.x >= 300))
      .sort((a, b) => a.y - b.y || a.x - b.x)
    const res: { label: string; vaerdi: string }[] = []
    for (const it of items) {
      const t = norm(it.s)
      if (/:$/.test(t) && boldFonts.has(it.f)) res.push({ label: t.slice(0, -1), vaerdi: '' })
      else if (res.length) res[res.length - 1].vaerdi = joinText([res[res.length - 1].vaerdi, t])
    }
    return res
  }
  const ejendom = felter(true).filter((f) => f.vaerdi)
  const hoejre = felter(false)
  const hf = (re: RegExp) => tom(hoejre.find((f) => re.test(f.label))?.vaerdi)

  // Bagerst: "Besigtigelsesdato: 19.02.2026" og samarbejdsaftale
  const bag = (re: RegExp) => {
    const l = lines.find((x) => re.test(x.text))
    return l ? norm(l.text.replace(re, '')) : null
  }
  besigtiget = besigtiget ?? parseDato(bag(/^Besigtigelsesdato:/))
  const samarbejde = tom(bag(/^Den beskikkede bygningssagkyndige har en samarbejdsaftale med:/))

  const idx = (re: RegExp, from = 0) => {
    for (let i = from; i < lines.length; i++) if (re.test(lines[i].text)) return i
    return -1
  }

  // ---- Hustype
  let hustype: ImportResultat['hustype'] = null
  const kIdx = idx(/^KENDETEGN OG BYGGETEKNIK$/)
  if (kIdx >= 0 && lines[kIdx + 1]) {
    const navn = lines[kIdx + 1].text
    const slut = idx(/^(OPMÆRKSOMHEDSPUNKTER|TAGETS RESTLEVETID|BYGNINGER I )/, kIdx + 2)
    hustype = { navn, kendetegn: afsnit(lines.slice(kIdx + 2, slut < 0 ? kIdx + 2 : slut)) }
  }

  // ---- Opmærksomhedspunkter
  const opmaerksomhed: ImportResultat['opmaerksomhed'] = []
  const oIdx = idx(/^OM OPMÆRKSOMHEDSPUNKTER$/)
  if (oIdx >= 0) {
    const slut = idx(/^(TAGETS RESTLEVETID|BYGNINGER I )/, oIdx)
    let cur: { titel: string; dele: Line[] } | null = null
    const boxX = lines[oIdx].x
    for (const l of lines.slice(oIdx + 1, slut < 0 ? undefined : slut)) {
      // Boksen "Om opmærksomhedspunkter" står længere til venstre end punkterne.
      if (Math.abs(l.x - boxX) < 8 && !cur) continue
      if (l.bold && l.text.length < 70) {
        if (cur) opmaerksomhed.push({ titel: cur.titel.replace(/\.$/, ''), tekst: afsnit(cur.dele).join('\n') })
        cur = { titel: l.text, dele: [] }
      } else if (cur) cur.dele.push(l)
    }
    if (cur) opmaerksomhed.push({ titel: cur.titel.replace(/\.$/, ''), tekst: afsnit(cur.dele).join('\n') })
  }

  // ---- Tagets restlevetid
  const tag_levetid: ImportResultat['tag_levetid'] = []
  const tIdx = idx(/^TAGETS RESTLEVETID$/)
  if (tIdx >= 0) {
    const slut = idx(/^BYGNINGER I /, tIdx)
    const omr = lines.slice(tIdx + 1, slut < 0 ? undefined : slut)
    const titler = omr.filter((l) => /^(Tagbelægning|Undertag|Inddækninger)\b/.test(l.text) && l.items.length === 1)
    titler.forEach((t, i) => {
      const naeste = titler[i + 1]
      const mine = omr.filter((l) => l.page === t.page && l.y > t.y && (!naeste || naeste.page !== t.page || l.y < naeste.y))
      const aar = mine.flatMap((l) => l.items).filter((it) => /^\d{4}$/.test(it.s.trim()))
      const venstre = aar.filter((a) => a.x < 200).map((a) => +a.s)[0] ?? null
      const hoejreA = aar.filter((a) => a.x > 380).map((a) => +a.s)[0] ?? null
      const [del, ...rest] = t.text.split(' - ')
      tag_levetid.push({ del: norm(del), type: norm(rest.join(' - ')), etableret: venstre, levetid: venstre && hoejreA ? hoejreA - venstre : null })
    })
  }

  // ---- Bygninger
  const bygninger: ImportBygning[] = []
  const bIdx = idx(/^BYGNINGER I (TILSTANDSRAPPORTEN|DEN BYGGETEKNISKE RAPPORT)/)
  if (bIdx >= 0) {
    const slut = idx(/^BEMÆRKNINGER$/, bIdx)
    const omr = lines.slice(bIdx + 1, slut < 0 ? bIdx + 30 : slut)
    const alle = omr.flatMap((l) => l.items)
    const kol = (re: RegExp) => alle.find((i) => re.test(i.s.trim()))?.x ?? null
    const cols = [
      { k: 'litra', x: kol(/^Litra$/) },
      { k: 'Anvendelse', x: kol(/^Anvendelse$/) },
      { k: 'Opført', x: kol(/^Opført$/) },
      { k: 'Bebygget areal', x: kol(/^Total$/) ?? kol(/^Bebygget$/) },
      { k: 'Heraf kælder', x: kol(/^Kælder$/) },
      { k: 'Etager udover kælder', x: kol(/^Etager udover$/) },
      { k: 'Udnyttet tagetage', x: kol(/^Udnyttet tagetage$/) },
      { k: 'Boligareal', x: kol(/^Bolig$/) },
      { k: 'Erhvervsareal', x: kol(/^Erhverv$/) },
    ].filter((c): c is { k: string; x: number } => c.x !== null)
    const colOf = (x: number) => [...cols].reverse().find((c) => x >= c.x - 4)?.k ?? 'litra'
    const anvX = cols.find((c) => c.k === 'Anvendelse')?.x ?? 80
    let cur: Record<string, string> | null = null
    const push = () => {
      if (!cur) return
      const m2 = (k: string) => (tom(cur![k]) && /^\d+$/.test(cur![k]) ? `${cur![k]} m²` : null)
      const data: { label: string; vaerdi: string }[] = []
      const add = (label: string, v: string | null) => v && data.push({ label, vaerdi: v })
      add('Opført', tom(cur['Opført']) && cur['Opført'] !== '1000' ? cur['Opført'] : null)
      add('Bebygget areal', m2('Bebygget areal'))
      add('Kælder', m2('Heraf kælder'))
      add('Etager udover kælder', tom(cur['Etager udover kælder']))
      add('Udnyttet tagetage', m2('Udnyttet tagetage'))
      add('Boligareal', m2('Boligareal'))
      add('Erhvervsareal', m2('Erhvervsareal'))
      bygninger.push({ litra: tom(cur.litra), navn: capitalize(cur.Anvendelse || 'Bygning'), data, materialer: [] })
    }
    for (const l of omr) {
      const firstItem = l.items[0]
      const startRow = firstItem && /^[A-ZÆØÅ]{1,2}\d?$/.test(firstItem.s.trim()) && firstItem.x < anvX - 2
      if (!startRow && !cur) continue
      if (startRow) {
        push()
        cur = {}
      }
      for (const it of l.items) {
        const k = colOf(it.x)
        cur![k] = joinText([cur![k] ?? '', it.s])
      }
    }
    push()
  }
  const bygningIdx = new Map<string, number>()
  bygninger.forEach((b, i) => {
    const k = b.navn.toLocaleUpperCase('da-DK')
    if (!bygningIdx.has(k)) bygningIdx.set(k, i)
  })
  const findBygning = (navn: string) => {
    const k = norm(navn).toLocaleUpperCase('da-DK')
    let i = bygningIdx.get(k)
    if (i === undefined) {
      i = bygninger.push({ litra: null, navn: capitalize(navn), data: [], materialer: [] }) - 1
      bygningIdx.set(k, i)
    }
    return i
  }

  // ---- Bemærkninger
  const bemaerkninger: ImportResultat['bemaerkninger'] = []
  const bemIdx = idx(/^BEMÆRKNINGER$/, Math.max(bIdx, 0))
  const skIdx = idx(/^SKADESOVERSIGT$/, Math.max(bemIdx, 0))
  if (bemIdx >= 0) {
    const omr = lines.slice(bemIdx + 1, skIdx < 0 ? undefined : skIdx)
    const fuldBredde = Math.max(...omr.map((l) => l.right))
    const erTitel = (t: string) => STD_BEMAERKNINGER.includes(t) || t in EKSTRA_BEMAERKNINGER
    let i = 0
    while (i < omr.length) {
      const l = omr[i]
      if (!erTitel(l.text)) {
        i++
        continue
      }
      let j = i + 1
      while (j < omr.length && !erTitel(omr[j].text)) j++
      const indhold = omr.slice(i + 1, j)
      const std = STD_BEMAERKNINGER.includes(l.text)
      // Standardafsnittene begynder med en fast forklaring. Selve indholdet står efter et mellemrum.
      const blokke = blokkeAf(indhold)
      const brug = std ? blokke.slice(1) : blokke
      const linjer = brug.flatMap((b) => posterAf(b, bygningIdx, fuldBredde))
      if (linjer.length) bemaerkninger.push({ titel: std ? sentence(l.text) : EKSTRA_BEMAERKNINGER[l.text], linjer })
      i = j
    }
  }

  // ---- Skader
  const skader: ImportSkade[] = []
  const vIdx = idx(/^SÅDAN FUNGERER VURDERINGSSYSTEMET$/)
  if (vIdx >= 0) {
    let bygning: number | null = null
    let placering: 'udvendig' | 'indvendig' = 'udvendig'
    let sted: { bygningsdel: Bygningsdel | null; etage: string | null; rum: string | null; tekst: string } | null = null
    let colX = { skade: 129, risiko: 276, bem: 412, vurd: 78 }
    let cur: (ImportSkade & { _s: string[]; _r: string[]; _b: string[] }) | null = null
    const afslut = () => {
      if (!cur) return
      const { _s, _r, _b, ...d } = cur
      skader.push({ ...d, skade: joinText(_s), risiko: tom(joinText(_r)), bemaerkning: tom(joinText(_b)) })
      cur = null
    }
    const pageImgs = new Map(pages.map((p) => [p.n, p.images]))
    for (const l of lines.slice(vIdx + 1)) {
      if (l.bold && EFTER_SKADER.test(l.text)) break
      const sm = l.text.match(/^SKADER (UDEN PÅ|INDE I) (.+)$/)
      if (sm && l.bold) {
        afslut()
        placering = sm[1] === 'UDEN PÅ' ? 'udvendig' : 'indvendig'
        bygning = findBygning(sm[2])
        continue
      }
      if (l.items[0]?.s.trim() === 'Nr.' && l.bold) {
        const x = (re: RegExp) => l.items.find((i) => re.test(i.s.trim()))?.x
        colX = { vurd: (x(/^Vurdering$/) ?? colX.vurd + 3) - 3, skade: (x(/^Skade$/) ?? colX.skade + 4) - 4, risiko: (x(/^Risiko$/) ?? colX.risiko + 4) - 4, bem: (x(/^Bemærkning$/) ?? colX.bem + 4) - 4 }
        continue
      }
      const forDel = l.text.split(' - ')[0]
      const erStedOverskrift = / - /.test(l.text) && boldFonts.has(l.items[0].f) && forDel === forDel.toLocaleUpperCase('da-DK') && /[A-ZÆØÅ]/.test(forDel)
      if (erStedOverskrift) {
        afslut()
        const [bn, ...dele] = l.text.split(' - ').map(norm)
        bygning = findBygning(bn)
        if (dele.length === 1 && placering === 'udvendig') {
          sted = { bygningsdel: BYGNINGSDEL[dele[0].toUpperCase()] ?? null, etage: null, rum: null, tekst: dele[0] }
          if (!sted.bygningsdel) advarsler.push(`Ukendt bygningsdel "${dele[0]}" – skaderne er lagt under Ydervægge.`)
        } else {
          sted = { bygningsdel: null, etage: dele.length > 1 ? dele[0] : null, rum: dele.length > 1 ? dele.slice(1).join(' - ') : dele[0], tekst: dele.join(' - ') }
        }
        continue
      }
      if (l.bold) continue
      const nrItem = l.items.find((i) => i.x < colX.vurd && /^\d{1,3}$/.test(i.s.trim()))
      if (nrItem && bygning !== null && sted) {
        afslut()
        const ikon = (pageImgs.get(l.page) ?? []).find((im) => im.x >= colX.vurd - 6 && im.x < colX.skade && l.y - im.y > -8 && l.y - im.y < im.h + 12)
        const vurdering = ikon ? vurderingAfFarve(ikon.farve) : null
        cur = {
          nr: +nrItem.s.trim(),
          bygning,
          placering,
          bygningsdel: placering === 'udvendig' ? (sted.bygningsdel ?? 'ydervaegge') : null,
          sted: sted.tekst,
          etage: placering === 'indvendig' ? sted.etage : null,
          rum: placering === 'indvendig' ? sted.rum : null,
          vurdering,
          skade: '',
          risiko: null,
          bemaerkning: null,
          _s: [],
          _r: [],
          _b: [],
        }
      }
      if (!cur) continue
      for (const it of l.items) {
        if (it === nrItem) continue
        if (it.x >= colX.bem) cur._b.push(it.s)
        else if (it.x >= colX.risiko) cur._r.push(it.s)
        else if (it.x >= colX.skade) cur._s.push(it.s)
      }
    }
    afslut()
  }
  for (const s of skader) if (!s.vurdering) advarsler.push(`Skade nr. ${s.nr}: vurderingen kunne ikke aflæses. Den er sat til "Mulig skade" – ret den, hvis den er forkert.`)
  skader.forEach((s, i) => {
    if (s.nr !== i + 1) advarsler.push(`Skadenumrene springer ved nr. ${s.nr}. Tjek, at alle skader er kommet med.`)
  })

  // ---- Materialer pr. bygning (sidst i rapporten)
  const mIdx = idx(/^OPLYSNINGER (TIL|OM) (EJERSKIFTEFORSIKRING|MATERIALER)$/)
  if (mIdx >= 0) {
    let byg: number | null = null
    let cur: { titel: string; tekst: string[] } | null = null
    const omr = lines.slice(mIdx + 1)
    const vx = omr.flatMap((l) => l.items).filter((i) => i.x > 150 && i.x < 350).map((i) => i.x)
    const valueX = vx.length ? Math.min(...vx) - 4 : 200
    const afslut = () => {
      if (cur && byg !== null) {
        const t = tom(joinText(cur.tekst))
        if (t) bygninger[byg].materialer.push({ titel: cur.titel, tekst: t })
      }
      cur = null
    }
    for (const l of omr) {
      const label = l.items.filter((i) => i.x < valueX)
      const vaerdi = l.items.filter((i) => i.x >= valueX)
      if (!vaerdi.length && label.length && l.text === l.text.toLocaleUpperCase('da-DK') && /[A-ZÆØÅ]/.test(l.text) && l.x < 70) {
        afslut()
        byg = findBygning(l.text)
        continue
      }
      if (byg === null) continue
      if (label.length && vaerdi.length) {
        afslut()
        cur = { titel: norm(joinItems(label)), tekst: [joinItems(vaerdi)] }
      } else if (vaerdi.length && cur) cur.tekst.push(joinItems(vaerdi))
      else if (label.length && cur && !vaerdi.length) {
        // Lang etiket over flere linjer
        cur.titel = norm(cur.titel + ' ' + joinItems(label))
      }
    }
    afslut()
  }

  if (!skader.length) advarsler.push('Der blev ikke fundet nogen skader i rapporten.')

  return {
    type,
    adresse: norm(adresse),
    postnr: am ? am[2] : null,
    by: am ? norm(am[3]) : null,
    lobenummer: tom(lobenummer),
    besigtiget,
    gyldig_fra: gm ? parseDato(gm[1]) : null,
    gyldig_til: gm ? parseDato(gm[2]) : null,
    ejendom,
    fagperson: { navn: hf(/^Bygningssagkyndig/), firma: hf(/^Firma/), adresse: hf(/^Adresse/), telefon: hf(/^Telefon/), email: hf(/^E-mail/), samarbejde },
    hustype,
    opmaerksomhed,
    tag_levetid,
    bygninger,
    bemaerkninger,
    skader,
    advarsler,
  }
}

// ---------------------------------------------------------------- Hjælpere til brødtekst

/** Deler linjer op i afsnit efter den lodrette afstand. Et sideskift midt i en sætning fortsætter afsnittet. */
function afsnit(ls: Line[]): string[] {
  const out: string[][] = []
  let prev: Line | null = null
  for (const l of ls) {
    const nyt = !prev || (l.page === prev.page ? l.y - prev.y > 20 : /[.:!?]$/.test(prev.text))
    if (nyt) out.push([l.text])
    else out[out.length - 1].push(l.text)
    prev = l
  }
  return out.map(joinText).filter(Boolean)
}

/** Blokke af linjer adskilt af et tydeligt mellemrum. */
function blokkeAf(ls: Line[]): Line[][] {
  const out: Line[][] = []
  let prev: Line | null = null
  for (const l of ls) {
    if (!prev || l.page !== prev.page || l.y - prev.y > 20) out.push([l])
    else out[out.length - 1].push(l)
    prev = l
  }
  return out
}

/**
 * Poster i en bemærkning. En bygnings navn står på sin egen linje og kommer foran posterne.
 * En post fortsætter på næste linje, hvis linjen er fyldt ud til højre.
 */
function posterAf(ls: Line[], bygninger: Map<string, number>, maxRight: number): string[] {
  const out: string[] = []
  let byg: string | null = null
  let cur: string[] | null = null
  let prev: Line | null = null
  const flush = () => {
    if (cur) out.push((byg ? `${byg}: ` : '') + joinText(cur))
    cur = null
  }
  for (const l of ls) {
    if (bygninger.has(l.text.toLocaleUpperCase('da-DK')) || (l.bold && l.text.length < 40)) {
      flush()
      byg = l.text
      prev = l
      continue
    }
    // "Bryggers: Inspektionslem ..." efter en afsluttet sætning er en ny post.
    const nyPost = /^[A-ZÆØÅ][^:]{0,45}: /.test(l.text) && prev !== null && /[.!?]$/.test(prev.text)
    const fortsaetter = cur && prev && !prev.bold && ((prev.right > maxRight - 70 && l.page === prev.page && !nyPost) || /:$/.test(prev.text))
    if (fortsaetter) cur!.push(l.text)
    else {
      flush()
      cur = [l.text]
    }
    prev = l
  }
  flush()
  return out
}
