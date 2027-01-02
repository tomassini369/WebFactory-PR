import {useState,useRef,useEffect,useLayoutEffect} from 'react'
import {createPortal} from 'react-dom'
import ClientStorefront,{type StorefrontSite} from './ClientStorefront'
import './builder.css'

/** An independent viewport makes desktop/tablet/mobile CSS identical to the live page. */
export default function StorefrontPreview({previewSite,lang,device='desktop'}:{previewSite:StorefrontSite;lang:'es'|'en';device?:'desktop'|'tablet'|'mobile'}){
  const shell=useRef<HTMLDivElement>(null)
  const [availableWidth,setAvailableWidth]=useState(1280)
  const viewportWidth=device==='mobile'?390:device==='tablet'?768:1280
  const viewportHeight=device==='mobile'?740:800
  const scale=Math.min(1,availableWidth/viewportWidth)
  useLayoutEffect(()=>{const element=shell.current;if(!element)return;setAvailableWidth(element.clientWidth);const observer=new ResizeObserver(entries=>setAvailableWidth(entries[0].contentRect.width));observer.observe(element);return()=>observer.disconnect()},[])
  const copied=useRef(new WeakSet<Element>())
  const [body,setBody]=useState<HTMLElement|null>(null)
  useEffect(()=>{if(body)body.ownerDocument.documentElement.lang=lang},[body,lang])
  useEffect(()=>{
    if(!body)return
    const sync=()=>body.querySelector('.template-site[data-mode]')||body.ownerDocument.documentElement.setAttribute('data-wf-theme',document.documentElement.getAttribute('data-wf-theme')||'dark')
    sync();const observer=new MutationObserver(sync);observer.observe(document.documentElement,{attributes:true,attributeFilter:['data-wf-theme']})
    return()=>observer.disconnect()
  },[body])
  // Styles that arrive later, such as the ones of a page style, also belong in the preview.
  useEffect(()=>{
    if(!body)return
    const head=body.ownerDocument.head,sync=()=>document.querySelectorAll('link[rel="stylesheet"],style').forEach(node=>{
      if(copied.current.has(node))return
      copied.current.add(node);head.appendChild(node.cloneNode(true))
    })
    sync();const observer=new MutationObserver(sync)
    observer.observe(document.head,{childList:true})
    return()=>observer.disconnect()
  },[body])
  return <div ref={shell} className={`wf-template-preview-shell ${device}`} style={{height:viewportHeight*scale}}>
    <iframe title={lang==='es'?'Preview del website':'Website preview'} srcDoc={'<!doctype html><html><head></head><body></body></html>'} className="wf-template-preview-frame" style={{width:viewportWidth,height:viewportHeight,transform:`scale(${scale})`,transformOrigin:'top left'}} onLoad={event=>{
      const doc=event.currentTarget.contentDocument
      if(!doc)return
      doc.head.replaceChildren()
      const viewport=doc.createElement('meta');viewport.name='viewport';viewport.content='width=device-width, initial-scale=1';doc.head.appendChild(viewport)
      copied.current=new WeakSet()
      document.querySelectorAll('link[rel="stylesheet"],style').forEach(node=>{copied.current.add(node);doc.head.appendChild(node.cloneNode(true))})
      doc.documentElement.lang=lang
      doc.addEventListener('click',event=>{
        const anchor=(event.target as Element | null)?.closest('a')
        const href=anchor?.getAttribute('href')
        if(href?.startsWith('#')){event.preventDefault();doc.getElementById(href.slice(1))?.scrollIntoView({behavior:doc.defaultView?.matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth'})}
      })
      // The live page sits in #root, and the styles of sizes and extras count on it.
      const root=doc.createElement('div');root.id='root';doc.body.replaceChildren(root)
      setBody(root)
    }}/>
    {body&&createPortal(<ClientStorefront slug="preview" previewSite={previewSite} previewLanguage={lang}/>,body)}
  </div>
}
