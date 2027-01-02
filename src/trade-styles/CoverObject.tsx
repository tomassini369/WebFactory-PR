import {useId,useState,type CSSProperties} from 'react'
import type {TemplateConfig,TemplateItem} from '../templateData'
import type {TradeStyleId} from '../../shared/page-styles.mjs'
import BuildObject,{isBuild} from './BuildObject'
import CareObject,{isCare} from './CareObject'
import ShineObject,{isShine} from './ShineObject'
import HandsObject,{isHands} from './HandsObject'
import FrontObject,{isFront} from './FrontObject'
import FeastObject,{isFeast} from './FeastObject'
import TruckObject,{isTruck} from './TruckObject'
import CityObject,{isCity} from './CityObject'
import MomentObject,{isMoment} from './MomentObject'
import LessonObject,{isLesson} from './LessonObject'
import PipeScene from './PipeScene'

type Props={kind:TradeStyleId;config:TemplateConfig;es:boolean;on:boolean;toggle:()=>void;choose:(item:TemplateItem)=>void;price:(item:TemplateItem)=>string}
const labels:Partial<Record<TradeStyleId,[string,string,string,string]>>={
 poste:['Girar el poste','Parar el poste','Spin the pole','Stop the pole'],maquina:['Pasar la máquina','Volver a empezar','Run the clippers','Start over'],
 navaja:['Abrir la navaja','Cerrar la navaja','Open the razor','Close the razor'],autor:['Levantar la tapa','Tapar el plato','Lift the cover','Cover the plate'],
 linea:['Alinear la foto','Separar la foto','Line the photo up','Split the photo'],flujo:['Dejar pasar el agua','Detener el agua','Let the water through','Stop the water'],
 platino:['Encender la luz','Apagar la luz','Turn the light on','Turn the light off'],marmol:['Abrir la ducha','Cerrar la ducha','Turn the shower on','Turn the shower off'],
 agua:['Abrir la llave','Cerrar la llave','Open the tap','Close the tap'],urgencia:['Cerrar la llave de paso','Abrir la llave de paso','Shut the main valve','Open the main valve'],
}
const ticks=Array.from({length:11},(_,i)=>-130+i*26)

