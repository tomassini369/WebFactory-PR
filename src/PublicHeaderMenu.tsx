/* From Uiverse.io by Galahhad - https://uiverse.io/Galahhad/old-falcon-43
MIT License, Copyright (c) https://mockapi.io/ */
import { useLayoutEffect, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import {Globe,SunMoon} from 'lucide-react'
import MenuBurger from './MenuBurger'
import FullscreenAction from './FullscreenAction'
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
    if(!open||!button||!menu)return
    const align=()=>{
      const box=button.getBoundingClientRect()
      const anchor=menu.offsetParent?.getBoundingClientRect()
      if(!anchor)return
      const width=menu.offsetWidth
      const left=Math.max(8,Math.min(box.right-width,window.innerWidth-width-8))
      menu.style.left=(left-anchor.left)+'px'
      menu.style.right='auto'
      menu.style.transformOrigin=(box.right-left)+'px 0px'
      menu.style.setProperty('--wf-menu-top', Math.max(0, box.bottom + 4) + 'px')
    }
    align()
    window.addEventListener('resize',align)
    return()=>window.removeEventListener('resize',align)
  },[id,open])
  return <>
    {preferences && !preferencesInMenu && <ThemeToggle segmented lang={lang} />}
    <div className="wf-public-menu" ref={root}>
      <button type="button" className="wf-menu-trigger" ref={trigger} aria-label={label} aria-expanded={open} aria-controls={id}
        onClick={() => setOpen(value => !value)}>
        <MenuBurger />
      </button>
      <div id={id} inert={!open} aria-hidden={!open} className="wf-public-dropdown wf-dropdown-motion">
        <div role="navigation" aria-label={label} onClick={event => {
          if (event.target instanceof Element && event.target.closest('a,button')) {
            setOpen(false)
            if (event.target.closest('button')) trigger.current?.focus()
          }
        }}>{children}<FullscreenAction lang={lang} onActivated={()=>{setOpen(false);trigger.current?.focus({preventScroll:true})}} /></div>
        {preferences && setLang && <div className="wf-public-menu-preference"><span className="wf-preference-label"><Globe size={18}/>{lang==='es'?'Idioma':'Language'}</span><LanguageSwitch lang={lang} setLang={setLang} /></div>}
        {preferences && preferencesInMenu && <div className="wf-public-menu-preference"><span className="wf-preference-label"><SunMoon size={18}/>{lang==='es'?'Tema':'Appearance'}</span><ThemeToggle segmented lang={lang} /></div>}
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

