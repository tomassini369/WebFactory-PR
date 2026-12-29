import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import App from './App'
import { ThemeProvider } from './theme'
import './shadcn.css'
import './styles.css'
import './v3-system.css'
import './theme.css'
import './liquid-glass.css'
import './interactions.css'
import './microinteractions.css'
import './theme-accessibility.css'
import './portal-glass.css'
import './glassy-original-effects.css'
import './phase3-premium.css'
import './workspace-experience.css'
import './login-interactions.css'
import './immersive-viewport.css'

const adminPwaRoutes: Record<string, string> = {
  '/webfactory-admin': '/manifest-webfactory-admin.webmanifest',
  '/client-admin': '/manifest-client-admin.webmanifest',
}

function configureInstallableApp() {
  const path = window.location.pathname.replace(/\/$/, '') || '/'
  const adminManifest = adminPwaRoutes[path]
  if (!adminManifest) {
    document.getElementById('app-manifest')?.setAttribute('href','/manifest.webmanifest')
    return
  }

  document.getElementById('app-manifest')?.setAttribute('href', adminManifest)
  document.getElementById('apple-touch-icon')?.setAttribute('href', '/apple-touch-icon-clean.png?v=8')
  document.getElementById('app-icon')?.setAttribute('href', '/icon-clean-192.png?v=8')
  document.title = 'WebFactory PR'
}

// Some installed iPhone apps launch with a desktop-sized layout viewport.
const portrait = window.matchMedia('(orientation: portrait)')
const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
if (viewport && window.matchMedia('(display-mode: standalone)').matches && /iPhone/.test(navigator.userAgent)) {
  const original = viewport.content
  const fitInstalledPhone = () => {
    viewport.content = portrait.matches
      ? original.replace('width=device-width', 'width=' + Math.min(screen.width, screen.height))
      : original
  }
  fitInstalledPhone()
  portrait.addEventListener('change', fitInstalledPhone)
}

configureInstallableApp()
window.addEventListener('wf-route-change',configureInstallableApp)

if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch(() => undefined)
  })
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <ThemeProvider>
      <App />
    </ThemeProvider>
  </StrictMode>,
)
