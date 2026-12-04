import { createContext, useContext, useEffect, useLayoutEffect, useMemo, useState, type ImgHTMLAttributes, type ReactNode } from 'react'

import './platform-controls.css'

type Theme = 'light' | 'dark'

type ThemeContextValue = {
  theme: Theme
  setTheme: (theme: Theme) => void
  toggleTheme: () => void
  isPlatformSurface: boolean
}

const THEME_KEY = 'webfactory-theme-v2'

const ThemeContext = createContext<ThemeContextValue | null>(null)

function getSavedTheme(): Theme | null {
  if (typeof window === 'undefined') return null
  try {
    const value = window.localStorage.getItem(THEME_KEY)
    return value === 'light' || value === 'dark' ? value : null
  } catch {
    return null // Use the normal default when optional browser storage is unavailable.
  }
}

function getInitialTheme(): Theme {
  return getSavedTheme() ?? 'dark'
}

function platformSurfaceForPath(pathname: string) {
  if (/^\/sites\/[^/]+\/?$/.test(pathname)) return false
  if (/^\/templates\/[^/]+\/?$/.test(pathname)) return false
  return true
}

function legalPlatformPath(pathname: string) {
  return /^\/(?:privacy|terms|refund-policy|copyright)\/?$/.test(pathname)
}

function applyDocumentTheme(theme: Theme, isPlatformSurface: boolean) {
  const root = document.documentElement
  root.dataset.wfTheme = theme

  if (isPlatformSurface) {
    root.dataset.wfPlatformTheme = 'true'
    root.style.colorScheme = theme
  } else {
    delete root.dataset.wfPlatformTheme
    root.style.removeProperty('color-scheme')
  }

  const meta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]')
  if (meta && isPlatformSurface) {
    meta.content = theme === 'dark' ? '#070B14' : '#F3F6FB'
  }
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const [theme, setThemeState] = useState<Theme>(getInitialTheme)
  const [pathname,setPathname]=useState(()=>typeof window==='undefined'?'/':window.location.pathname)
  useEffect(()=>{
    const sync=()=>setPathname(window.location.pathname)
    window.addEventListener('wf-route-change',sync)
    return()=>window.removeEventListener('wf-route-change',sync)
  },[])
  const isPlatformSurface = useMemo(
    () => platformSurfaceForPath(pathname),
    [pathname],
  )
  const hasInlineThemeToggle = useMemo(
    () => typeof window !== 'undefined' && (
      legalPlatformPath(pathname)
      || pathname === '/'
      || /^\/(?:crear|cuenta|builder|templates|preview-review|glisse-preview|chatgpt|customer-display|kiosk)\/?$/.test(pathname)
      || /^\/negocios\//.test(pathname)
      || /^\/(?:webfactory-admin|client-admin|password|password-recovery)\/?$/.test(pathname)
      || /^#(?:invite_token|recovery_token)=/.test(window.location.hash)
    ),
    [pathname],
  )

  useLayoutEffect(() => {
    applyDocumentTheme(theme, isPlatformSurface)
  }, [theme, isPlatformSurface])

  const setTheme = (nextTheme: Theme) => {
    try { window.localStorage.setItem(THEME_KEY, nextTheme) }
    catch {
      setThemeState(nextTheme) // Theme selection still works for this session.
      return
    }
    setThemeState(nextTheme)
  }

  const value = useMemo<ThemeContextValue>(() => ({
    theme,
    setTheme,
    toggleTheme: () => setTheme(theme === 'dark' ? 'light' : 'dark'),
    isPlatformSurface,
  }), [theme, isPlatformSurface])

  return (
    <ThemeContext.Provider value={value}>
      {children}
      {isPlatformSurface && !hasInlineThemeToggle && <ThemeToggle floating />}
    </ThemeContext.Provider>
  )
}

export function useWebFactoryTheme() {
  const context = useContext(ThemeContext)
  if (!context) throw new Error('useWebFactoryTheme must be used inside ThemeProvider')
  return context
}

