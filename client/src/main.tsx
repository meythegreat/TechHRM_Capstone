import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import { BrowserRouter } from 'react-router-dom'
import App from './App.tsx'
import axios from 'axios'
import './index.css'
import { scheduleThemeSync } from './theme'
import { armSounds } from './sounds'
import { registerServiceWorker } from './registerServiceWorker'
import { startOfflineCacheWarming } from './utils/warmOfflineCache'
import { attachSyncAxiosInterceptors, startSyncMonitor } from './utils/syncStatus'
import { startResponsiveTables } from './utils/responsiveTables'
import LegacySiteMoved from './components/LegacySiteMoved'
import { isLegacyPublicHost } from './utils/legacyPublicHost'

const onLegacyPublicHost = isLegacyPublicHost(
  window.location.hostname,
  window.location.search,
  import.meta.env.DEV,
)

if (!onLegacyPublicHost) {
  scheduleThemeSync()
  armSounds()
  registerServiceWorker()
  startOfflineCacheWarming()

  // In dev, Vite proxies /api to Laravel (see vite.config.ts) — avoids CORS issues.
  // In production, set VITE_API_URL to the Render API (e.g. https://techhrm-capstone.onrender.com).
  axios.defaults.baseURL = import.meta.env.DEV
    ? ''
    : (import.meta.env.VITE_API_URL || 'https://techhrm-capstone.onrender.com')
  axios.defaults.withCredentials = true

  // Attach Bearer token automatically (persisted login)
  axios.interceptors.request.use((config) => {
    const token = localStorage.getItem('auth_token')
    if (token) {
      config.headers.Authorization = `Bearer ${token}`
    }
    return config
  })

  axios.interceptors.response.use(
    (response) => response,
    (error) => {
      const status = error.response?.status
      const requestUrl = String(error.config?.url || '')
      const isLoginAttempt = requestUrl.includes('/api/login')
        || requestUrl.includes('/api/mobile/login')
        || requestUrl.includes('/api/calendar/google/connect')

      if (status === 401 && !isLoginAttempt && localStorage.getItem('auth_token')) {
        localStorage.removeItem('auth_token')
        localStorage.removeItem('user_role')
        localStorage.removeItem('user_name')
        localStorage.removeItem('profile_picture')
        if (window.location.pathname === '/') {
          window.location.reload()
        } else {
          window.location.replace('/')
        }
      }

      return Promise.reject(error)
    },
  )

  attachSyncAxiosInterceptors()
  startSyncMonitor()
  startResponsiveTables()
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {onLegacyPublicHost ? (
      <LegacySiteMoved />
    ) : (
      <BrowserRouter>
        <App />
      </BrowserRouter>
    )}
  </StrictMode>,
)
