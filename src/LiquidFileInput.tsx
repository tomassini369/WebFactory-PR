/* Adapted from user-supplied CodeXr UI · Upload Button v2 (© 2026 CodeXr UI). */
import { useEffect, useId, useRef, useState, type ComponentPropsWithRef, type CSSProperties, type ChangeEvent } from 'react'
import { H, M, UploadEngine, W } from './liquid-upload/engine.mjs'
import './liquid-upload.css'

const BOX = { viewBox: `${-M} ${-M} ${W + 2 * M} ${H + 2 * M}`, width: W + 2 * M, height: H + 2 * M, 'aria-hidden': true, focusable: false } as const

// the cloud-and-arrow icon; the engine moves, grows and takes apart its two pieces
function Cloud({ part }: {part:string}) {
  return (
    <g data-part={part} className={`lu-icon ${part === 'iconWhite' ? 'lu-white' : 'lu-dark'}`}>
      <g data-cloud="">
        <path d="M4.393 15.269A7 7 0 1 1 15.71 8h1.79a4.5 4.5 0 0 1 2.436 8.284" />
      </g>
      <g data-arrow="">
        <g className="lu-nudge">
          <path d="M12 13v8" />
          <path d="m8 17 4-4 4 4" />
        </g>
      </g>
    </g>
  )
}

// the sample file: a page with a folded corner and a type badge
function Paper({imagesOnly}:{imagesOnly:boolean}) {
  const page = 'M6 0H57.5L78 20.5V96a6 6 0 0 1-6 6H6a6 6 0 0 1-6-6V6a6 6 0 0 1 6-6Z'
  return (
    <svg className="lu-paper" viewBox="0 0 78 102" width="98" height="128" aria-hidden="true" focusable="false">
      <path className="lu-page" d={page} fill="#fdfdfc" stroke="rgba(30,25,20,.07)" strokeWidth=".6" />
      <path d="M57.5 0v14.5a6 6 0 0 0 6 6H78Z" fill="#e9e8e4" />
      <rect x="13" y="19" width="40" height="5" rx="2.5" fill="#e2e1de" />
      <rect x="13" y="30" width="49" height="5" rx="2.5" fill="#e2e1de" />
      <rect x="13" y="41" width="31" height="5" rx="2.5" fill="#e2e1de" />
      <rect data-part="badge" x="15" y="73" width="36" height="19" rx="4.5" fill="#cc2c25" />
      <text data-part="badgeText" x="33" y="86.4" textAnchor="middle" className="lu-badge-text">
        {imagesOnly?'JPG':'PDF'}
      </text>
      <path data-part="flash" d={page} fill="#fff" opacity="0" />
    </svg>
  )
}

