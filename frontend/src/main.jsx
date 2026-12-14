import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App.jsx'
import AdminApp from './components/admin/adminApp.jsx'
import { isAdminPath } from './utils/routes'

// Preview deployments have no .NET backend, so they answer API calls from
// built-in demo data. Normal builds leave VITE_DEMO_MODE unset and never load it.
if (import.meta.env.VITE_DEMO_MODE === 'true') {
  const { installDemoApi } = await import('./demo/demoApi.js')
  installDemoApi()
}

createRoot(document.getElementById('root')).render(
  <StrictMode>
    {isAdminPath(window.location.pathname) ? <AdminApp /> : <App />}
  </StrictMode>,
)
