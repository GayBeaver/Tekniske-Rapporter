// Supabase Edge Function: "bbr"
//
// Henter bygninger og BFE-nummer fra BBR (Datafordeleren) for et husnummer fra DAR.
// API-nøglen til Datafordeleren ligger som hemmelighed på serveren (DATAFORDELER_API_KEY)
// og kommer aldrig ud i appen. Kun loggede brugere kan kalde funktionen (JWT-tjek er slået til).
//
// Kald fra appen: supabase.functions.invoke('bbr', { body: { husnummerId } })
// Kan også søge adresser via Adressevælgeren: { soeg: "Skovvej 12" } (bruges kun hvis browseren ikke selv kan).

// Versionen vises i appen, så man kan se om den nyeste udgave er lagt op i Supabase.
// Husk at opdatere BBR_FUNKTION_VERSION i src/lib/address.ts samtidig.
const VERSION = '6'

const BBR_URL = 'https://graphql.datafordeler.dk/BBR/v3'
const DAR_URL = 'https://graphql.datafordeler.dk/DAR/v3'
const ADRESSEVAELGER = 'https://adressevaelger.dk'
const ADRESSEVAELGER_TOKEN = Deno.env.get('ADRESSEVAELGER_TOKEN') ?? 'adressevaelger123'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify({ ...(body as object), version: VERSION }), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