// File selection uses the native input and existing handlers. A success animation
// is driven only by the caller's verified upload outcome, never a selection.
type Transfer={state:'idle'|'uploading'|'success'|'error';progress?:number|null}
type Props=Omit<ComponentPropsWithRef<'input'>,'type'|'onChange'|'lang'|'ref'> & {
  lang:'es'|'en'; inputRef?:React.Ref<HTMLInputElement>; onChange?:(event:ChangeEvent<HTMLInputElement>)=>void;
  onUpload?:(file:File,progress:(value:number)=>void,signal:AbortSignal)=>Promise<boolean>;
  transfer?:Transfer; compact?:boolean
}
export default function LiquidFileInput({lang,inputRef,onChange,onUpload,transfer,compact=false,disabled,...props}:Props) {
  const es=lang==='es'
  const imagesOnly=Boolean(props.accept?.split(',').every(type=>type.trim().startsWith('image/')))
  const locale=useRef(es)
  locale.current=es
  const root=useRef<HTMLSpanElement>(null),outer=useRef<HTMLSpanElement>(null),engine=useRef<UploadEngine|null>(null)
  const task=useRef<AbortController|null>(null)
  const [local,setLocal]=useState<Transfer>({state:'idle'})
  const [scale,setScale]=useState(compact ? .55 : .72)
  const id = `u${useId().replace(/[^a-zA-Z0-9_-]/g, '')}`
  useEffect(()=>{
    const node=root.current
    if(!node)return
    const instance=new UploadEngine(node,{text:{choose:()=>locale.current?'Seleccionar archivo':'Choose file',uploading:()=>locale.current?'Subiendo archivo':'Uploading file',selected:()=>locale.current?'Archivo seleccionado':'File selected',uploaded:()=>locale.current?'Archivo cargado':'File uploaded',failed:()=>locale.current?'Error al subir':'Upload failed'}})
    engine.current=instance
    const updateTheme=()=>{const theme=document.documentElement.dataset.wfTheme??document.documentElement.dataset.theme; if(outer.current)outer.current.dataset.theme=theme??'';instance.wake()}
    updateTheme()
    const themeObserver=new MutationObserver(updateTheme)
    themeObserver.observe(document.documentElement,{attributes:true,attributeFilter:['data-wf-theme','data-theme','class']})
    return()=>{themeObserver.disconnect(); instance.destroy();engine.current=null}
  },[])
  useEffect(()=>{
    const node=outer.current
    if(!node)return
    const fit=()=>{
      const original=window.innerWidth<=370 ? .68 : window.innerWidth<=470 ? .76 : .9
      setScale(Math.min(compact ? .55 : original,Math.max(.25,(node.clientWidth-8)/W)))
    }
    fit()
    const observer=typeof ResizeObserver==='undefined'?null:new ResizeObserver(fit)
    observer?.observe(node)
    window.addEventListener('resize',fit)
    return()=>{observer?.disconnect();window.removeEventListener('resize',fit)}
  },[compact])
  useEffect(()=>()=>{task.current?.abort()},[])
  const state=transfer??local
  useEffect(()=>engine.current?.setTransfer(state.state,state.progress??null),[state])
  // Re-evaluate the interactive paper when an enclosing fieldset or caller changes.
  useEffect(()=>{engine.current?.wake()})
  const change=(event:ChangeEvent<HTMLInputElement>)=>{
    const input=event.currentTarget,file=input.files?.[0]
    if(!file)return
    if(!onUpload){onChange?.(event);return}
    if(task.current)return
    const c=new AbortController();task.current=c;setLocal({state:'uploading'})
    onChange?.(event)
    // Start synchronously so the caller can lock its owning workflow before
    // the user navigates. Keep the native File selected until the actual
    // transfer ends (including Safari's File-backed request body).
    void (async()=>{
      let ok=false
      try{ok=await onUpload(file,progress=>{if(task.current===c&&!c.signal.aborted&&Number.isFinite(progress))setLocal({state:'uploading',progress:Math.min(1,Math.max(0,progress))})},c.signal)}
      catch{/* The caller owns detailed error feedback. */}
      finally{
        if(task.current===c){
          task.current=null
          input.value='' // Allow retrying the same file, only after settlement.
          if(!c.signal.aborted)setLocal({state:ok===true?'success':'error'})
        }
      }
    })()
  }
  return (
    <span className="wf-liquid-upload-wrap" ref={outer} data-compact={compact} data-transfer={state.state} style={{'--lu-fit':scale,'--lu-hit-height':(44/scale)+'px'} as CSSProperties}>
      <span className="wf-liquid-upload" data-images-only={imagesOnly} lang={lang} ref={root} style={{ width: W, height: H }}>
      <svg className="lu-layer lu-body" {...BOX}>
        <defs>
          <radialGradient id={`${id}-sh`}>
            <stop offset="0" stopColor="#2f5a43" stopOpacity="0.17" />
            <stop offset="1" stopColor="#2f5a43" stopOpacity="0" />
          </radialGradient>
          <clipPath id={`${id}-cl`}>
            <path data-part="clip" />
          </clipPath>
        </defs>
        <path data-part="outer" className="lu-outer" />
        <path data-part="segL" />
        <path data-part="segR" />
        <ellipse data-part="shade" clipPath={`url(#${id}-cl)`} fill={`url(#${id}-sh)`} opacity="0" />
      </svg>

      <span className="lu-card" data-part="card" role="button" tabIndex={disabled?-1:0} aria-label={es?'Seleccionar archivo con el documento':'Choose file with the document'} aria-disabled={Boolean(disabled)}>
        <Paper imagesOnly={imagesOnly} />
      </span>

      <svg className="lu-layer lu-lid" {...BOX}>
        <path data-part="frostL" className="lu-frost" />
        <path data-part="frostR" className="lu-frost" />
        <path data-part="ring" className="lu-outer" fillRule="evenodd" />
        <path data-part="dash" className="lu-dash" />
      </svg>

      <span className="lu-labels" aria-hidden="true">
        <span className="lu-label lu-drop">{imagesOnly?(es?'Elegir foto':'Choose photo'):(es?'Arrastra el archivo':'Drop file to upload')}</span>
        <span className="lu-label lu-release">{es?'Suelta para subir':'Release to upload'}</span>
        <span className="lu-label lu-name">
          <span data-part="nameDim" className="lu-dim">
            <span data-part="name" />
          </span>
        </span>
        <span className="lu-label lu-failed">{es?'Carga fallida':'Upload failed'}</span>
      </span>

      <svg className="lu-layer lu-green" {...BOX}>
        <defs>
          <linearGradient id={`${id}-mg`} data-part="maskGrad" gradientUnits="userSpaceOnUse" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#000" />
            <stop offset="1" stopColor="#fff" />
          </linearGradient>
          <linearGradient id={`${id}-hz`} data-part="hazeGrad" gradientUnits="userSpaceOnUse" x1="0" x2="1" y1="0" y2="0">
            <stop offset="0" stopColor="#fff" stopOpacity="0" />
            <stop offset="0.66" stopColor="#fff" stopOpacity="0.92" />
            <stop offset="1" stopColor="#fff" stopOpacity="0" />
          </linearGradient>
          <mask id={`${id}-m`} maskUnits="userSpaceOnUse" x={-M} y={-M} width={W + 2 * M} height={H + 2 * M}>
            <path data-part="maskPath" fill={`url(#${id}-mg)`} />
          </mask>
        </defs>
        <Cloud part="iconDark" />
        <g data-part="greenLayer">
          <path data-part="haze" fill={`url(#${id}-hz)`} />
          <g data-part="greenGroup" mask={`url(#${id}-m)`}>
            <path data-part="green" className="lu-fill" />
            <Cloud part="iconWhite" />
          </g>
        </g>
        <path data-part="check" className="lu-check" d="M-11.25 .6 -3.75 8.1 11.25-6.9" />
      </svg>

      <span className="lu-done-text" data-part="doneText" aria-hidden="true">
        {(es?'Cargado':'Uploaded').split('').map((c, i) => (
          <span key={i} style={{ '--i': i } as CSSProperties}>
            {c}
          </span>
        ))}
      </span>

      <span className="lu-pct" data-part="pct" aria-hidden="true">
        0%
      </span>
      <span className="lu-bubbles" data-part="bubbles" aria-hidden="true" />

      <span className="lu-hit" data-part="hit" aria-hidden="true" />
      <input {...props} ref={inputRef} type="file" className={['wf-liquid-native',props.className].filter(Boolean).join(' ')} data-part="input" disabled={disabled||Boolean(onUpload&&local.state==='uploading')} onChange={change}/>
      <span className="lu-sr-only" aria-live="polite" data-part="live" />
      </span>
      {state.state==='uploading'&&!Number.isFinite(state.progress)&&<span className="wf-liquid-transfer-note" role="status">{es?'Procesando archivo…':'Processing file…'}</span>}
    </span>
  )
}
