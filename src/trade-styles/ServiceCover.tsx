import {useEffect,useRef,useState,type CSSProperties,type MouseEvent,type ReactNode} from 'react'
import {ArrowRight,Clock,MapPin,Phone} from 'lucide-react'
import type {TemplateConfig,TemplateItem} from '../templateData'
import type {TradeStyleId} from '../../shared/page-styles.mjs'
import {isFoodStyle} from '../../shared/page-styles.mjs'
import {nameLines} from '../artist-genres/name-lines'
import CoverObject from './CoverObject'
import '../artist-genres/genres.css'
import './trades.css'
import './care.css'
import './build.css'
import './shine.css'
import './hands.css'
import './front.css'
import './feast.css'
import './truck.css'
import './city.css'
import './moments.css'
import './lessons.css'

const dollars=(value:number,es:boolean)=>new Intl.NumberFormat(es?'es-US':'en-US',{style:'currency',currency:'USD',minimumFractionDigits:value%1?2:0}).format(value)

/** Cover for a trade: its own object, the business's real services one tap away, and where, when and how to reach them. */
export default function ServiceCover({look,config,es,social,book,catalog,locationHref,phoneHref,edit,view,table}:{/** Opens one dish or product, with its sizes and extras. */view?:(item:TemplateItem)=>void;/** The table whose QR opened the page: the cover asks for the order instead of a booking. */table?:string;look:TradeStyleId;config:TemplateConfig;es:boolean;social:ReactNode;book:(item?:TemplateItem)=>void;catalog?:()=>void;locationHref?:string;phoneHref?:string;edit?:(field:string,id?:string)=>void}){
 const cover=useRef<HTMLElement>(null),[on,setOn]=useState(false),[away,setAway]=useState(false)
 // The object does its job once when the page opens; after that it obeys the reader.
 useEffect(()=>{const timer=setTimeout(()=>setOn(true),700);return()=>clearTimeout(timer)},[])
 useEffect(()=>{
  if(!cover.current||typeof IntersectionObserver!=='function')return
  const seen=new IntersectionObserver(([entry])=>setAway(!entry.isIntersecting))
  seen.observe(cover.current);return()=>seen.disconnect()
 },[])
 const t=(a:string,b:string)=>es?a:b,lines=nameLines(config.name)
 const field=(name:string)=>edit?{'data-page-edit':name,onClick:(event:MouseEvent)=>{event.preventDefault();event.stopPropagation();edit(name)}}:{}
 const price=(item:TemplateItem)=>item.displayPrice??(item.price?dollars(item.price,es):t('Gratis','Free'))
 const choose=(item:TemplateItem)=>edit?edit('catalog',item.id):item.appointment&&config.bookingEnabled?book(item):view?view(item):catalog?.()
 const food=isFoodStyle(look)
 // A shop sells from its catalogue and an agency shows homes: the cover says so.
 const sells=!food&&config.cartEnabled,shop=sells&&!config.bookingEnabled,homes=config.items.some(item=>item.type==='listing')
 const order=food&&config.cartEnabled&&Boolean(catalog)
 const picks=look==='fonda'?[]:config.items.filter(item=>item.price||!item.appointment||!food).slice(0,3)
 return <section ref={cover} className={'ag-cover ts-cover ts-'+look} data-on={on||undefined} data-away={away||undefined} style={{'--len':Math.max(4,...lines.map(line=>line.length))} as CSSProperties}>
  <div className="ag-stage">
   {look==='costa'&&<div className="ts-sea" aria-hidden="true">{[0,1,2].map(i=><svg key={i} viewBox="0 0 2400 160" preserveAspectRatio="none"><path d="M0 60Q150 0 300 60T600 60T900 60T1200 60T1500 60T1800 60T2100 60T2400 60V160H0Z"/></svg>)}</div>}
   {look==='agua'&&<div className="ts-water" aria-hidden="true"><svg viewBox="0 0 2400 80" preserveAspectRatio="none"><path d="M0 40Q100 8 200 40T400 40T600 40T800 40T1000 40T1200 40T1400 40T1600 40T1800 40T2000 40T2200 40T2400 40V80H0Z"/></svg><i/></div>}
   {(look==='fonda'||look==='agua'||look==='urgencia'||look==='hogar')&&<img className="ag-photo" src={config.heroImage} alt="" {...field('hero')}/>}
   {config.plainCover?<div className="ag-object pc-photo" {...field('hero')}><img src={config.heroImage} alt=""/></div>:<CoverObject kind={look} config={config} es={es} on={on} toggle={edit?()=>edit('hero'):()=>setOn(!on)} choose={choose} price={price}/>}
   <div className="ag-copy">
    {edit&&<button type="button" className="wf-edit-chip" onClick={()=>edit('hero')}>{t('Editar portada','Edit cover')}</button>}
    <h1 {...field(es?'nameEs':'nameEn')}>{lines.map((line,i)=><span key={i}>{line} </span>)}</h1>
    {config.headline!==config.name&&<p>{config.headline}</p>}
    <div className="ag-actions">
     {order&&<button type="button" data-do="browse" className="ag-main" onClick={catalog}>{table?t('Pedir a la ','Order to ')+table:config.browseLabel||t('Ordenar','Order')}</button>}
     {config.bookingEnabled&&!(table&&order)&&<button type="button" data-do="book" className={order?'ag-more':'ag-main'} onClick={()=>book()}>{config.bookingLabel}</button>}
     {look==='urgencia'&&phoneHref&&<a className="ag-more" href={phoneHref}><Phone size={20} aria-hidden="true"/>{t('Llamar','Call')}</a>}
     {catalog&&!order&&<button type="button" data-do="browse" className={shop?'ag-main':'ag-more'} onClick={catalog}>{config.browseLabel?config.browseLabel:food?t('Ver el menú','See the menu'):sells?t('Ver la tienda','Shop now'):homes?t('Ver propiedades','See homes'):t('Ver servicios','See services')}</button>}
    </div>
   </div>
  </div>
  {picks.length>0&&<div className="ts-picks" role="group" aria-label={sells?t('Productos destacados','Featured products'):homes?t('Propiedades destacadas','Featured homes'):t('Servicios más pedidos','Popular services')} data-count={picks.length}>
   {picks.map(item=><button type="button" key={item.id} onClick={()=>choose(item)}><span><strong>{item.name}</strong><small>{price(item)}</small></span><i aria-hidden="true"><ArrowRight size={20}/></i></button>)}
  </div>}
  <div className="ag-facts">
   {(config.location||locationHref)&&<div {...field('address')}><MapPin size={20} aria-hidden="true"/><p><small>{t('Ubicación','Location')}</small>{locationHref?<a href={locationHref} target="_blank" rel="noreferrer">{config.location||'Google Maps'}</a>:config.location}</p></div>}
   {config.hours&&<div {...field('hours')}><Clock size={20} aria-hidden="true"/><p><small>{t('Horario','Hours')}</small>{config.hours}</p></div>}
   {config.phone&&<div {...field('phone')}><Phone size={20} aria-hidden="true"/><p><small>{t('Teléfono','Phone')}</small>{phoneHref?<a href={phoneHref}>{config.phone}</a>:config.phone}</p></div>}
   {social}
   {edit&&<button type="button" className="wf-edit-chip" onClick={()=>edit('social')}>{t('Editar redes','Edit social links')}</button>}
  </div>
 </section>
}