export function ThemeToggle({ floating = false, lang = 'en', segmented=false }: { segmented?:boolean; floating?: boolean; lang?: 'es'|'en' }) {
  const { theme, toggleTheme } = useWebFactoryTheme()
  const next = theme === 'dark' ? 'light' : 'dark'
  const label = lang === 'es' ? (next === 'light' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro') : `Switch to ${next} mode`

  if(segmented)return <span className="wf-mode-pair"><svg aria-hidden="true" viewBox="0 0 16 16" className="bi bi-sun-fill" fill="currentColor" width="23" xmlns="http://www.w3.org/2000/svg">
  <path d="M8 12a4 4 0 1 0 0-8 4 4 0 0 0 0 8zM8 0a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 0zm0 13a.5.5 0 0 1 .5.5v2a.5.5 0 0 1-1 0v-2A.5.5 0 0 1 8 13zm8-5a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2a.5.5 0 0 1 .5.5zM3 8a.5.5 0 0 1-.5.5h-2a.5.5 0 0 1 0-1h2A.5.5 0 0 1 3 8zm10.657-5.657a.5.5 0 0 1 0 .707l-1.414 1.415a.5.5 0 1 1-.707-.708l1.414-1.414a.5.5 0 0 1 .707 0zm-9.193 9.193a.5.5 0 0 1 0 .707L3.05 13.657a.5.5 0 0 1-.707-.707l1.414-1.414a.5.5 0 0 1 .707 0zm9.193 2.121a.5.5 0 0 1-.707 0l-1.414-1.414a.5.5 0 0 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .707zM4.464 4.465a.5.5 0 0 1-.707 0L2.343 3.05a.5.5 0 1 1 .707-.707l1.414 1.414a.5.5 0 0 1 0 .708z" color="red"></path>
</svg><label className="wf-color-mode">
    <input type="checkbox" checked={theme==='dark'} onChange={toggleTheme} aria-label={label}/>
    <span className="wf-mode-inner" aria-hidden="true" data-off={lang==='es'?'Claro':'Light'} data-on={lang==='es'?'Oscuro':'Dark'}/>
  </label><svg aria-hidden="true" viewBox="0 0 16 16" className="bi bi-moon-stars-fill" fill="currentColor" width="23" xmlns="http://www.w3.org/2000/svg">
  <path d="M6 .278a.768.768 0 0 1 .08.858 7.208 7.208 0 0 0-.878 3.46c0 4.021 3.278 7.277 7.318 7.277.527 0 1.04-.055 1.533-.16a.787.787 0 0 1 .81.316.733.733 0 0 1-.031.893A8.349 8.349 0 0 1 8.344 16C3.734 16 0 12.286 0 7.71 0 4.266 2.114 1.312 5.124.06A.752.752 0 0 1 6 .278z" color="orange"></path>
  <path d="M10.794 3.148a.217.217 0 0 1 .412 0l.387 1.162c.173.518.579.924 1.097 1.097l1.162.387a.217.217 0 0 1 0 .412l-1.162.387a1.734 1.734 0 0 0-1.097 1.097l-.387 1.162a.217.217 0 0 1-.412 0l-.387-1.162A1.734 1.734 0 0 0 9.31 6.593l-1.162-.387a.217.217 0 0 1 0-.412l1.162-.387a1.734 1.734 0 0 0 1.097-1.097l.387-1.162zM13.863.099a.145.145 0 0 1 .274 0l.258.774c.115.346.386.617.732.732l.774.258a.145.145 0 0 1 0 .274l-.774.258a1.156 1.156 0 0 0-.732.732l-.258.774a.145.145 0 0 1-.274 0l-.258-.774a1.156 1.156 0 0 0-.732-.732l-.774-.258a.145.145 0 0 1 0-.274l.774-.258c.346-.115.617-.386.732-.732L13.863.1z" color="black"></path>
</svg></span>
  return (
    <button
      type="button"
      className={`wf-theme-toggle${floating ? ' floating' : ''}`}
      onClick={toggleTheme}
      aria-label={label}
      title={label}
      aria-pressed={theme === 'dark'}
      data-current-theme={theme}
      data-next-theme={next}
    >
      {theme === 'dark' ? (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <circle cx="12" cy="12" r="4" />
          <path d="M12 2v2M12 20v2M4.93 4.93l1.42 1.42M17.65 17.65l1.42 1.42M2 12h2M20 12h2M4.93 19.07l1.42-1.42M17.65 6.35l1.42-1.42" />
        </svg>
      ) : (
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M20.2 15.3A8.6 8.6 0 0 1 8.7 3.8 8.7 8.7 0 1 0 20.2 15.3Z" />
        </svg>
      )}
    </button>
  )
}

type AdaptiveLogoProps = Omit<ImgHTMLAttributes<HTMLImageElement>, 'src'> & {
  lightSrc?: string
  darkSrc?: string
  variant?: 'auto' | 'light' | 'dark'
}

export function AdaptiveLogo({
  lightSrc = '/webfactory-pr-logo.png',
  darkSrc = '/webfactory-pr-logo-dark.png',
  variant = 'auto',
  className = '',
  alt = 'WebFactory PR',
  onError,
  ...props
}: AdaptiveLogoProps) {
  const { theme, isPlatformSurface } = useWebFactoryTheme()
  const [darkFailed, setDarkFailed] = useState(false)

  useEffect(() => {
    setDarkFailed(false)
  }, [darkSrc])

  const useDarkLogo = !darkFailed && (variant === 'dark' || (variant === 'auto' && isPlatformSurface && theme === 'dark'))

  // Keep both platform marks mounted. Swapping the image URL on every theme
  // change makes mobile Safari fetch/decode the alternate PNG at click time,
  // which looks like the logo is lagging behind the rest of the interface.
  // The stacked images are eager-loaded at page start and theme changes only
  // switch visibility, preserving the original artwork without filters.
  if (variant === 'auto' && isPlatformSurface) {
    return (
      <span className={`wf-adaptive-logo-slot ${className}`.trim()} role="img" aria-label={alt}>
        <img
          {...props}
          src={lightSrc}
          alt=""
          className="wf-adaptive-logo"
          data-logo-theme="light"
          data-logo-active={useDarkLogo ? 'false' : 'true'}
          loading="eager"
          decoding="async"
          onError={(event) => {
            onError?.(event)
          }}
        />
        <img
          src={darkSrc}
          alt=""
          aria-hidden="true"
          className="wf-adaptive-logo"
          data-logo-theme="dark"
          data-logo-active={useDarkLogo ? 'true' : 'false'}
          loading="eager"
          decoding="async"
          onError={(event) => {
            setDarkFailed(true)
          }}
        />
      </span>
    )
  }

  return (
    <img
      {...props}
      src={useDarkLogo ? darkSrc : lightSrc}
      alt={alt}
      className={`wf-adaptive-logo ${className}`.trim()}
      data-logo-theme={useDarkLogo ? 'dark' : 'light'}
      onError={(event) => {
        if (useDarkLogo) setDarkFailed(true)
        onError?.(event)
      }}
    />
  )
}
