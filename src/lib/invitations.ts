import { supabase } from './supabase'

/**
 * Send invitationsmailen for en oprettet invitation (Edge Function "inviter").
 * Returnerer en tekst til brugeren. Kaster en fejl, hvis mailen ikke kunne sendes.
 */
export async function sendInvitation(invitationId: string): Promise<string> {
  const { data, error } = await supabase.functions.invoke('inviter', {
    body: { invitation_id: invitationId, redirect: window.location.origin },
  })
  if (error) {
    // Prøv at hente funktionens egen fejltekst.
    let msg = error.message
    try {
      const body = await (error as { context?: Response }).context?.json()
      if (body?.error) msg = body.error
    } catch {
      /* ingen tekst */
    }
    if (/failed to send a request|not found|404/i.test(msg)) {
      msg = 'Funktionen "inviter" er ikke lagt op i Supabase endnu (npm run deploy:inviter).'
    }
    throw new Error(msg)
  }
  if (data?.eksisterende) return 'Personen har allerede en konto og får adgang ved næste log ind.'
  return 'Invitation sendt pr. e-mail.'
}
