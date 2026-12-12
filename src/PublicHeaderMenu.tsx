import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Menu, X } from 'lucide-react'
import { ThemeToggle } from './theme'
import './public-header-menu.css'

type Language = 'es' | 'en'

export default function PublicHeaderMenu({ lang, setLang, children }: {
  lang: Language
  setLang: (language: Language) => void
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = lang === 'es' ? 'Menú' : 'Menu'

  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false)
        trigger.current?.focus()
      }
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape)
    }
  }, [open])

  return <>
    <ThemeToggle segmented lang={lang} />
    <div className="wf-public-menu" ref={root}>
      <button type="button" ref={trigger} aria-label={label} aria-expanded={open} aria-controls={id}
        onClick={() => setOpen(!open)}>{open ? <X /> : <Menu />}</button>
      <div id={id} hidden={!open} className="wf-public-dropdown">
        <div role="navigation" aria-label={label} onClick={event => {
          if (event.target instanceof Element && event.target.closest('a,button')) setOpen(false)
        }}>{children}</div>
        <div role="group" aria-label={lang === 'es' ? 'Idioma' : 'Language'}>
          {(['es', 'en'] as const).map(language => <button key={language} type="button"
            aria-pressed={lang === language} onClick={() => setLang(language)}>{language.toUpperCase()}</button>)}
        </div>
      </div>
    </div>
  </>
}
