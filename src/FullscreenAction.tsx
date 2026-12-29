import { useEffect, useState } from 'react'
import { Maximize, Minimize } from 'lucide-react'
import './immersive-viewport.css'

type Props = { lang: 'es' | 'en'; compact?: boolean; onActivated?: () => void }

function readFullscreen() {
  const root = document.documentElement
  const active = document.fullscreenElement
  const standalone = matchMedia('(display-mode: standalone)').matches ||
    (matchMedia('(display-mode: fullscreen)').matches && !active) ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  return {
    available: window.self === window.top && !standalone &&
      document.fullscreenEnabled === true &&
      typeof root.requestFullscreen === 'function' &&
      typeof document.exitFullscreen === 'function' &&
      (!active || active === root),
    active: active === root,
  }
}

/** A user-initiated browser action, never a request on page load or on scroll. */
export default function FullscreenAction({ lang, compact = false, onActivated }: Props) {
  const [state, setState] = useState(readFullscreen)
  const [failed, setFailed] = useState(false)
  const es = lang === 'es'

  useEffect(() => {
    const modes = [matchMedia('(display-mode: standalone)'), matchMedia('(display-mode: fullscreen)')]
    const sync = () => { setState(readFullscreen()); setFailed(false) }
    document.addEventListener('fullscreenchange', sync)
    modes.forEach(mode => mode.addEventListener('change', sync))
    sync()
    return () => {
      document.removeEventListener('fullscreenchange', sync)
      modes.forEach(mode => mode.removeEventListener('change', sync))
    }
  }, [])

  if (!state.available) return null
  const label = state.active
    ? (es ? 'Salir de pantalla completa' : 'Exit full screen')
    : (es ? 'Pantalla completa' : 'Full screen')
  const Icon = state.active ? Minimize : Maximize

  return <>
    <button type="button" className={'wf-fullscreen-action' + (compact ? ' is-compact' : '')}
      aria-label={label} title={label} onClick={async event => {
        // Preserve the transient user activation and don't close a parent menu on failure.
        event.stopPropagation()
        setFailed(false)
        try {
          const current = readFullscreen()
          if (!current.available) return
          if (current.active) await document.exitFullscreen()
          else await document.documentElement.requestFullscreen()
          setState(readFullscreen())
          onActivated?.()
        } catch {
          setState(readFullscreen())
          setFailed(true)
        }
      }}>
      <Icon size={18} aria-hidden="true" />
      {!compact && <span>{label}</span>}
    </button>
    {failed && <span className="wf-fullscreen-error" role="status">
      {es ? 'El navegador no permitió cambiar la pantalla completa.' : 'The browser did not allow changing full screen.'}
    </span>}
  </>
}
