// Supabase Edge Function: "visuel"
//
// Køberens side af den visuelle tilstandsrapport (/r/<kode>) henter sine data her.
// Funktionen kan kaldes UDEN login (læg den op med --no-verify-jwt). Den slår koden op med
// serverens egen nøgle, udleverer kun aktive rapporter, der ikke er udløbet, og giver
// kortlivede links til fotos i den private bucket 'visuel'. Tabellen public_reports kan
// ikke læses af ikke-loggede brugere direkte.
//
// Kald: POST { kode } → { snapshot, fotos, udloeber }

import { createClient } from 'jsr:@supabase/supabase-js@2'

const VERSION = '2'
const LINK_TIMER = 6 // signerede foto-links virker i 6 timer
const KODE = /^[A-Za-z0-9_-]{20,64}$/

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify({ ...(body as object), version: VERSION }), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  })
}

interface Snapshot {
  forside: string | null
  skader: { fotos: { id: string }[] }[]
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Brug POST' }, 405)

  let kode = ''
  try {
    kode = String((await req.json())?.kode ?? '')
  } catch {
    return json({ error: 'Ugyldig forespørgsel' }, 400)
  }
  // Samme svar for ukendt, tilbagekaldt og udløbet, så man ikke kan gætte sig til koder.
  const ikkeFundet = () => json({ error: 'Rapporten findes ikke, er udløbet eller er trukket tilbage.' }, 404)
  if (!KODE.test(kode)) return ikkeFundet()

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })
  const { data: r, error } = await db
    .from('public_reports')
    .select('id, case_id, company_id, status, snapshot, udloeber')
    .eq('kode', kode)
    .maybeSingle()
  if (error) {
    // Detaljen vises kun i Supabase under Edge Functions → visuel → Logs, ikke for køberen.
    console.error('public_reports:', error.code, error.message)
    const hint = /permission denied/i.test(error.message) ? ' Kør supabase/migrations/0009_visuel_service_role.sql.' : ''
    return json({ error: `Serverfejl (${error.code ?? 'ukendt'}).${hint}` }, 500)
  }
  if (!r || r.status !== 'aktiv' || (r.udloeber && new Date(r.udloeber) < new Date())) return ikkeFundet()

  const snap = r.snapshot as Snapshot
  const base = `${r.company_id}/${r.case_id}`
  const ids = [...new Set(snap.skader.flatMap((s) => s.fotos.map((f) => f.id)))]
  const paths: string[] = []
  for (const id of ids) paths.push(`${base}/w/${id}.jpg`, `${base}/t/${id}.jpg`)
  if (snap.forside === 'upload') paths.push(`${base}/forside.jpg`)

  const fotos: Record<string, { stor: string; lille: string }> = {}
  if (paths.length) {
    const { data: signed, error: signErr } = await db.storage.from('visuel').createSignedUrls(paths, LINK_TIMER * 3600)
    if (signErr) console.error('fotos:', signErr.message)
    const url = new Map((signed ?? []).filter((s) => s.signedUrl).map((s) => [s.path, s.signedUrl]))
    for (const id of ids) {
      const stor = url.get(`${base}/w/${id}.jpg`)
      if (stor) fotos[id] = { stor, lille: url.get(`${base}/t/${id}.jpg`) ?? stor }
    }
    const f = url.get(`${base}/forside.jpg`)
    if (f) fotos.forside = { stor: f, lille: f }
  }

  // Tæl visningen. En fejl her må ikke forhindre køberen i at se rapporten.
  await db.rpc('public_report_viewed', { p_id: r.id }).then(() => {}, () => {})

  return json({ snapshot: r.snapshot, fotos, udloeber: r.udloeber })
})
