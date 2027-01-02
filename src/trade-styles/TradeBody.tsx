import {useId,useMemo,useRef,useState,type CSSProperties,type MouseEvent,type ReactNode} from 'react'
import {motion,useMotionTemplate,useScroll,useTransform,type MotionValue} from 'framer-motion'
import {ArrowRight,Heart,Plus} from 'lucide-react'
import {orderedRows} from '../../shared/page-carousels.mjs'
import type {TradeBodyKind} from '../../shared/page-styles.mjs'
import type {TemplateConfig,TemplateItem} from '../templateData'
import {useCatalogLikes} from '../useCatalogLikes'
import {usePrefersReducedMotion} from '../usePrefersReducedMotion'
import './body.css'

type Attributes=Record<string,unknown>|undefined
export type TradeBodyProps={
 kind:TradeBodyKind;config:TemplateConfig;es:boolean;words:{services:string;intro:string;team:string;teamIntro:string}
 featured?:string[];storefront?:{siteId:string;slug:string};aboutUrls?:string[];hideAbout:boolean;catalogEnabled:boolean;teamBooking:boolean
 /** The team cards with their own turn; they tell who is in front. */
 team:(onFront?:(id:string)=>void)=>ReactNode
 book:(item?:TemplateItem,employeeId?:string)=>void;view:(item:TemplateItem)=>void;openCatalog:()=>void
 editing:boolean;editItem?:(id:string)=>void;editable:(field:string,label:string)=>Attributes;manage:(field:string,label:string)=>ReactNode
 order:(key:string)=>CSSProperties|undefined
}
const money=(value:number,es:boolean)=>new Intl.NumberFormat(es?'es-US':'en-US',{style:'currency',currency:'USD',minimumFractionDigits:value%1?2:0}).format(value)
const priceOf=(item:TemplateItem,es:boolean)=>item.displayPrice??(item.price?money(item.price,es):es?'Gratis':'Free')
const does=(item:TemplateItem,person:TemplateConfig['employees'][number])=>item.employeeIds?.includes(person.id)??item.employees?.some(name=>person.name.startsWith(name))??false
const first=(name:string)=>name.split(' ')[0]

/** What goes under the cover of a trade. Same data and same actions as every page, set out the way that trade works. */
export default function TradeBody(props:TradeBodyProps){
 const Body=props.kind==='barber'?Barber:props.kind==='bakery'?Bakery:Plumber
 return <Body {...props}/>
}

/** Photos of the business, without repeating the ones the services already show. */
function usePhotos({config,aboutUrls,editing,es,editable,hideAbout}:TradeBodyProps){
 return useMemo(()=>{
  const rows=[...config.gallery.map((src,i)=>({src,...editable('gallery-'+i,(es?'Galería ':'Gallery ')+(i+1))})),...(hideAbout?[]:aboutUrls||[]).map((src,i)=>({src,...editable('about-'+i,es?'Acerca de':'About')}))].filter((row,i,all)=>row.src&&all.findIndex(other=>other.src===row.src)===i)
  const fresh=rows.filter(row=>!config.items.some(item=>item.image===row.src))
  return editing||fresh.length<2?rows:fresh
 },[config,aboutUrls,editing,es,hideAbout])
}
function Like({item,likes,es}:{item:TemplateItem;likes:ReturnType<typeof useCatalogLikes>;es:boolean}){
 const on=likes.favorites.includes(item.id)
 return <button type="button" className="tb-like" disabled={likes.busy} aria-pressed={on} aria-label={(on?(es?'Quitar de Me gusta: ':'Unlike: '):(es?'Me gusta: ':'Like: '))+item.name} onClick={()=>likes.toggleFavorite(item.id)}><Heart size={22} fill={on?'currentColor':'none'} aria-hidden="true"/></button>
}
function All({count,shown,es,open,label}:{count:number;shown:number;es:boolean;open:()=>void;label?:string}){
 return label||count>shown?<button type="button" className="tb-all" onClick={open}>{label||(es?`Ver los ${count} servicios`:`See all ${count} services`)}<ArrowRight size={20} aria-hidden="true"/></button>:null
}
function Head({title,text}:{title:string;text?:string}){return <header className="tb-head"><h2>{title}</h2>{text&&<p>{text}</p>}</header>}
function About({config,editable,es}:TradeBodyProps){
 return <div className="tb-about"><h2 {...editable(es?'nameEs':'nameEn',es?'Nombre':'Name')}>{config.aboutTitle}</h2>{config.aboutText&&<p {...editable(es?'descriptionEs':'descriptionEn',es?'Descripción':'Description')}>{config.aboutText}</p>}</div>
}
const chips=(p:TradeBodyProps)=>({
 featured:p.manage('featured',p.es?'Administrar destacados':'Manage highlights'),members:p.manage('members',(p.es?'Administrar equipo':'Manage team')+' · '+p.config.employees.length),
 about:p.manage('about',p.es?'Editar Acerca de':'Edit About'),gallery:p.manage('gallery',p.es?'Editar galería':'Edit gallery'),
})

