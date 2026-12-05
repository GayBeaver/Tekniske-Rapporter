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
const kode = /^\/r\/([A-Za-z0-9_-]+)\/?$/.exec(window.location.pathname)?.[1]

// Uden fast lager kan browseren slette offline-data, der ikke er sendt endnu. Køberens rapport har ingen offline-data.
if (!kode) void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {!isConfigured ? (
      <SetupPage />
    ) : (
      <Suspense fallback={<div className="center muted">Indlæser…</div>}>{kode ? <PublicReport kode={kode} /> : <AppRoot />}</Suspense>
    )}
  </StrictMode>,
)