function asciiJson(value: unknown) {
  return JSON.stringify(value).replace(/[\u0080-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
}

async function gql(query: string, variables: Record<string, unknown>, url = BBR_URL) {
  // trim(): en nøgle sat ind med mellemrum eller linjeskift til sidst giver ellers 401.
  const key = Deno.env.get('DATAFORDELER_API_KEY')?.trim()
  if (!key) throw new Error('Serveren mangler hemmeligheden DATAFORDELER_API_KEY. Se README, afsnittet om BBR.')
  const res = await fetch(`${url}?apiKey=${encodeURIComponent(key)}`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    // BBR-feltnavne indeholder æ/ø/å (fx byg026Opførelsesår). Datafordeleren læser ikke rå UTF-8
    // korrekt, så alle tegn uden for ASCII sendes som \uXXXX i JSON, ligesom Pythons json.dumps gør.
    body: asciiJson({ query, variables }),
    signal: AbortSignal.timeout(15_000),
  })
  const text = await res.text()
  if (res.status === 401 || res.status === 403) {
    throw new Error(
      `Datafordeleren afviste API-nøglen (HTTP ${res.status}). En ny nøgle virker først efter 15 minutter. Ellers så tjek, at hele nøglen er sat ind som DATAFORDELER_API_KEY under Edge Functions → Secrets.`,
    )
  }
  let body: { data?: Record<string, { nodes: Record<string, unknown>[] }>; errors?: { message: string }[] }
  try {
    body = JSON.parse(text)
  } catch {
    throw new Error(`Uventet svar fra Datafordeleren (HTTP ${res.status}): ${text.slice(0, 200)}`)
  }
  if (body.errors?.length) throw new Error(`Datafordeleren: ${body.errors.map((e) => e.message).join('; ')}`)
  return body.data ?? {}
}

// GraphQL-navne kan kun indeholde A-Z, 0-9 og _, så Datafordeleren staver æ/ø/å som ae/oe/aa.
const BYGNING_FELTER = `
  id_lokalId
  status
  kommunekode
  grund
  byg007Bygningsnummer
  byg021BygningensAnvendelse
  byg026Opfoerelsesaar
  byg027OmTilbygningsaar
  byg032YdervaeggensMateriale
  byg033Tagdaekningsmateriale
  byg036AsbestholdigtMateriale
  byg038SamletBygningsareal
  byg039BygningensSamledeBoligAreal
  byg041BebyggetAreal
`

// Ekstra oplysninger (etager, varme, vand og afløb). Hentes for sig, så en fejl her aldrig
// forhindrer de vigtigste data (areal, opførelsesår, tag og ydervægge) i at komme frem.
const EKSTRA_FELTER = `
  id_lokalId
  byg054AntalEtager
  byg056Varmeinstallation
  byg057Opvarmningsmiddel
  byg058SupplerendeVarme
  byg030Vandforsyning
  byg031Afloebsforhold
`

// BBR-status for bygninger, der ikke findes mere (nedrevet / bortfaldet).
const UDGAAET = new Set(['4', '10', '11'])

// Datafordeleren tillader kun ét rodfelt pr. forespørgsel, så bygninger og grunde hentes hver for sig.
const BYGNING_QUERY = `query Byg($id: String!, $t: DafDateTime!) {
  BBR_Bygning(first: 100, virkningstid: $t, registreringstid: $t, where: { husnummer: { eq: $id } }) {
    nodes { ${BYGNING_FELTER} }
  }
}`

const EKSTRA_QUERY = `query BygEkstra($id: String!, $t: DafDateTime!) {
  BBR_Bygning(first: 100, virkningstid: $t, registreringstid: $t, where: { husnummer: { eq: $id } }) {
    nodes { ${EKSTRA_FELTER} }
  }
}`

const GRUND_QUERY = `query Grund($id: String!, $t: DafDateTime!) {
  BBR_Grund(first: 20, virkningstid: $t, registreringstid: $t, where: { husnummer: { eq: $id } }) {
    nodes { id_lokalId kommunekode bestemtFastEjendom }
  }
}`

async function hentBbr(husnummerId: string) {
  const t = new Date().toISOString()
  const advarsel: string | null = null
  const [bygData, grundData, ekstraData] = await Promise.all([
    gql(BYGNING_QUERY, { id: husnummerId, t }),
    gql(GRUND_QUERY, { id: husnummerId, t }),
    gql(EKSTRA_QUERY, { id: husnummerId, t }).catch((e) => {
      console.warn('Ekstra BBR-felter kunne ikke hentes:', e instanceof Error ? e.message : e)
      return {} as Record<string, { nodes: Record<string, unknown>[] }>
    }),
  ])
  const ekstra = new Map((ekstraData.BBR_Bygning?.nodes ?? []).map((n) => [String(n.id_lokalId), n]))
  const bygninger = (bygData.BBR_Bygning?.nodes ?? [])
    .filter((b) => !UDGAAET.has(String(b.status ?? '')))
    .map((b) => ({ ...(ekstra.get(String(b.id_lokalId)) ?? {}), ...b }))
  const grunde = grundData.BBR_Grund?.nodes ?? []

  // BFE-nummer: grund -> bestemt fast ejendom (BBR_Ejendomsrelation) -> bfeNummer
  const ejendomIds = [...new Set(grunde.map((g) => String(g.bestemtFastEjendom ?? '')))].filter((x) => UUID.test(x))
  let bfe: number[] = []
  if (ejendomIds.length) {
    const rel = await gql(
      // Id'erne er tjekket som UUID ovenfor, så de kan sættes direkte ind i forespørgslen.
      `query Ejd($t: DafDateTime!) {
        BBR_Ejendomsrelation(first: 20, virkningstid: $t, registreringstid: $t, where: { id_lokalId: { in: ${JSON.stringify(ejendomIds)} } }) {
          nodes { id_lokalId bfeNummer }
        }
      }`,
      { t },
    )
    bfe = [...new Set((rel.BBR_Ejendomsrelation?.nodes ?? []).map((r) => r.bfeNummer as number).filter(Boolean))]
  }

  const kommunekode = (bygninger[0]?.kommunekode ?? grunde[0]?.kommunekode ?? null) as string | null
  return { hentet: t, kommunekode, bfe_nr: bfe.length ? String(bfe[0]) : null, alle_bfe: bfe, bygninger, advarsel }
}

/** Vejnavne der begynder med teksten (DAR). Bruges når Adressevælgerens fonetiske søgning ikke finder noget endnu. */
async function vejePrefix(tekst: string) {
  // DAR sammenligner med store/små bogstaver, så første bogstav gøres stort som i registret.
  const prefix = tekst.charAt(0).toLocaleUpperCase('da') + tekst.slice(1)
  const t = new Date().toISOString()
  const data = await gql(
    `query Veje($p: String!, $t: DafDateTime!) {
      DAR_NavngivenVej(first: 50, virkningstid: $t, registreringstid: $t, where: { vejnavn: { startsWith: $p } }) {
        nodes { vejnavn status }
      }
    }`,
    { p: prefix, t },
    DAR_URL,
  )
  // Status 4 og 5 = nedlagt/henlagt
  const navne = (data.DAR_NavngivenVej?.nodes ?? [])
    .filter((v) => !['4', '5'].includes(String(v.status ?? '')))
    .map((v) => String(v.vejnavn ?? ''))
    .filter(Boolean)
  return { veje: [...new Set(navne)].sort((a, b) => a.localeCompare(b, 'da')).slice(0, 10) }
}

async function soeg(tekst: string) {
  const url = `${ADRESSEVAELGER}/soeg?${new URLSearchParams({ tekst, maal: 'husnummer,navngivenvejpostnummer', maksimum: '10', token: ADRESSEVAELGER_TOKEN })}`
  const res = await fetch(url, { headers: { Accept: 'application/json' }, signal: AbortSignal.timeout(8_000) })
  if (!res.ok) throw new Error(`Adressevælgeren svarede HTTP ${res.status}`)
  return await res.json()
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Brug POST' }, 405)
  try {
    const body = await req.json().catch(() => ({}))
    if (typeof body.vejprefix === 'string') {
      const tekst = body.vejprefix.trim()
      if (tekst.length < 2 || tekst.length > 60 || /["\\]/.test(tekst)) return json({ error: 'Ugyldig søgetekst' }, 400)
      return json(await vejePrefix(tekst))
    }
    if (typeof body.soeg === 'string') {
      const tekst = body.soeg.trim()
      if (tekst.length < 2 || tekst.length > 120) return json({ error: 'Søgeteksten skal være 2-120 tegn' }, 400)
      return json(await soeg(tekst))
    }
    const id = String(body.husnummerId ?? '')
    if (!UUID.test(id)) return json({ error: 'husnummerId skal være et DAR-id (UUID)' }, 400)
    return json(await hentBbr(id))
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    console.error(msg)
    return json({ error: msg }, 502)
  }
})
