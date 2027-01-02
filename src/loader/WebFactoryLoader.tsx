/*
 * Pantalla de carga: la guagua 3D de WebFactory PR recorre la misma calle de la portada.
 * Al terminar acelera y descubre la página justo detrás de ella.
 * Imágenes propias, hechas con la escena 3D de la portada (src/calle-boricua/CalleViva.tsx).
 */
import {useEffect,useRef,useState,type CSSProperties} from 'react'
import {useWebFactoryTheme} from '../theme'
import calleDia from './media/calle-dia.webp'
import calleNoche from './media/calle-noche.webp'
import guaguaDia from './media/guagua-dia.webp'
import guaguaNoche from './media/guagua-noche.webp'
import ruedasDia from './media/ruedas-dia.webp'
import ruedasNoche from './media/ruedas-noche.webp'
import './webfactory-loader.css'

const MEDIOS={dia:{calle:calleDia,guagua:guaguaDia,ruedas:ruedasDia},noche:{calle:calleNoche,guagua:guaguaNoche,ruedas:ruedasNoche}}
/** Medidas en metros de la escena 3D, desde el centro de la guagua y el borde de las casas. Si cambian las imágenes, cambian estas. */
const X=-4.4222,ANCHO=9.3,RUEDAS=[-3.3,1.0222]
const ENTRA=900,SALE=1150,FUNDE=300

const mueve=(el:HTMLElement,x:number)=>{el.style.transform=`translate3d(${x}px,0,0)`}

export default function WebFactoryLoader({done=false,label='Cargando negocios de Puerto Rico…',onExited}:{done?:boolean;label?:string;onExited?:()=>void}){
 const {theme}=useWebFactoryTheme()
 const [luz]=useState<'dia'|'noche'>(theme==='dark'?'noche':'dia'),medios=MEDIOS[luz]
 const [lista,setLista]=useState(false)
 const pantalla=useRef<HTMLDivElement>(null),guagua=useRef<HTMLDivElement>(null),x=useRef<number|null>(null)

 useEffect(()=>{
  let vivo=true
  void Promise.all(Object.values(medios).map(src=>{const i=new Image();i.src=src;return i.decode()})).then(()=>{if(vivo)setLista(true)},()=>{/* sin imágenes queda el cielo con el mensaje */})
  return()=>{vivo=false}
 },[medios])

 // entra desde la izquierda cuando sus imágenes ya se pueden pintar
 useEffect(()=>{
  const el=guagua.current;if(!lista||done||!el||x.current!==null)return
  if(window.matchMedia('(prefers-reduced-motion:reduce)').matches){x.current=0;mueve(el,0);return}
  const desde=-window.innerWidth/2-(X+ANCHO)*metro(el);let raf=0,t0=0
  const paso=(t:number)=>{t0||=t;const p=Math.min(1,(t-t0)/ENTRA);x.current=desde*Math.pow(1-p,3);mueve(el,x.current);if(p<1)raf=requestAnimationFrame(paso)}
  raf=requestAnimationFrame(paso);return()=>cancelAnimationFrame(raf)
 },[lista,done])

 useEffect(()=>{
  const caja=pantalla.current,el=guagua.current;if(!done||!caja||!el)return
  let raf=0,t0=0
  // sin guagua a la vista, o con movimiento reducido, solo se desvanece
  if(x.current===null||window.matchMedia('(prefers-reduced-motion:reduce)').matches){
   caja.classList.add('wfl-funde');const t=window.setTimeout(()=>onExited?.(),FUNDE);return()=>clearTimeout(t)
  }
  const m=metro(el),w=window.innerWidth,inicio=x.current,cola=w/2+X*m,lejos=w*.8-X*m-inicio
  const paso=(t:number)=>{
   t0||=t;const p=Math.min(1,(t-t0)/SALE),e=Math.min(1,p/.45)
   const dx=p<.2?-Math.sin(p/.2*Math.PI)*.028*w:Math.pow((p-.2)/.8,2.1)*lejos // toma impulso y acelera
   mueve(el,inicio+dx);caja.style.setProperty('--c',(inicio+dx+cola)*e*e+w*.1+'px')
   if(p<1)raf=requestAnimationFrame(paso);else onExited?.()
  }
  caja.classList.add('wfl-abre');raf=requestAnimationFrame(paso);return()=>cancelAnimationFrame(raf)
 },[done,onExited])

 return <div ref={pantalla} className={`wfl-screen${done?' is-done':''}`} data-luz={luz} role="status" aria-live="polite" aria-busy={!done}>
  <div className="wfl-fondo" aria-hidden="true"><div className="wfl-nubes"/>{lista&&<div className="wfl-calle" style={{backgroundImage:`url("${medios.calle}")`}}/>}</div>
  <div ref={guagua} className="wfl-guagua" aria-hidden="true">{lista&&<>
   <img className="wfl-cuerpo" src={medios.guagua} alt="" width={837} height={444}/>
   {RUEDAS.map((r,i)=><i key={r} className="wfl-rueda" style={{'--rx':r,backgroundImage:`url("${medios.ruedas}")`,backgroundPositionY:i*100+'%'} as CSSProperties}/>)}
   <span className="wfl-luces"/></>}</div>
  <p className="wfl-pie">{label}<span className="wfl-linea" aria-hidden="true"><i/></span></p>
 </div>
}

/** Píxeles por metro en esta pantalla (--m en la hoja de estilos). */
function metro(el:HTMLElement){return (el.querySelector<HTMLElement>('.wfl-cuerpo')?.offsetWidth??0)/ANCHO}
