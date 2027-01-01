import {useEffect,useRef,useState,type ReactNode} from 'react'
import {Clock,MapPin,Phone} from 'lucide-react'
import type {TemplateConfig,TemplateItem} from '../templateData'
import plate from '../assets/restaurant-preview/plate.webp'
import pizza from '../assets/restaurant-preview/pizza.webp'
import sushi from '../assets/restaurant-preview/sushi.webp'
import burger from '../assets/restaurant-preview/burger.webp'
import PipeScene from './PipeScene'
import './covers.css'

export type CoverKind='puerta'|'plato'|'antes-despues'
export const coverFor:Record<string,CoverKind>={'northline-barber':'puerta','mesa-viva':'plato','agua-clara-plumbing':'antes-despues'}
type Words={title:string;text:string;about:[string,string];arrived?:string}
const words:Record<CoverKind,{es:Words;en:Words}>={
 puerta:{
  es:{title:'Entra. Tu silla te espera.',text:'Cortes y barba con cita, sin fila.',arrived:'Ya estás adentro.',about:['Un corte bien hecho toma su tiempo','Escoge tu servicio, tu barbero y la hora que te conviene. Cuando llegues, la silla es tuya.']},
  en:{title:'Step in. Your chair is waiting.',text:'Cuts and beards by appointment, no line.',arrived:'You are inside.',about:['A good cut takes its time','Pick your service, your barber and the time that suits you. When you arrive, the chair is yours.']}},
 plato:{
  es:{title:'Pizza, sushi y parrilla en una sola mesa.',text:'Pide para recoger o reserva y quédate.',about:['Nadie tiene que ceder','Uno quiere pizza, otro sushi y otro hamburguesa. Aquí comen todos juntos.']},
  en:{title:'Pizza, sushi and grill at one table.',text:'Order for pickup, or book and stay.',about:['Nobody has to give in','One wants pizza, one wants sushi, one wants a burger. Here everyone eats together.']}},
 'antes-despues':{
  es:{title:'De la gotera a la calma.',text:'Reparamos fugas, tapones e instalaciones en tu casa.',about:['Sabes quién llega y a qué hora','Reserva la visita, recibe al técnico y aprueba el trabajo antes de empezar.']},
  en:{title:'From the drip to peace of mind.',text:'We fix leaks, clogs and installations at your home.',about:['You know who is coming, and when','Book the visit, meet the technician and approve the work before it starts.']}},
}
/** The sample speaks to the business's customers, not about the template. */
export const coverConfig=(config:TemplateConfig,kind:CoverKind,es:boolean):TemplateConfig=>{
 const copy=words[kind][es?'es':'en']
 return {...config,aboutTitle:copy.about[0],aboutText:copy.about[1],trust:[]}
}

/** How far the reader is through the cover (always the first thing on the page), written as --p (0 to 1) so only transforms and opacity follow it. */
function useTravel(){
 const ref=useRef<HTMLElement>(null)
 useEffect(()=>{
  const node=ref.current,view=node?.ownerDocument.defaultView
  if(!node||!view||view.matchMedia('(prefers-reduced-motion: reduce)').matches)return
  let frame=0
  const draw=()=>{
   frame=0
   const height=node.offsetHeight,room=node.dataset.pinned?height-(node.firstElementChild as HTMLElement).offsetHeight:height*.6
   node.style.setProperty('--p',Math.min(1,Math.max(0,view.scrollY/Math.max(1,room))).toFixed(4))
  }
  const ask=()=>{if(!frame)frame=view.requestAnimationFrame(draw)}
  draw()
  view.addEventListener('scroll',ask,{passive:true});view.addEventListener('resize',ask)
  return()=>{view.removeEventListener('scroll',ask);view.removeEventListener('resize',ask);if(frame)view.cancelAnimationFrame(frame)}
 },[])
 return ref
}

