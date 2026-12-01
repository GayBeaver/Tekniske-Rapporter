import { anvendelse, tag, withLitra, ydervaeg } from '../lib/bbr'
import { formatDate } from '../lib/format'
import type { BbrData } from '../lib/types'

interface Props {
  bbr: BbrData | null | undefined
  loading: boolean
  error: string | null
  canFetch: boolean
  onFetch: () => void
}

export function BbrCard({ bbr, loading, error, canFetch, onFetch }: Props) {
  const rows = bbr ? withLitra(bbr.bygninger) : []
  return (
    <section className="card">
      <div className="card-head">
        <h2>Bygninger fra BBR</h2>
        {canFetch && (
          <button type="button" className="btn small" onClick={onFetch} disabled={loading}>
            {loading ? 'Henter…' : bbr ? 'Hent igen' : 'Hent BBR'}
          </button>
        )}
      </div>
      {error && <p className="notice err">{error}</p>}
      {bbr?.advarsel && <p className="notice warn">{bbr.advarsel}</p>}
      {!bbr && !loading && !error && (
        <p className="muted">
          {canFetch ? 'Vælg adressen fra listen, så hentes BBR automatisk.' : 'Vælg en adresse fra søgningen for at hente BBR.'}
        </p>
      )}
      {bbr && rows.length === 0 && <p className="muted">BBR har ingen bygninger registreret på adressen.</p>}
      {rows.length > 0 && (
        <table className="simple-table bbr-table">
          <thead>
            <tr>
              <th>Litra</th>
              <th>Anvendelse</th>
              <th>Opført</th>
              <th>Areal</th>
              <th>Tag</th>
              <th>Ydervægge</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((b) => (
              <tr key={b.id_lokalId}>
                <td>
                  <strong>{b.litra}</strong>
                </td>
                <td>{anvendelse(b.byg021BygningensAnvendelse)}</td>
                <td>
                  {b.byg026Opfoerelsesaar ?? ''}
                  {b.byg027OmTilbygningsaar ? <div className="muted small">ombygget {b.byg027OmTilbygningsaar}</div> : null}
                </td>
                <td>{b.byg038SamletBygningsareal ? `${b.byg038SamletBygningsareal} m²` : ''}</td>
                <td>{tag(b.byg033Tagdaekningsmateriale)}</td>
                <td>{ydervaeg(b.byg032YdervaeggensMateriale)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {bbr && <p className="muted small">Hentet {formatDate(bbr.hentet)} fra BBR via Datafordeleren.</p>}
    </section>
  )
}