/** The thing each trade is known for. Tap it and it does its job. */
export default function CoverObject({kind,config,es,on,toggle,choose,price}:Props){
 const gradient=useId().replace(/:/g,''),[cut,setCut]=useState(50),[dish,setDish]=useState(0),photo=config.heroImage
 if(kind==='fonda')return <div className="ag-object ts-board">
  <p>{es?'Menú de hoy':'Today’s menu'}</p>
  {config.items.slice(0,4).map(item=><button type="button" key={item.id} onClick={()=>choose(item)}><span>{item.name}</span><i aria-hidden="true"/><b>{price(item)}</b></button>)}
 </div>
 if(kind==='hogar')return <div className="ag-object ts-split" style={{'--cut':cut+'%'} as CSSProperties}>
  <PipeScene fixed/><div className="ts-old"><PipeScene/></div>
  <span className="ts-tag" data-side="before">{es?'Antes':'Before'}</span><span className="ts-tag" data-side="after">{es?'Después':'After'}</span>
  <i className="ts-handle" aria-hidden="true"><svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round"><path d="m9 6-6 6 6 6M15 6l6 6-6 6"/></svg></i>
  <input type="range" min={0} max={100} value={cut} aria-label={es?'Comparar antes y después':'Compare before and after'} aria-valuetext={es?`${cut}% antes`:`${cut}% before`} onChange={event=>setCut(Number(event.target.value))}/>
 </div>
 if(kind==='costa'){
  const slides=[{id:'cover',image:photo,name:''},...config.items.filter(item=>item.image&&item.image!==photo&&!item.appointment)].filter(slide=>slide.image),shown=slides[dish%Math.max(1,slides.length)]
  const name=shown?.name||config.items.find(item=>item.image===photo)?.name
  return <button type="button" className="ag-object ts-plate" disabled={slides.length<2} aria-label={es?'Ver otro plato':'See another dish'} onClick={()=>setDish(dish+1)} style={{'--turn':dish*120+'deg'} as CSSProperties}>
   <i className="ts-rim"/>{shown&&<img key={shown.id} src={shown.image} alt=""/>}{name&&<span>{name}</span>}
  </button>
 }
 if(kind==='fresco'){
  const tiles=[{id:'cover',image:photo},...config.items.filter(item=>item.image&&item.image!==photo&&!item.appointment)].filter(tile=>tile.image).slice(0,4)
  const name=config.items.find(item=>item.image===tiles[dish%Math.max(1,tiles.length)]?.image)?.name
  return <button type="button" className="ag-object ts-bento" data-count={tiles.length} disabled={tiles.length<2} aria-label={es?'Ver otro plato':'See another dish'} onClick={()=>setDish(dish+1)}>
   {tiles.map((tile,i)=><span key={tile.id} data-at={(i-dish%tiles.length+tiles.length)%tiles.length}><img src={tile.image} alt=""/></span>)}{name&&<b>{name}</b>}
  </button>
 }
 if(kind==='perla'){
  const plates=[{id:'cover',image:photo},...config.items.filter(item=>item.image&&item.image!==photo&&!item.appointment)].filter(plate=>plate.image).slice(0,3),front=plates[dish%Math.max(1,plates.length)]
  const name=config.items.find(item=>item.image===front?.image)?.name
  return <button type="button" className="ag-object ts-orbit" disabled={plates.length<2} aria-label={es?'Ver otro plato':'See another dish'} onClick={()=>setDish(dish+1)}>
   <i className="ts-ring"/>{plates.map((plate,i)=><span key={plate.id} data-at={(i-dish%plates.length+plates.length)%plates.length}><img src={plate.image} alt=""/></span>)}{name&&<b>{name}</b>}
  </button>
 }
 if(isLesson(kind))return <LessonObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 if(isMoment(kind))return <MomentObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 if(isCity(kind))return <CityObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 if(isTruck(kind))return <TruckObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 if(isFeast(kind))return <FeastObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 if(isFront(kind))return <FrontObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 if(isHands(kind))return <HandsObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 if(isShine(kind))return <ShineObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 if(isBuild(kind))return <BuildObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 if(isCare(kind))return <CareObject kind={kind} photo={photo} es={es} on={on} toggle={toggle}/>
 const words=labels[kind]!
 return <button type="button" className={'ag-object ts-'+kind+'-object'} aria-pressed={on} aria-label={words[(es?0:2)+(on?1:0)]} onClick={toggle}>
  {kind==='poste'&&<><i className="ts-pole"><b/></i><span className="ts-arch"><img src={photo} alt=""/></span><i className="ts-pole"><b/></i></>}
  {kind==='linea'&&[0,1,2,3,4].map(i=><span key={i} className="ts-strip" style={{'--i':i} as CSSProperties}><img src={photo} alt=""/></span>)}
  {kind==='flujo'&&<><span className="ts-port"><img src={photo} alt=""/></span><svg className="ts-route" viewBox="0 0 560 560" aria-hidden="true">{['#0d3b2e','#f0fff5','#5fc58d'].map((color,i)=><path key={color} className={i===2?'ts-flow':undefined} d="M20 90H410a70 70 0 0 1 70 70V330a70 70 0 0 1-70 70H150a60 60 0 0 0-60 60V560" fill="none" stroke={color} strokeWidth={[64,46,26][i]} strokeLinejoin="round"/>)}{[[150,90,0],[480,245,90],[280,400,0]].map(([x,y,turn])=><rect key={x} x={x-20} y={y-42} width="40" height="84" rx="10" fill="#0d3b2e" transform={`rotate(${turn} ${x} ${y})`}/>)}</svg></>}
  {kind==='platino'&&<><span className="ts-led"><img src={photo} alt=""/></span><i className="ts-tube"/></>}
  {kind==='marmol'&&<><span className="ts-bath"><img src={photo} alt=""/><i/><i/></span><svg className="ts-shower" viewBox="0 0 400 120" aria-hidden="true"><path d="M186 0h28v62h-28z" fill="#4a5157"/><path d="M190 0h6v62h-6z" fill="#aab2b8"/><rect x="40" y="58" width="320" height="34" rx="8" fill="#22272b"/><path d="M48 62h304v5H48z" fill="#8d979e"/>{Array.from({length:15},(_,i)=><rect key={i} x={62+i*19} y="92" width="8" height="7" rx="2" fill="#8d979e"/>)}</svg></>}
  {kind==='maquina'&&<><img src={photo} alt=""/><i className="ts-hair"/><svg className="ts-clipper" viewBox="0 0 220 420" aria-hidden="true">
   <path d="M34 34h152v26H34z" fill="#c9d0da"/>{Array.from({length:15},(_,i)=><path key={i} d={`M${38+i*10} 8h6v30h-6z`} fill="#eef2f7"/>)}
   <path d="M26 58h168l-14 70H40z" fill="#8d97a6"/><path d="M40 126h140c14 60 10 120 2 180-6 48-20 92-38 108H76c-18-16-32-60-38-108-8-60-12-120 2-180z" fill="#11131f"/><path d="M62 146h96c8 50 6 104 0 156-3 30-10 56-20 74H82c-10-18-17-44-20-74-6-52-8-106 0-156z" fill="#23273a"/>
   <rect x="92" y="176" width="36" height="84" rx="18" fill="#0b0d18"/><rect className="ts-switch" x="97" y="216" width="26" height="38" rx="13" fill="#eef2f7"/></svg></>}
  {kind==='navaja'&&<><span className="ts-oval"><img src={photo} alt=""/></span><svg className="ts-razor" viewBox="0 0 520 190" aria-hidden="true">
   <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fdfdfb"/><stop offset=".45" stopColor="#aeb4b8"/><stop offset=".55" stopColor="#eef0f0"/><stop offset="1" stopColor="#6e767b"/></linearGradient></defs>
   <g className="ts-blade"><path d="M262 84 52 68c-20 0-30 12-30 34v30c0 10 6 14 16 14l206-22 30-18z" fill={`url(#${gradient})`}/><path d="M38 138 244 117" stroke="#fff" strokeWidth="4"/><path d="M262 84l64 6c22 2 30 22 12 30l-66-12z" fill="#9aa1a5"/></g>
   <path d="M250 82c60-18 160-16 224 16 24 12 22 44-2 46-66 4-166-10-224-34-14-6-12-24 2-28z" fill="#6d3a22"/><path d="M262 90c60-12 146-8 204 18" fill="none" stroke="#c17a4a" strokeWidth="5" strokeLinecap="round"/><circle cx="270" cy="98" r="9" fill="#dda75a"/><circle cx="462" cy="122" r="7" fill="#dda75a"/></svg></>}
  {kind==='autor'&&<><span className="ts-dish"><img src={photo} alt=""/></span><svg className="ts-cloche" viewBox="0 0 400 260" aria-hidden="true">
   <defs><linearGradient id={gradient} x1="0" y1="0" x2="1" y2=".4"><stop offset="0" stopColor="#8e8a84"/><stop offset=".22" stopColor="#f7f5f1"/><stop offset=".42" stopColor="#b6b1a9"/><stop offset=".7" stopColor="#77726b"/><stop offset=".9" stopColor="#d9d5cd"/><stop offset="1" stopColor="#6a655e"/></linearGradient></defs>
   <circle cx="200" cy="22" r="16" fill={`url(#${gradient})`}/><path d="M192 36h16v16h-16z" fill="#8e8a84"/><path d="M26 232C26 120 104 50 200 50s174 70 174 182z" fill={`url(#${gradient})`}/><path d="M92 190c8-52 34-86 70-104" fill="none" stroke="#fff" strokeWidth="10" strokeLinecap="round" opacity=".75"/><rect x="8" y="230" width="384" height="20" rx="10" fill={`url(#${gradient})`}/></svg></>}
  {kind==='agua'&&<svg className="ts-tap" viewBox="0 0 420 520" aria-hidden="true">
   <defs><linearGradient id={gradient} x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#fbfeff"/><stop offset=".4" stopColor="#9fb6c3"/><stop offset=".55" stopColor="#e8f1f5"/><stop offset="1" stopColor="#5d7786"/></linearGradient></defs>
   <g className="ts-stream"><path d="M58 300h44V900H58z" fill="#0a6ea8"/><path d="M68 300h8V900h-8z" fill="#8fd0f2"/></g>
   <path d="M420 150H196C96 150 42 196 42 290v14h76v-14c0-44 26-64 78-64h224z" fill={`url(#${gradient})`}/><rect x="34" y="286" width="92" height="26" rx="8" fill="#6d8795"/><path d="M262 116h62v40h-62z" fill="#8ba4b1"/>
   <g className="ts-lever"><rect x="196" y="78" width="194" height="42" rx="21" fill={`url(#${gradient})`}/><circle cx="293" cy="99" r="34" fill="#dbe8ee" stroke="#7f98a6" strokeWidth="6"/></g></svg>}
  {kind==='urgencia'&&<svg className="ts-gauge" viewBox="0 0 400 460" aria-hidden="true">
   <path d="M160 356h80v104h-80z" fill="#3b3728"/><path d="M142 380h116v28H142z" fill="#15130c"/><circle cx="200" cy="196" r="186" fill="#15130c"/><circle cx="200" cy="196" r="160" fill="#fffdf3"/>
   <g fill="none" strokeWidth="30" pathLength="100"><path d="M110 270A116 116 0 0 1 124 109" stroke="#2c8a4b"/><path d="M134 101A116 116 0 0 1 266 101" stroke="#e5a50a"/><path d="M276 109A116 116 0 0 1 290 270" stroke="#b3121a"/></g>
   {ticks.map(angle=><path key={angle} d="M200 52v20" stroke="#15130c" strokeWidth="6" transform={`rotate(${angle} 200 196)`}/>)}
   <text x="200" y="300" textAnchor="middle">{on?(es?'BAJO CONTROL':'UNDER CONTROL'):(es?'PRESIÓN':'PRESSURE')}</text>
   <g className="ts-needle"><path d="M192 214 200 78l8 136z" fill="#15130c"/></g><circle cx="200" cy="196" r="20" fill="#15130c"/></svg>}
 </button>
}
