import {useContext,useEffect,useId,useRef,useState} from 'react'
import {Moon,Sun} from 'lucide-react'
import {applyCustomize,contrast} from '../shared/page-custom.mjs'
import {cleanColor,logoPalette,type PageColors as Colors} from '../shared/page-theme.mjs'
import {styleTone} from '../shared/page-tones.mjs'
import type {BuilderState} from './WebFactoryBuilder'
import {PreviewMode} from './page-mode'
import {templateBySlug} from './templateData'
import {templateAppearance} from './template-appearance'
import './page-colors.css'

type Design=BuilderState['design']
/** Reads the logo on this device. The image is never sent anywhere. */
async function logoColors(url:string){
  const image=new Image();image.src=url;await image.decode()
  const size=64,canvas=document.createElement('canvas'),scale=size/Math.max(image.naturalWidth,image.naturalHeight)
  canvas.width=Math.max(1,Math.round(image.naturalWidth*scale));canvas.height=Math.max(1,Math.round(image.naturalHeight*scale))
  const paint=canvas.getContext('2d',{willReadFrequently:true})!;paint.drawImage(image,0,0,canvas.width,canvas.height)
  return logoPalette(paint.getImageData(0,0,canvas.width,canvas.height).data)
}

function ColorRow({label,help,value,es,disabled,onPick}:{label:string;help:string;value:string;es:boolean;disabled?:boolean;onPick:(color:string)=>void}){
  const id=useId(),[text,setText]=useState(value),[wrong,setWrong]=useState(false)
  useEffect(()=>{setText(value);setWrong(false)},[value])
  const write=(next:string)=>{setText(next);const color=cleanColor(next);setWrong(false);if(color&&/^#?[a-f\d]{6}$/i.test(next.trim())&&color!==value)onPick(color)}
  const leave=()=>{const color=cleanColor(text);if(!color)return setWrong(true);setText(color);if(color!==value)onPick(color)}
  return <div className="page-color">
    <input type="color" disabled={disabled} value={value} aria-label={label} onChange={event=>onPick(event.target.value)}/>
    <label htmlFor={id}><strong>{label}</strong><small>{help}</small></label>
    <input id={id} type="text" disabled={disabled} value={text} maxLength={9} spellCheck={false} autoCapitalize="none" autoComplete="off" aria-invalid={wrong||undefined} aria-describedby={wrong?id+'-wrong':undefined}
      onChange={event=>write(event.target.value)} onBlur={leave} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();leave()}}}/>
    {wrong&&<p id={id+'-wrong'} role="alert">{es?'Escribe un color como #FF641F.':'Write a color like #FF641F.'}</p>}
  </div>
}

