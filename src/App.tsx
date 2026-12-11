import { Navigate, Route, Routes } from 'react-router-dom'
import { useAuth } from './auth/AuthProvider'
import { Layout } from './components/Layout'
import { LoginPage } from './pages/LoginPage'
import { MfaChallengePage } from './pages/MfaChallengePage'
import { OnboardingPage } from './pages/OnboardingPage'
import { SetPasswordPage } from './pages/SetPasswordPage'
import { CaseListPage } from './pages/CaseListPage'
import { CaseEditPage } from './pages/CaseEditPage'
import { SettingsPage } from './pages/SettingsPage'
import { DamagesPage } from './pages/DamagesPage'
import { DamageEditPage } from './pages/DamageEditPage'
import { ReportPage } from './pages/ReportPage'
import { SaelgerPage } from './pages/SaelgerPage'
import { IndholdPage } from './pages/IndholdPage'
import { SkadeteksterPage } from './pages/SkadeteksterPage'
import { SyncPage } from './pages/SyncPage'
import { VisuelPage } from './pages/VisuelPage'
import { ImportPage } from './pages/ImportPage'

export function App() {
  const { loading, session, needsMfa, needsPassword, companies } = useAuth()

  if (loading) return <div className="center muted">Indlæser…</div>
  if (!session) return <LoginPage />
  if (needsMfa) return <MfaChallengePage />
  if (needsPassword) return <SetPasswordPage />
  if (companies.length === 0) return <OnboardingPage />

  return (
    <Layout>
      <Routes>
        <Route path="/" element={<CaseListPage />} />
        <Route path="/sager/ny" element={<CaseEditPage />} />
        <Route path="/sager/fra-pdf" element={<ImportPage />} />
        <Route path="/sager/:id" element={<CaseEditPage />} />
        <Route path="/sager/:id/skader" element={<DamagesPage />} />
        <Route path="/sager/:id/skader/:damageId" element={<DamageEditPage />} />
        <Route path="/sager/:id/rapport" element={<ReportPage />} />
        <Route path="/sager/:id/saelger" element={<SaelgerPage />} />
        <Route path="/sager/:id/indhold" element={<IndholdPage />} />
        <Route path="/sager/:id/visuel" element={<VisuelPage />} />
        <Route path="/skadestekster" element={<SkadeteksterPage />} />
        <Route path="/indstillinger" element={<SettingsPage />} />
        <Route path="/synk" element={<SyncPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </Layout>
  )
}