/* Barber: the chair on one side and the price board on the other. Whoever stands by the chair is the one you book. */
function Barber(props:TradeBodyProps){
 const {config,es,words,featured,storefront,team,book,view,openCatalog,editItem,order,catalogEnabled,teamBooking,hideAbout}=props
 const [open,setOpen]=useState(''),[front,setFront]=useState(config.employees[0]?.id||''),likes=useCatalogLikes(storefront,es),base=useId()
 const rows=orderedRows(config.items,featured,8).slice(0,10),barber=config.employees.find(person=>person.id===front),photos=usePhotos(props),chip=chips(props)
 const wall=useRef<HTMLElement>(null)
 return <>
  <section className="tb tb-shop" id="services" style={order('catalog')} data-team={config.employees.length>0||undefined}>
   {catalogEnabled&&<div className="tb-board">
    <Head title={words.services} text={words.intro}/>{chip.featured}
    <ul>{rows.map(item=>{
     const on=open===item.id,booking=Boolean(item.appointment&&config.bookingEnabled),who=config.employees.filter(person=>does(item,person)),withBarber=booking&&!teamBooking&&who.length>0?who.find(person=>person.id===barber?.id)||who[0]:undefined
     return <li key={item.id} data-open={on||undefined}>
      <button type="button" className="tb-row" aria-expanded={on} aria-controls={base+item.id} onClick={()=>editItem?editItem(item.id):setOpen(on?'':item.id)}>
       <span>{item.name}{booking&&!teamBooking&&who.length===1&&config.employees.length>1&&<small>{es?'Con':'With'} {first(who[0].name)}</small>}</span><b>{priceOf(item,es)}</b><Plus size={22} aria-hidden="true"/>
      </button>
      <div className="tb-open" id={base+item.id} hidden={!on}>
       {item.image&&<img src={item.image} alt="" loading="lazy"/>}
       <div>{item.description&&<p>{item.description}</p>}<div className="tb-do"><button type="button" className="tb-go" onClick={()=>booking?book(item,withBarber?.id):view(item)}>{booking?(withBarber?(es?'Reservar con ':'Book with ')+first(withBarber.name):es?'Reservar':'Book'):es?'Ver producto':'See product'}</button><Like item={item} likes={likes} es={es}/></div></div>
      </div>
     </li>
    })}</ul>
    {likes.message&&<p role="alert">{likes.message}</p>}
    <All count={config.items.length} shown={rows.length} es={es} open={openCatalog}/>
   </div>}
   {chip.members}
   {config.employees.length>0&&<div className="tb-chair" id="team"><Head title={words.team} text={words.teamIntro}/>{team(setFront)}</div>}
  </section>
  {chip.about}{chip.gallery}
  {(!hideAbout||photos.length>0)&&<section className="tb tb-wall" id="about" ref={wall} style={order('about')}>
   <Pole target={wall}/>
   {!hideAbout&&<About {...props}/>}
   {photos.length>0&&<div className="tb-mirrors" role="region" tabIndex={0} aria-label={es?'Fotos del negocio':'Photos of the business'}>{photos.map(({src,...edit})=><img key={src} {...edit} src={src} alt="" loading="lazy"/>)}</div>}
  </section>}
 </>
}
function Pole({target}:{target:React.RefObject<HTMLElement|null>}){
 const still=usePrefersReducedMotion(),{scrollYProgress}=useScroll({target,offset:['start end','end start']}),x=useTransform(scrollYProgress,[0,1],['-25%','0%'])
 return <div className="tb-pole" aria-hidden="true"><motion.i style={still?undefined:{x}}/></div>
}

