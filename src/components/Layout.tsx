import { useEffect, useState, type ReactNode } from 'react'
import { NavLink } from 'react-router-dom'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useAuth } from '../auth/AuthProvider'
import { subscribeSync, type SyncState } from '../lib/sync'

export function Layout({ children }: { children: ReactNode }) {
  const { companies, activeCompany, setActiveCompany, profile } = useAuth()
  const online = useOnline()
  const [sync, setSync] = useState<SyncState | null>(null)
  useEffect(() => {
    const unsub = subscribeSync(setSync)
    return () => {
      unsub()
    }
  }, [])

  const {
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  let syncText = 'Synkroniseret'
  let syncClass = 'ok'
  if (!online) {
    syncText = sync?.pending ? `Offline · ${sync.pending} venter` : 'Offline'
    syncClass = 'warn'
  } else if (sync?.running) {
    syncText = sync.progress?.total ? `Sender ${sync.progress.done}/${sync.progress.total}` : 'Synkroniserer…'
  } else if (sync?.error) {
    syncText = 'Synk-fejl'
    syncClass = 'err'
  } else if (sync?.pending) {
    syncText = `${sync.pending} venter`
    syncClass = 'warn'
  }

  return (
    <div className="app">
      <header className="topbar">
        <NavLink to="/" className="brand">
          <img src="/icon.svg" alt="" />
          Tekniske Rapporter
        </NavLink>
        {companies.length > 1 ? (
          <select
            className="company-select"
            aria-label="Vælg firma"
            value={activeCompany?.id}
            onChange={(e) => void setActiveCompany(e.target.value)}
          >
            {companies.map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </select>
        ) : (
          <span className="company-name">{activeCompany?.name}</span>
        )}
        <span className="spacer" />
        <NavLink to="/synk" className={`sync-pill ${syncClass}`} title={sync?.error ?? 'Se hvad der venter, og synkronisér nu'}>
          {syncText}
        </NavLink>
        <nav className="nav">
          <NavLink to="/" end>
            Sager
          </NavLink>
          <NavLink to="/skadestekster">Skadestekster</NavLink>
          <NavLink to="/indstillinger" title={profile?.full_name ?? ''}>
            Indstillinger
          </NavLink>
        </nav>
      </header>
      {needRefresh && (
        <div className="banner">
          Der er en ny version af appen.{' '}
          <button className="btn small" onClick={() => void updateServiceWorker(true)}>
            Opdater nu
          </button>
        </div>
      )}
      <main className="main">{children}</main>
    </div>
  )
}

function useOnline() {
  const [online, setOnline] = useState(navigator.onLine)
  useEffect(() => {
    const on = () => setOnline(true)
    const off = () => setOnline(false)
    window.addEventListener('online', on)
    window.addEventListener('offline', off)
    return () => {
      window.removeEventListener('online', on)
      window.removeEventListener('offline', off)
    }
  }, [])
  return online
}
