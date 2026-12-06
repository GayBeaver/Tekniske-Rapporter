import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import {
  createSaelgerLink,
  fetchSaelgerLink,
  fletSaelgerSvar,
  harNyeSvar,
  markHentet,
  saelgerLinkUrl,
  setSaelgerLinkStatus,
  type SaelgerLink,
} from '../lib/saelgerLink'
import { status } from '../lib/saelger'
import type { SaelgerData } from '../lib/types'

const tid = (iso: string) =>
  new Date(iso).toLocaleString('da-DK', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })

/**
 * Send et link til sælger, så sælger selv kan udfylde sælgeroplysningerne, og hent svarene ind.
 * Har sælger sendt svarene, hentes de ind af sig selv, når siden åbnes.
 */
export function SaelgerLinkCard({
  caseId,
  companyId,
  address,
  s,
  locked,
  onHent,
}: {
  caseId: string
  companyId: string
  address: string | null
  s: SaelgerData
  locked: boolean
  onHent: (merged: SaelgerData) => void
}) {
  const [link, setLink] = useState<SaelgerLink | null | undefined>(undefined)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [info, setInfo] = useState<string | null>(null)
  const [qr, setQr] = useState<string | null>(null)
  const [visQr, setVisQr] = useState(false)
  const sRef = useRef(s)
  sRef.current = s
  const autoHentet = useRef(false)

  const url = link ? saelgerLinkUrl(link.kode) : null

  async function hent(l: SaelgerLink, auto = false) {
    if (!l.svar) return
    const merged = fletSaelgerSvar(sRef.current, l.svar)
    onHent(merged)
    setLink(await markHentet(l))
    const st = status(merged)
    setInfo(`${auto ? 'Sælgers svar er hentet ind af sig selv' : 'Sælgers svar er hentet ind'}: ${st.besvaret} af ${st.ialt} besvaret${st.underskrevet ? ', underskrevet' : ''}.`)
  }

  useEffect(() => {
    if (!navigator.onLine) {
      setLink(null)
      return
    }
    let stop = false
    fetchSaelgerLink(caseId)
      .then(async (l) => {
        if (stop) return
        setLink(l)
        // Har sælger trykket "Send svarene", siden vi sidst hentede, hentes de ind med det samme.
        if (l && !locked && !autoHentet.current && l.indsendt_at && (!l.hentet_at || l.indsendt_at > l.hentet_at)) {
          autoHentet.current = true
          await hent(l, true)
        }
      })
      .catch((e) => !stop && (setLink(null), setError(e instanceof Error ? e.message : String(e))))
    return () => {
      stop = true
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [caseId])

  useEffect(() => {
    if (url) void QRCode.toDataURL(url, { margin: 1, width: 480, color: { dark: '#2a2521', light: '#ffffff' } }).then(setQr)
  }, [url])

  const run = (fn: () => Promise<void>) => {
    setBusy(true)
    setError(null)
    setInfo(null)
    fn()
      .catch((e) => setError(e instanceof Error ? e.message : String(e)))
      .finally(() => setBusy(false))
  }

  const tekst = `Hej. Udfyld venligst sælgeroplysningerne til tilstandsrapporten for ${address ?? 'din bolig'} her: ${url}`

  async function del() {
    if (!url) return
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Sælgeroplysninger', text: tekst })
        return
      } catch (e) {
        if ((e as Error).name === 'AbortError') return
      }
    }
    await kopier()
  }

  async function kopier() {
    if (!url) return
    try {
      await navigator.clipboard.writeText(url)
      setInfo('Linket er kopieret. Sæt det ind i en sms eller mail til sælger.')
    } catch {
      window.prompt('Kopiér linket:', url)
    }
  }

  if (link === undefined) return null

  return (
    <section className="card saelger-link">
      <div className="card-head">
        <h2>Lad sælger udfylde selv</h2>
        {link && harNyeSvar(link) && !locked && (
          <button type="button" className="btn primary" disabled={busy} onClick={() => run(() => hent(link))}>
            Hent sælgers svar
          </button>
        )}
      </div>
      {error && <p className="notice err">{error}</p>}
      {info && <p className="notice ok">{info}</p>}

      {!link && (
        <>
          <p className="muted" style={{ marginTop: 0 }}>
            Send et link, så sælger kan svare på sin egen telefon eller computer. Svarene kommer ind her på sagen, når sælger har sendt dem.
          </p>
          {!locked && (
            <button
              type="button"
              className="btn primary big"
              disabled={busy || !navigator.onLine}
              onClick={() => run(async () => setLink(await createSaelgerLink(caseId, companyId, sRef.current)))}
            >
              {busy ? 'Laver link …' : 'Lav link til sælger'}
            </button>
          )}
          {!navigator.onLine && <p className="small muted">Linket kan kun laves med net.</p>}
        </>
      )}

      {link && url && (
        <>
          <p className="small" style={{ marginTop: 0 }}>
            {link.status === 'lukket'
              ? 'Linket er lukket. Sælger kan ikke længere svare.'
              : link.indsendt_at
                ? `Sælger sendte svarene ${tid(link.indsendt_at)}.`
                : link.gemt_at
                  ? `Sælger er i gang (sidst gemt ${tid(link.gemt_at)}) men har ikke sendt endnu.`
                  : link.aabnet_at
                    ? `Sælger har åbnet linket ${tid(link.aabnet_at)}.`
                    : 'Sælger har ikke åbnet linket endnu.'}
            {link.hentet_at ? ` Sidst hentet ind ${tid(link.hentet_at)}.` : ''}
          </p>
          <div className="link-row">
            <input readOnly value={url} onFocus={(e) => e.target.select()} aria-label="Link til sælger" />
          </div>
          <div className="row-gap">
            <button type="button" className="btn primary" onClick={() => void del()}>
              Send link …
            </button>
            <a className="btn" href={`mailto:?subject=${encodeURIComponent(`Sælgeroplysninger – ${address ?? ''}`)}&body=${encodeURIComponent(tekst)}`}>
              E-mail
            </a>
            <a className="btn" href={`sms:?&body=${encodeURIComponent(tekst)}`}>
              SMS
            </a>
            <button type="button" className="btn" onClick={() => void kopier()}>
              Kopiér
            </button>
            {qr && (
              <button type="button" className="btn" onClick={() => setVisQr(!visQr)}>
                {visQr ? 'Skjul QR-kode' : 'QR-kode'}
              </button>
            )}
            {link.gemt_at && !harNyeSvar(link) && !locked && (
              <button type="button" className="btn" disabled={busy} onClick={() => run(() => hent(link))}>
                Hent svarene igen
              </button>
            )}
            {!locked && (
              <button
                type="button"
                className="link small"
                disabled={busy}
                onClick={() => run(async () => setLink(await setSaelgerLinkStatus(link, link.status === 'aktiv' ? 'lukket' : 'aktiv')))}
              >
                {link.status === 'aktiv' ? 'Luk linket' : 'Åbn linket igen'}
              </button>
            )}
          </div>
          {visQr && qr && (
            <div className="qr-box">
              <img src={qr} alt="QR-kode til sælgers link" />
              <p className="small muted">Sælger kan scanne koden med mobilen.</p>
            </div>
          )}
        </>
      )}
    </section>
  )
}