/* Bakery: the shelves first, each thing with its price tag. Then the page rises like dough as it is scrolled. */
function Bakery(props:TradeBodyProps){
 const {config,es,words,featured,view,book,openCatalog,editItem,order,catalogEnabled,team}=props
 const goods=config.items.filter(item=>!item.appointment||!config.bookingEnabled),dates=config.items.filter(item=>item.appointment&&config.bookingEnabled),chip=chips(props)
 const shelf=orderedRows(goods,featured?.filter(id=>goods.some(item=>item.id===id)),8).slice(0,10)
 return <>
  {chip.featured}
  {catalogEnabled&&<section className="tb tb-case" id="services" style={order('catalog')}>
   <Head title={words.services} text={words.intro}/>
   {shelf.length>0&&<ul className="tb-shelf" data-count={Math.min(shelf.length,5)}>{shelf.map(item=><li key={item.id}><button type="button" onClick={()=>editItem?editItem(item.id):view(item)}>{item.image?<img src={item.image} alt="" loading="lazy"/>:<i aria-hidden="true"/>}<span><strong>{item.name}</strong><b>{priceOf(item,es)}</b></span></button></li>)}</ul>}
   <All count={1} shown={0} es={es} open={openCatalog} label={es?'Ver el menú completo':'See the full menu'}/>
   {dates.length>0&&<ul className="tb-dates">{dates.slice(0,4).map(item=><li key={item.id}><button type="button" onClick={()=>editItem?editItem(item.id):book(item)}><span><strong>{item.name}</strong>{item.description&&<small>{item.description}</small>}</span><ArrowRight size={24} aria-hidden="true"/></button></li>)}</ul>}
  </section>}
  {chip.members}
  {config.employees.length>0&&<section className="tb tb-crew" id="team" style={order('team')}><Head title={words.team} text={words.teamIntro}/>{team()}</section>}
  <Rise {...props}/>
 </>
}
function Rise(props:TradeBodyProps){
 const {order,hideAbout,editing}=props,photos=usePhotos(props),still=usePrefersReducedMotion(),ref=useRef<HTMLElement>(null),chip=chips(props)
 const moves=!still&&!editing&&photos.length>1,shown=moves?photos.slice(0,4):photos
 const {scrollYProgress}=useScroll({target:ref,offset:['start start','end end']})
 if(hideAbout&&!photos.length)return <>{chip.about}{chip.gallery}</>
 return <>{chip.about}{chip.gallery}<section ref={ref} className="tb tb-rise" id="about" data-moves={moves||undefined} style={{...order('about'),'--steps':shown.length} as CSSProperties}>
  <div className="tb-oven">
   {!hideAbout&&<About {...props}/>}
   {shown.length>0&&<div className="tb-dough">{shown.map(({src,...edit},i)=>moves&&i>0?<Layer key={src} src={src} at={(i-1)/(shown.length-1)} to={(i-.25)/(shown.length-1)} progress={scrollYProgress}/>:<img key={src} {...edit} src={src} alt="" loading="lazy"/>)}</div>}
  </div>
 </section></>
}
function Layer({src,at,to,progress}:{src:string;at:number;to:number;progress:MotionValue<number>}){
 const wide=useTransform(progress,[at,to],[0,150]),high=useTransform(progress,[at,to],[0,145]),clipPath=useMotionTemplate`ellipse(${wide}% ${high}% at 50% 100%)`
 return <motion.img src={src} alt="" loading="lazy" style={{clipPath}}/>
}