/** Main, second and button colours of the page, in light and dark. Used by Factory AI and by the Design step. */
export default function PageColors({design,logo,lang,disabled,onChange,onUndo}:{design:Design;logo?:string;lang:'es'|'en';disabled?:boolean
  /** first: the start of a change, so a whole drag of the picker is one step to undo. */
  onChange:(design:Design,first:boolean)=>void
  /** Given when the screen has no undo of its own. */
  onUndo?:()=>void}){
  const es=lang==='es',template=templateBySlug(design.templateSlug),preview=useContext(PreviewMode),last=useRef(0),[logoNote,setLogoNote]=useState('')
  const view=templateAppearance(template,design,preview?.[0]),tone=styleTone(view.look),marks=design.templateOverrides||[]
  const main=(!template||marks.includes('primary')?design.primary:tone?.bg||template.cream).toLowerCase(),second=(design.custom?.second||tone?.second||(template?.dark||design.primary)).toLowerCase(),button=(view.look&&!marks.includes('secondary')?view.styles['--template-accent' as keyof typeof view.styles] as string:design.secondary).toLowerCase()
  const mode=design.custom?.mode||'',theme=view.theme
  const commit=(next:Design)=>{const now=Date.now();onChange(next,now-last.current>900);last.current=now}
  const pick=(colors:Colors)=>commit(applyCustomize(design,undefined,colors).design)
  const fromLogo=async()=>{
    setLogoNote('')
    const found=await logoColors(logo!).catch(()=>undefined)
    if(!found)return setLogoNote(es?'No pude leer colores en este logo. Elígelos arriba.':'I could not read colors in this logo. Pick them above.')
    last.current=0;pick({second:found.second,button:found.button})
    setLogoNote(found.unsure?(es?'Tu logo no tiene un color principal claro. Esta es una propuesta: ajústala arriba.':'Your logo has no clear main color. This is a proposal: adjust it above.'):(es?'Colores tomados de tu logo. Puedes ajustarlos.':'Colors taken from your logo. You can adjust them.'))
  }
  const words=contrast(button,'#ffffff')<4.5?(es?'El texto de los botones va oscuro para que se lea.':'Button text goes dark so it can be read.'):''
  const changed=marks.includes('primary')||marks.includes('secondary')||Boolean(design.custom?.second)
  return <section className="page-colors" aria-label={es?'Colores de la página':'Page colors'}>
    <ColorRow es={es} disabled={disabled} label={es?'Principal':'Main'} help={es?'Fondo de la página':'Page background'} value={main} onPick={color=>pick({main:color})}/>
    <ColorRow es={es} disabled={disabled} label={es?'Secundario':'Second'} help={es?'Secciones y tarjetas':'Sections and cards'} value={second} onPick={color=>pick({second:color})}/>
    <ColorRow es={es} disabled={disabled} label={es?'Acento':'Accent'} help={es?'Botones y enlaces':'Buttons and links'} value={button} onPick={color=>pick({button:color})}/>
    <label className="page-mode"><span>{es?'Claro y oscuro':'Light and dark'}</span><select disabled={disabled} value={mode} onChange={event=>{last.current=0;commit(applyCustomize(design,undefined,{mode:(event.target.value||'style') as 'auto'|'style'}).design)}}>
      <option value="auto">{es?'Los dos, elige quien visita':'Both, the visitor chooses'}</option><option value="light">{es?'Siempre claro':'Always light'}</option><option value="dark">{es?'Siempre oscuro':'Always dark'}</option><option value="">{es?'Como el estilo':'As the style'}</option></select></label>
    {mode==='auto'&&preview&&theme&&<div className="page-mode-view" role="group" aria-label={es?'Ver la vista previa en':'Show the preview in'}>
      {(['light','dark'] as const).map(key=><button type="button" key={key} aria-pressed={theme.mode===key} onClick={()=>preview[1](key)}>{key==='light'?<Sun size={18} aria-hidden="true"/>:<Moon size={18} aria-hidden="true"/>}{key==='light'?(es?'Claro':'Light'):(es?'Oscuro':'Dark')}</button>)}</div>}
    <p className="page-colors-note" role="status">{[logoNote,words,theme?.notes.includes('moved')?(es?'El acento se parece al fondo: lo ajusté un poco en la página. Tu color original queda guardado.':'The accent is close to the background, so the page adjusts it a little. Your original color stays saved.'):theme?.notes.includes('edge')?(es?'El acento contrasta poco con el fondo: los botones llevan un borde.':'The accent is soft on this background, so buttons get an outline.'):''].filter(Boolean).join(' ')}</p>
    <div className="page-colors-actions">
      {logo&&<button type="button" disabled={disabled} onClick={()=>void fromLogo()}>{es?'Usar los colores del logo':'Use the logo colors'}</button>}
      {onUndo&&<button type="button" disabled={disabled} onClick={()=>{last.current=0;onUndo()}}>{es?'Deshacer':'Undo'}</button>}
      <button type="button" disabled={disabled||!changed} onClick={()=>{last.current=0;setLogoNote('');const next=applyCustomize(design,undefined,{reset:['colors']}).design;commit(template?{...next,primary:template.dark,secondary:template.accent}:next)}}>{es?'Restaurar colores':'Restore colors'}</button>
    </div>
  </section>
}