type Props={config:TemplateConfig;kind:CoverKind;es:boolean;book:(item?:TemplateItem)=>void;catalog:()=>void}
function Actions({config,es,book,catalog}:Omit<Props,'kind'>){
 return <div className="wfc-actions">
  <button type="button" className="wfc-main" onClick={()=>book()}>{config.bookingLabel}</button>
  <button type="button" className="wfc-more" onClick={catalog}>{config.cartEnabled&&config.items.some(item=>item.type==='product'&&item.price)&&config.category!=='Barbería'&&config.category!=='Barber'?(es?'Ver el menú':'See the menu'):(es?'Ver servicios y precios':'See services and prices')}</button>
 </div>
}
function Facts({config,es}:{config:TemplateConfig;es:boolean}){
 const rows:Array<[typeof Clock,string,string]>=[[MapPin,es?'Dirección':'Address',config.location],[Clock,es?'Horario':'Hours',config.hours],[Phone,es?'Teléfono':'Phone',config.phone]]
 return <dl className="wfc-facts">{rows.filter(row=>row[2]).map(([Icon,label,value])=><div key={label}><dt><Icon size={20} strokeWidth={2} aria-hidden="true"/><span className="wfc-sr">{label}</span></dt><dd>{value}</dd></div>)}</dl>
}

function Doors({config,es,...actions}:Omit<Props,'kind'>){
 const ref=useTravel(),copy=words.puerta[es?'es':'en']
 return <section ref={ref} className="wfc wfc-doors" data-pinned="1"><div className="wfc-stage">
  <div className="wfc-room" aria-hidden="true">
   {/* The cover photo is tall; wide screens need a wide one so nobody is cut off. */}
   <picture><source media="(min-width:900px)" srcSet="/template-images/7518731.jpg"/><img className="wfc-inside" src={config.heroImage} alt=""/></picture>
   <div className="wfc-front">
    <div className="wfc-sign">{config.shortName}</div>
    <div className="wfc-leaves"><i className="wfc-leaf"><b/></i><i className="wfc-leaf right"><b/></i></div>
   </div>
  </div>
  <div className="wfc-copy">
   <div className="wfc-lines"><div className="wfc-before"><h1>{copy.title}</h1><p>{copy.text}</p></div><p className="wfc-after" aria-hidden="true">{copy.arrived}</p></div>
   <Actions config={config} es={es} {...actions}/>
  </div>
 </div></section>
}
function Plate({config,es,...actions}:Omit<Props,'kind'>){
 const ref=useTravel(),copy=words.plato[es?'es':'en']
 return <section ref={ref} className="wfc wfc-plate" data-pinned="1"><div className="wfc-stage">
  <div className="wfc-copy"><h1>{copy.title}</h1><p>{copy.text}</p><Actions config={config} es={es} {...actions}/></div>
  <div className="wfc-table" aria-hidden="true">
   <img className="wfc-tray" src={plate} alt=""/>
   <img className="wfc-food pizza" src={pizza} alt=""/><img className="wfc-food sushi" src={sushi} alt=""/><img className="wfc-food burger" src={burger} alt=""/>
  </div>
 </div></section>
}
function Compare({config,es,...actions}:Omit<Props,'kind'>){
 const ref=useTravel(),copy=words['antes-despues'][es?'es':'en'],[cut,setCut]=useState(52),[touched,setTouched]=useState(false)
 return <section ref={ref} className="wfc wfc-compare"><div className="wfc-stage">
  <div className="wfc-copy"><h1>{copy.title}</h1><p>{copy.text}</p><Actions config={config} es={es} {...actions}/></div>
  <div className="wfc-split" data-touched={touched||undefined} style={{'--cut':cut+'%'} as React.CSSProperties}>
   <PipeScene fixed/><div className="wfc-old"><PipeScene/></div>
   <span className="wfc-tag" data-side="before">{es?'Antes':'Before'}</span><span className="wfc-tag" data-side="after">{es?'Después':'After'}</span>
   <i className="wfc-handle" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6-6 6 6 6M15 6l6 6-6 6"/></svg></i>
   <input type="range" min={0} max={100} value={cut} aria-label={es?'Comparar antes y después':'Compare before and after'} aria-valuetext={es?`${cut}% antes`:`${cut}% before`} onChange={event=>{setTouched(true);setCut(Number(event.target.value))}}/>
  </div>
 </div></section>
}
export default function TemplateCover({kind,...props}:Props){
 const covers:Record<CoverKind,ReactNode>={puerta:<Doors {...props}/>,plato:<Plate {...props}/>,'antes-despues':<Compare {...props}/>}
 return <>{covers[kind]}<Facts config={props.config} es={props.es}/></>
}