/* Plumber: pick the problem at its valve, see it, book it. The water runs down the page with the reader. */
function Plumber(props:TradeBodyProps){
 const {config,es,words,featured,storefront,team,book,view,openCatalog,editItem,order,catalogEnabled,teamBooking,hideAbout}=props
 const rows=orderedRows(config.items,featured,6).slice(0,8),[open,setOpen]=useState(rows[0]?.id||''),likes=useCatalogLikes(storefront,es),base=useId(),chip=chips(props),photos=usePhotos(props)
 const at=Math.max(0,rows.findIndex(item=>item.id===open))
 return <>
  {chip.featured}
  {catalogEnabled&&<section className="tb tb-finder" id="services" style={order('catalog')}>
   <Head title={words.services} text={words.intro}/>
   <ul style={{'--rows':rows.length,'--fill':rows.length>1?at/(rows.length-1):1} as CSSProperties}>{rows.map(item=>{
    const on=open===item.id,booking=Boolean(item.appointment&&config.bookingEnabled)
    return <li key={item.id} data-open={on||undefined}>
     <button type="button" className="tb-valve" aria-expanded={on} aria-controls={base+item.id} onClick={()=>editItem?editItem(item.id):setOpen(item.id)}>
      <svg viewBox="0 0 48 48" width="48" height="48" aria-hidden="true"><circle cx="24" cy="24" r="18" fill="none" stroke="currentColor" strokeWidth="5"/><path d="M24 6V42M8.4 15L39.6 33M39.6 15L8.4 33" stroke="currentColor" strokeWidth="4"/><circle cx="24" cy="24" r="6" fill="currentColor"/></svg>
      <span>{item.name}</span><b>{priceOf(item,es)}</b>
     </button>
     <div className="tb-case-file" id={base+item.id} hidden={!on}>
      {item.image&&<img src={item.image} alt="" loading="lazy"/>}
      <div>{item.description&&<p>{item.description}</p>}<div className="tb-do"><button type="button" className="tb-go" onClick={()=>booking?book(item):view(item)}>{booking?(es?'Reservar visita':'Book a visit'):es?'Ver detalles':'See details'}</button><Like item={item} likes={likes} es={es}/></div></div>
     </div>
    </li>
   })}</ul>
   {likes.message&&<p role="alert">{likes.message}</p>}
   <All count={config.items.length} shown={rows.length} es={es} open={openCatalog}/>
  </section>}
  {chip.gallery}
  {photos.length>0&&<Line photos={photos} style={order('gallery')}/>}
  {chip.members}{chip.about}
  {(config.employees.length>0||!hideAbout)&&<section className="tb tb-door" id="about" style={order('team')} data-team={config.employees.length>0||undefined}>
   {!hideAbout&&<About {...props}/>}
   {config.employees.length>0&&<div className="tb-chair" id="team"><Head title={words.team} text={words.teamIntro}/>{team()}</div>}
  </section>}
 </>
}
function Line({photos,style}:{photos:ReturnType<typeof usePhotos>;style?:CSSProperties}){
 const ref=useRef<HTMLElement>(null),still=usePrefersReducedMotion(),{scrollYProgress}=useScroll({target:ref,offset:['start 75%','end 65%']})
 return <section ref={ref} className="tb tb-line" style={style}><div className="tb-pipe" aria-hidden="true"><motion.i style={still?undefined:{scaleY:scrollYProgress}}/></div>{photos.map(({src,...edit},i)=><figure key={src} style={{'--row':i+1} as CSSProperties}><img {...edit} src={src} alt="" loading="lazy"/></figure>)}</section>
}

const visitTitle={barber:['Pasa por la barbería','Come by the shop'],bakery:['Pasa por la panadería','Come by the bakery'],plumbing:['Cuéntanos qué pasó','Tell us what happened']} as const
/** The end of the page: one object of the trade carries the name, hours and phone; beside it, the address and the map. */
export function TradeVisit({kind,config,es,phoneHref,editable,children}:{kind:TradeBodyKind;config:TemplateConfig;es:boolean;phoneHref?:string;editable:TradeBodyProps['editable'];children?:ReactNode}){
 const call=phoneHref?.startsWith('tel:')
 const stop=(event:MouseEvent)=>event.stopPropagation()
 return <>
  <div className="tb-sign" data-kind={kind}><div><strong>{config.name}</strong>{config.hours&&<p {...editable('hours',es?'Horario':'Hours')}>{config.hours}</p>}{config.phone&&(call?<a href={phoneHref} {...(editable('phone',es?'Teléfono':'Phone')||{onClick:stop})}>{config.phone}</a>:<p {...editable('phone',es?'Teléfono':'Phone')}>{config.phone}</p>)}</div></div>
  <div className="tb-way"><h2>{visitTitle[kind][es?0:1]}</h2>{config.location&&<p {...editable('address',es?'Dirección':'Address')}>{config.location}</p>}{children}</div>
 </>
}
