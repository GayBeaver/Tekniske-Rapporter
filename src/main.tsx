import { lazy, StrictMode, Suspense } from 'react'
import { createRoot } from 'react-dom/client'
import { SetupPage } from './pages/SetupPage'
import { isConfigured } from './lib/config'
import { requestPersistentStorage } from './lib/storage'
import '@fontsource-variable/inter'
import '@fontsource/gelasio/400.css'
import '@fontsource/gelasio/500.css'
import './styles.css'

// Appen og køberens visuelle rapport (/r/<kode>) indlæses hver for sig, så køberen
// kun henter den lille rapportside og ikke login, lokal database og synk.
const AppRoot = lazy(() => import('./AppRoot'))
const PublicReport = lazy(() => import('./visuel/PublicReport').then((m) => ({ default: m.PublicReport })))
const PublicSaelger = lazy(() => import('./saelger/PublicSaelger').then((m) => ({ default: m.PublicSaelger })))
const PrivatlivPage = lazy(() => import('./privatliv/PrivatlivPage').then((m) => ({ default: m.PrivatlivPage })))
const privatliv = /^\/privatliv\/?$/.test(window.location.pathname)
const kode = /^\/r\/([A-Za-z0-9_-]+)\/?$/.exec(window.location.pathname)?.[1]
// Sælgers link til at udfylde sælgeroplysningerne (/s/<kode>), også uden login.
const saelgerKode = /^\/s\/([A-Za-z0-9_-]+)\/?$/.exec(window.location.pathname)?.[1]

// Uden fast lager kan browseren slette offline-data, der ikke er sendt endnu. Køberens rapport har ingen offline-data.
if (!kode && !saelgerKode && !privatliv) void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {privatliv ? (
      <Suspense fallback={<div className="center muted">Indlæser…</div>}>
        <PrivatlivPage />
      </Suspense>
    ) : !isConfigured ? (
      <SetupPage />
    ) : (
      <Suspense fallback={<div className="center muted">Indlæser…</div>}>{kode ? <PublicReport kode={kode} /> : saelgerKode ? <PublicSaelger kode={saelgerKode} /> : <AppRoot />}</Suspense>
    )}
  </StrictMode>,
)
