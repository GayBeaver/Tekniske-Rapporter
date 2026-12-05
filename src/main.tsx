import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import { App } from './App'
import { AuthProvider } from './auth/AuthProvider'
import { SetupPage } from './pages/SetupPage'
import { isConfigured } from './lib/supabase'
import { requestPersistentStorage } from './lib/storage'
import '@fontsource-variable/inter'
import '@fontsource/gelasio/400.css'
import '@fontsource/gelasio/500.css'
import './styles.css'

// Uden fast lager kan browseren slette offline-data, der ikke er sendt endnu.
void requestPersistentStorage()

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {isConfigured ? (
      <BrowserRouter>
        <AuthProvider>
          <App />
        </AuthProvider>
      </BrowserRouter>
    ) : (
      <SetupPage />
    )}
  </StrictMode>,
)
