// Supabase Edge Function: "bbr"
//
// Henter bygninger og BFE-nummer fra BBR (Datafordeleren) for et husnummer fra DAR.
// API-nøglen til Datafordeleren ligger som hemmelighed på serveren (DATAFORDELER_API_KEY)
// og kommer aldrig ud i appen. Kun loggede brugere kan kalde funktionen (JWT-tjek er slået til).
//
// Kald fra appen: supabase.functions.invoke('bbr', { body: { husnummerId } })
// Kan også søge adresser via Adressevælgeren: { soeg: "Skovvej 12" } (bruges kun hvis browseren ikke selv kan).

const BBR_URL = 'https://graphql.datafordeler.dk/BBR/v3'
const ADRESSEVAELGER = 'https://adressevaelger.dk'
const ADRESSEVAELGER_TOKEN = Deno.env.get('ADRESSEVAELGER_TOKEN') ?? 'adressevaelger123'
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } })
}

function asciiJson(value: unknown) {
  return JSON.stringify(value).replace(/[\u0080-\uffff]/g, (c) => '\\u' + c.charCodeAt(0).toString(16).padStart(4, '0'))
}

async function gql(query: string, variables: Record<string, unknown>) {
  // trim(): en nøgle sat ind med mellemrum eller linjeskift til sidst giver ellers 401.
  const key = Deno.env.get('DATAFORDELER_API_KEY')?.trim()
  if (!key) throw new Error('Serveren mangler hemmeligheden DATAFORDELER_API_KEY. Se README, afsnittet om BBR.')
  const res = await fetch(`${BBR_URL}?apiKey=${encodeURIComponent(key)}`, {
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

const BYGNING_FELTER = `
  id_lokalId
  status
  kommunekode
  grund
  byg007Bygningsnummer
  byg021BygningensAnvendelse
  byg026Opførelsesår
  byg032YdervæggensMateriale
  byg033Tagdækningsmateriale
  byg038SamletBygningsareal
  byg039BygningensSamledeBoligAreal
  byg041BebyggetAreal
`

// BBR-status for bygninger, der ikke findes mere (nedrevet / bortfaldet).
const UDGAAET = new Set(['4', '10', '11'])

// Reserve uden æ/ø/å, hvis Datafordeleren alligevel ikke kan læse dem (så mangler opført, tag og ydervægge).
const BYGNING_FELTER_ASCII = BYGNING_FELTER.split('\n').filter((l) => !/[^\x00-\x7f]/.test(l)).join('\n')

const bbrQuery = (felter: string) => `query Bbr($id: String!, $t: DafDateTime!) {
  BBR_Bygning(first: 100, virkningstid: $t, registreringstid: $t, where: { husnummer: { eq: $id } }) {
    nodes { ${felter} }
  }
  BBR_Grund(first: 20, virkningstid: $t, registreringstid: $t, where: { husnummer: { eq: $id } }) {
    nodes { id_lokalId kommunekode bestemtFastEjendom }
  }
}`

async function hentBbr(husnummerId: string) {
  const t = new Date().toISOString()
  let data
  let advarsel: string | null = null
  try {
    data = await gql(bbrQuery(BYGNING_FELTER), { id: husnummerId, t })
  } catch (e) {
    if (!/unexpected character/i.test(String(e))) throw e
    console.error('Felter med æ/ø/å blev afvist, prøver uden:', String(e))
    data = await gql(bbrQuery(BYGNING_FELTER_ASCII), { id: husnummerId, t })
    advarsel = 'Opførelsesår, tag og ydervægge kunne ikke hentes fra BBR lige nu.'
  }
  const bygninger = (data.BBR_Bygning?.nodes ?? []).filter((b) => !UDGAAET.has(String(b.status ?? '')))
  const grunde = data.BBR_Grund?.nodes ?? []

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
