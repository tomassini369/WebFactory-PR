// Dedicated /crear document. Import shared controls, but not styles.css,
// v3-system.css or other workspace/storefront styles. The supplied landing CSS
// must not inherit unrelated .hero, .devices, .card or .wrap declarations.
import { StrictMode, useEffect } from 'react'
import { createRoot } from 'react-dom/client'
import HomePage from '../HomePage'
import { ThemeProvider } from '../theme'
import { usePortalLanguage } from '../portal-language'
import { updatePublicPageMetadata } from '../public-page-metadata'
import RouteErrorBoundary from '../RouteErrorBoundary'
import { useFeedbackExperience } from '../feedback/FeedbackExperience'
import '../theme.css'
import '../public-route-loading.css'

function CommercialLanding() {
  const [lang, setLang] = usePortalLanguage()
  useFeedbackExperience()
  useEffect(() => updatePublicPageMetadata('/crear',lang), [lang])
  return <RouteErrorBoundary lang={lang}><HomePage lang={lang} setLang={setLang}/></RouteErrorBoundary>
}

// Match the shared shell's installed iPhone viewport correction.
const portrait = window.matchMedia('(orientation: portrait)')
const viewport = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
if (viewport && window.matchMedia('(display-mode: standalone)').matches && /iPhone/.test(navigator.userAgent)) {
  const original = viewport.content
  const fitInstalledPhone = () => {
    viewport.content = portrait.matches ? original.replace('width=device-width', 'width=' + Math.min(screen.width, screen.height)) : original
  }
  fitInstalledPhone()
  portrait.addEventListener('change', fitInstalledPhone)
}

// Keep the same PWA behavior without loading the other routes' application.
if ('serviceWorker' in navigator && window.location.protocol !== 'file:') {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('/service-worker.js').catch(() => undefined)
  })
}
createRoot(document.getElementById('root')!).render(
  <StrictMode><ThemeProvider><CommercialLanding/></ThemeProvider></StrictMode>,
)
