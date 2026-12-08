// Supabase Edge Function: "inviter"
//
// Sender invitationsmailen for en invitation, der allerede er oprettet i tabellen invitations
// (af firmaets administrator, eller af en platform-administrator via create_company).
// Mailen indeholder et link, der logger den nye bruger ind, hvorefter appen beder om navn og
// adgangskode. Det virker, selvom "Allow new users to sign up" er slået fra i Supabase.
//
// Kræver login (standard JWT-tjek). Læg op med: npm run deploy:inviter
// Kald: POST { invitation_id, redirect } → { sendt: true } eller { eksisterende: true }

import { createClient } from 'jsr:@supabase/supabase-js@2'

const VERSION = '1'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify({ ...(body as object), version: VERSION }), {
    status,
    headers: { ...cors, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  })
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors })
  if (req.method !== 'POST') return json({ error: 'Brug POST' }, 405)

  let invitationId = ''
  let redirect = ''
  try {
    const body = await req.json()
    invitationId = String(body?.invitation_id ?? '')
    redirect = String(body?.redirect ?? '')
  } catch {
    return json({ error: 'Ugyldig forespørgsel' }, 400)
  }
  if (!UUID.test(invitationId)) return json({ error: 'Ugyldig invitation' }, 400)

  const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false },
  })

  // Hvem kalder?
  const jwt = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
  const { data: caller, error: callerErr } = await db.auth.getUser(jwt)
  if (callerErr || !caller.user) return json({ error: 'Ikke logget ind' }, 401)
  const uid = caller.user.id

  const { data: inv, error: invErr } = await db
    .from('invitations')
    .select('id, company_id, email, accepted_at')
    .eq('id', invitationId)
    .maybeSingle()
  if (invErr) {
    console.error('invitations:', invErr.code, invErr.message)
    return json({ error: `Serverfejl (${invErr.code ?? 'ukendt'})` }, 500)
  }
  if (!inv || inv.accepted_at) return json({ error: 'Invitationen findes ikke eller er allerede brugt' }, 404)

  // Kun firmaets administratorer og platform-administratorer må sende.
  const [{ data: m }, { data: p }] = await Promise.all([
    db.from('memberships').select('role').eq('company_id', inv.company_id).eq('user_id', uid).maybeSingle(),
    db.from('platform_admins').select('user_id').eq('user_id', uid).maybeSingle(),
  ])
  if (m?.role !== 'admin' && !p) return json({ error: 'Du har ikke lov til at invitere til dette firma' }, 403)

  // Supabase tjekker selv redirect-adressen mod listen under Authentication → URL Configuration.
  const redirectTo = /^https?:\/\//.test(redirect) ? redirect : undefined
  const { error: sendErr } = await db.auth.admin.inviteUserByEmail(inv.email, { redirectTo })
  if (sendErr) {
    // Har personen allerede en konto, tages invitationen imod ved næste log ind.
    if (/already (been )?registered|already exists/i.test(sendErr.message)) return json({ eksisterende: true })
    console.error('inviteUserByEmail:', sendErr.message)
    return json({ error: `Mailen kunne ikke sendes: ${sendErr.message}` }, 502)
  }
  return json({ sendt: true })
})
