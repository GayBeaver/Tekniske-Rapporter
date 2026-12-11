import { useEffect, useState } from 'react'
import { SaelgerSkema } from '../components/SaelgerSkema'
import { useAutosave } from '../hooks/useAutosave'
import { SAELGER_INTRO, status, tomSaelger } from '../lib/saelger'
import type { SaelgerData } from '../lib/types'

/**
 * Sælgers egen side (/s/<kode>): sælger udfylder sælgeroplysningerne uden at logge ind.
 * Svarene gemmes undervejs, så sælger kan lukke siden og fortsætte senere.
 * Siden taler kun med databasen gennem to funktioner (0010_saelger_link.sql), der kræver koden.
 */
interface Hentet {
  adresse: string | null
  postnr: string | null
  by: string | null
  firma: string | null
  svar: SaelgerData | null
  indsendt_at: string | null
  lukket: boolean
  fejl?: string
}

const URL_ = import.meta.env.VITE_SUPABASE_URL as string
const KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string

async function rpc<T>(fn: string, args: Record<string, unknown>): Promise<T> {
  const res = await fetch(`${URL_}/rest/v1/rpc/${fn}`, {
    method: 'POST',
    headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(args),
  })
  const body = await res.json().catch(() => null)
  if (!res.ok) throw new Error(body?.message ?? `Fejl ${res.status}`)
  return body as T
}

export function PublicSaelger({ kode }: { kode: string }) {
  const [data, setData] = useState<Hentet | null>(null)
  const [fejl, setFejl] = useState<string | null>(null)
  const [s, setS] = useState<SaelgerData>(tomSaelger())
  const [sendt, setSendt] = useState<string | null>(null)
  const [sender, setSender] = useState(false)

  useEffect(() => {
    document.title = 'Sælgeroplysninger'
    rpc<Hentet>('saelger_link_hent', { p_kode: kode })
      .then((d) => {
        if (d.fejl) return setFejl('Linket findes ikke. Tjek, at hele linket er kopieret, eller bed om et nyt.')
        setData(d)
        setS({ ...tomSaelger(), ...(d.svar ?? {}) })
        setSendt(d.indsendt_at)
      })
      .catch(() => setFejl('Siden kunne ikke hentes. Tjek din internetforbindelse, og prøv igen.'))
  }, [kode])

  const lukket = Boolean(data?.lukket)
  const auto = useAutosave(s, (v) => rpc('saelger_link_gem', { p_kode: kode, p_svar: v, p_indsend: false }), Boolean(data) && !lukket, 1500)

  if (fejl)
    return (
      <div className="main public-saelger">
        <p className="notice err">{fejl}</p>
      </div>
    )
  if (!data) return <div className="center muted">Indlæser…</div>

  const st = status(s)
  const update = (patch: Partial<SaelgerData>) => setS((prev) => ({ ...prev, ...patch }))

  async function send() {
    if (!st.underskrevet && !window.confirm('Du har ikke skrevet under. Vil du sende svarene alligevel?')) return
    setSender(true)
    try {
      await auto.flush()
      const r = await rpc<{ ok: boolean }>('saelger_link_gem', { p_kode: kode, p_svar: s, p_indsend: true })
      if (r.ok) setSendt(new Date().toISOString())
      window.scrollTo({ top: 0, behavior: 'smooth' })
    } catch (e) {
      window.alert(`Svarene kunne ikke sendes: ${e instanceof Error ? e.message : e}`)
    } finally {
      setSender(false)
    }
  }

  return (
    <div className="main public-saelger">
      <header className="ps-head">
        {data.firma && <div className="small muted">{data.firma}</div>}
        <h1>Sælgeroplysninger</h1>
        <p style={{ margin: 0 }}>
          {[data.adresse, [data.postnr, data.by].filter(Boolean).join(' ')].filter(Boolean).join(', ')}
        </p>
      </header>

      {lukket && <p className="notice">Linket er lukket, så svarene kan ikke længere rettes. Kontakt den bygningssagkyndige, hvis der er noget, du vil tilføje.</p>}
      {sendt && !lukket && (
        <p className="notice ok">
          Tak. Dine svar er sendt til {data.firma ?? 'den bygningssagkyndige'}. Du kan stadig rette i dem her og trykke "Send svarene" igen.
        </p>
      )}
      {!lukket && (
        <p className="notice">
          Svar så godt du kan. Dine svar gemmes undervejs, så du kan lukke siden og fortsætte senere via samme link. Tryk "Send svarene" nederst, når du er
          færdig.
        </p>
      )}
      <p className="small muted">{SAELGER_INTRO}</p>

      <SaelgerSkema s={s} update={update} locked={lukket} forSaelger />

      {!lukket && (
        <div className="ps-send">
          <span className="small muted">
            {st.besvaret} af {st.ialt} besvaret · {auto.state === 'saved' ? 'Gemt' : auto.state === 'error' ? 'Kunne ikke gemme – tjek nettet' : 'Gemmer …'}
          </span>
          <button type="button" className="btn primary big" disabled={sender} onClick={() => void send()}>
            {sender ? 'Sender …' : 'Send svarene'}
          </button>
        </div>
      )}
      <p className="small muted legal-links">
        <a href="/privatliv">Privatlivspolitik</a>
      </p>
    </div>
  )
}
