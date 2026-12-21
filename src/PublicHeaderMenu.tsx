
/* From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/old-falcon-43
MIT License, Copyright (c) https://mockapi.io/ */
import { useLayoutEffect, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { Menu, X } from 'lucide-react'
import { ThemeToggle } from './theme'
import './public-header-menu.css'

type Language = 'es' | 'en'

export default function PublicHeaderMenu({ lang, setLang, children, preferences = true, preferencesInMenu = false, menuLabel }: {
  lang: Language
  setLang?: (language: Language) => void
  preferences?: boolean
  preferencesInMenu?: boolean
  menuLabel?: string
  children: ReactNode
}) {
  const [open, setOpen] = useState(false)
  const id = useId()
  const root = useRef<HTMLDivElement>(null)
  const trigger = useRef<HTMLButtonElement>(null)
  const label = menuLabel || (lang === 'es' ? 'Menú' : 'Menu')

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

  useLayoutEffect(()=>{
    const button=trigger.current,menu=document.getElementById(id)
    if(!open||!button||!menu||!button.closest('.mk-header'))return
    const align=()=>{
      const box=button.getBoundingClientRect()
      const anchor=menu.offsetParent?.getBoundingClientRect()
      if(!anchor)return
      menu.style.transformOrigin=(box.right-anchor.left-menu.offsetLeft)+'px '+(box.bottom-anchor.top-menu.offsetTop)+'px'
    }
    align()
    window.addEventListener('resize',align)
    return()=>window.removeEventListener('resize',align)
  },[id,open])
  return <>
    {preferences && !preferencesInMenu && <ThemeToggle segmented lang={lang} />}
    <div className={`wf-public-menu${preferencesInMenu ? " wf-public-menu--preferences" : ""}`} ref={root}>
      <button type="button" ref={trigger} aria-label={label} aria-expanded={open} aria-controls={id}
        onClick={() => setOpen(value => !value)}>
        {preferencesInMenu ? <span className="wf-menu-burger" aria-hidden="true"><span/><span/><span/></span> : open ? <X /> : <Menu />}
      </button>
      <div id={id} hidden={!preferencesInMenu && !open} inert={preferencesInMenu && !open}
        aria-hidden={preferencesInMenu ? !open : undefined} className="wf-public-dropdown">
        <div role="navigation" aria-label={label} onClick={event => {
          if (event.target instanceof Element && event.target.closest('a,button')) {
            setOpen(false)
            if (event.target.closest('button')) trigger.current?.focus()
          }
        }}>{children}</div>
        {preferences && setLang && (preferencesInMenu ? <div className="wf-public-menu-preference"><span>{lang==='es'?'Idioma':'Language'}</span><LanguageSwitch lang={lang} setLang={setLang} /></div> : <LanguageSwitch lang={lang} setLang={setLang} />)}
        {preferences && preferencesInMenu && <div className="wf-public-menu-preference"><span>{lang==='es'?'Tema':'Appearance'}</span><ThemeToggle segmented lang={lang} /></div>}
      </div>
    </div>
  </>
}

/* From Uiverse.io by cbolson - https://uiverse.io/cbolson/slippery-treefrog-30
MIT License, Copyright (c) cbolson (Chris Bolson) */
function LanguageSwitch({ lang, setLang }: { lang: Language; setLang: (language: Language) => void }) {
  return <label className="wf-menu-language">
    <input type="checkbox" role="switch" checked={lang === 'en'}
      aria-label={lang === 'es' ? 'Idioma inglés' : 'English language'}
      onChange={event => setLang(event.target.checked ? 'en' : 'es')} />
    <span lang="es">ES</span>
    <span lang="en">EN</span>
  </label>
}

