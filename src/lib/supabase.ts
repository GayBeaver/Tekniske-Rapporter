import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { isConfigured } from './config'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

export { isConfigured }

/**
 * Kom brugeren hertil fra et invitations- eller nulstillingslink, skal de vælge adgangskode.
 * Linket har type=invite eller type=recovery i adressen, som Supabase fjerner, når det har
 * logget brugeren ind. Derfor læses den her, før klienten oprettes, og huskes til koden er valgt.
 */
const LINK_TYPE = new URLSearchParams(window.location.hash.slice(1)).get('type')
if (LINK_TYPE === 'invite' || LINK_TYPE === 'recovery') localStorage.setItem('skal-vaelge-kode', LINK_TYPE)

export function passwordReason(): 'invite' | 'recovery' | null {
  const v = localStorage.getItem('skal-vaelge-kode')
  return v === 'invite' || v === 'recovery' ? v : null
}
export function clearPasswordReason() {
  localStorage.removeItem('skal-vaelge-kode')
}

export const supabase: SupabaseClient = isConfigured
  ? createClient(url!, key!, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true },
    })
  : (null as unknown as SupabaseClient)
