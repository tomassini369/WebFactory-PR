
import type {FormEvent,Ref} from 'react'
import {ChevronDown,Layers,MapPin,LocateFixed,Search,SlidersHorizontal,X} from 'lucide-react'
import {marketplaceCategories,municipalities,priceRangeLabel,type MarketplaceFilters} from './marketplace-model'

import CategoryStreet from './CategoryStreet'
import {ExpandSearch} from './ConsumerControls'
import './marketplace-discovery.css'
import type {DirectoryBusiness} from './marketplace-api'
import {useEffect,useRef,useState} from 'react'
import type {NearbyDiscovery} from './use-nearby-discovery'
import {NearbyRadiusSlider} from './NearbyRadiusSlider'

export type ServiceModeFilter='all'|'local'|'mobile'|'online'
export const serviceModes=(es:boolean)=>[['all',es?'Todos':'All'],['local','Local'],['mobile',es?'A domicilio':'At home'],['online','Online']] as [ServiceModeFilter,string][]
type Props={entries:DirectoryBusiness[];es:boolean;draft:MarketplaceFilters;setDraft:(value:MarketplaceFilters)=>void;applyFilters:(value:MarketplaceFilters)=>void;submit:(event:FormEvent)=>void;queryInput?:Ref<HTMLInputElement>;compact?:boolean;explore?:boolean;nearby?:NearbyDiscovery;serviceMode?:ServiceModeFilter;onServiceMode?:(mode:ServiceModeFilter)=>void}
export default function MarketplaceSearch({entries,es,draft,setDraft,applyFilters,submit,queryInput,compact=false,explore=false,nearby,serviceMode='all',onServiceMode}:Props){
 const filterDisclosure=useRef<HTMLDetailsElement>(null)
 useEffect(()=>{
  if(!compact)return
  const outside=(event:PointerEvent)=>{const node=filterDisclosure.current;if(node?.open&&event.target instanceof Node&&!node.contains(event.target))node.open=false}
  const escape=(event:KeyboardEvent)=>{const node=filterDisclosure.current;if(event.key==='Escape'&&node?.open){event.preventDefault();node.open=false;node.querySelector('summary')?.focus({preventScroll:true})}}
  document.addEventListener('pointerdown',outside);document.addEventListener('keydown',escape)
  return()=>{document.removeEventListener('pointerdown',outside);document.removeEventListener('keydown',escape)}
 },[compact])
 /** Phones first bring the search to the top, then the panel uses the room left above the bar. */
 function makeRoom(){
  const node=filterDisclosure.current,form=node?.closest('form')
  if(!compact||!node?.open||!form)return
  if(matchMedia('(max-width:767px)').matches)window.scrollBy({top:form.getBoundingClientRect().top-6,behavior:'instant'})
  const nav=form.closest('.mk-root')?.querySelector('.mk-bottom-nav')?.getBoundingClientRect()
  node.style.setProperty('--mk-filter-room',Math.max(120,(nav?.height?nav.top:innerHeight)-form.getBoundingClientRect().bottom-14)+'px')
 }
 useEffect(makeRoom,[nearby?.search,nearby?.pending,nearby?.error])
 const shops=draft.categoria==='tiendas',barbers=draft.categoria==='barberias'
 const options=entries.filter(b=>b.category===draft.categoria).flatMap(b=>b.services.filter(s=>shops?s.type==='product':s.requiresAppointment).map(s=>({id:b.slug+'/'+s.id,name:(es?s.nameEs:s.nameEn)||s.name,business:(es?b.nameEs:b.nameEn)||b.name})))
 // The landing stages every filter; only the explicit search opens the feed.
 const changeFilter=compact?applyFilters:setDraft
 // In the feeds every choice lives behind the Filters button, so the button says when one is on.
 const applied=Boolean(draft.item||draft.date||draft.min||draft.max||(compact&&(draft.categoria||draft.municipio||nearby?.search||serviceMode!=='all')))
 const category=<label className="mk-search-category">
       <span className="mk-sr-only">{es?'Categoría':'Category'}</span><Layers className="mk-filter-icon" size={20} aria-hidden="true"/>
       <select id="mk-categories-title" name="categoria" value={draft.categoria}
         onChange={event=>changeFilter({...draft,categoria:event.target.value,item:undefined,date:undefined})}>
         <option value="">{es?'Categorías':'Categories'}</option>
         {marketplaceCategories.map(category=><option key={category.id} value={category.id}>{category[es?'es':'en']}</option>)}
       </select><ChevronDown className="mk-filter-chevron" size={16} aria-hidden="true"/>
     </label>
 const gpsSelected=Boolean(nearby?.search||nearby?.pending)
 const municipality=<label className="mk-municipality"><span className="mk-sr-only">{es?'Municipio o ubicación GPS':'Municipality or GPS location'}</span>{gpsSelected?<LocateFixed className="mk-filter-icon" aria-hidden="true" size={20}/>:<MapPin className="mk-filter-icon" aria-hidden="true" size={20}/>}<select name="municipio" value={gpsSelected?'__nearby':draft.municipio} onChange={e=>{
  const value=e.target.value
  if(value==='__nearby'&&nearby){changeFilter({...draft,municipio:''});nearby.request();return}
  nearby?.clear();changeFilter({...draft,municipio:value})
 }}><option value="">{es?'Todo Puerto Rico':'All Puerto Rico'}</option>{nearby&&<option value="__nearby">{es?'Mi ubicación (GPS)':'My location (GPS)'}</option>}{municipalities.map(m=><option key={m}>{m}</option>)}</select><ChevronDown className="mk-filter-chevron" size={16} aria-hidden="true"/></label>
 const gpsStatus=nearby&&(nearby.search||nearby.pending||nearby.error)&&<div className="mk-nearby-controls">
  {nearby.search?<><span role="status"><LocateFixed size={16} aria-hidden="true"/>{es?'Cerca de mí':'Near me'}</span><NearbyRadiusSlider radius={nearby.search.radius} onChange={nearby.setRadius} lang={es?'es':'en'} compact/><button type="button" onClick={nearby.clear} aria-label={es?'Desactivar GPS':'Turn off GPS'}><X size={18} aria-hidden="true"/></button></>:<><span role="status">{nearby.pending?(es?'Buscando tu ubicación…':'Finding your location…'):nearby.error==='denied'?(es?'GPS no autorizado. Selecciona un municipio.':'GPS denied. Choose a municipality.'):nearby.error==='timeout'?(es?'GPS tardó demasiado. Intenta nuevamente.':'GPS timed out. Try again.'):(es?'GPS no disponible. Selecciona un municipio.':'GPS unavailable. Choose a municipality.')}</span><button type="button" onClick={nearby.clear} aria-label={es?'Cerrar aviso GPS':'Dismiss GPS notice'}><X size={18} aria-hidden="true"/></button></>}
 </div>
 return <form className={compact?"mk-discovery-form mk-feed-search":"mk-discovery-form"} role="search" onInvalidCapture={event=>{if((event.target as HTMLElement).closest(".mk-filter-panel"))event.currentTarget.querySelector("details")?.setAttribute("open","")}} onSubmit={event=>{
    event.currentTarget.querySelector("details")?.removeAttribute("open")
    const submitter=(event.nativeEvent as SubmitEvent).submitter
    if(!compact&&submitter?.classList.contains("mk-filter-apply")){event.preventDefault();return}
    submit(event)
  }}>
    <div className="mk-search mk-search-integrated">
     {!compact&&category}
     <div className="mk-query-field"><ExpandSearch integrated always es={es} label={es?'¿Qué estás buscando?':'What are you looking for?'} placeholder={es?'Buscar en Marketplace':'Search the Marketplace'} inputRef={queryInput} value={draft.q} change={q=>setDraft({...draft,q})}/></div>
     <button className="mk-search-button" type="submit" aria-label={es?'Buscar':'Search'}><Search size={23} aria-hidden="true"/></button>
     {!compact&&municipality}
    </div>
     <div className="mk-filter-legacy-wrap"><details ref={filterDisclosure} className="mk-more-filters" onToggle={makeRoom} data-active-filter={applied||undefined}>
      <summary aria-label={es?(applied?'Filtros aplicados':'Filtros'):(applied?'Filters applied':'Filters')}><SlidersHorizontal size={18}/><span className="mk-filters-word">{es?'Filtros':'Filters'}</span>{priceRangeLabel(draft,es)&&<small>{priceRangeLabel(draft,es)}</small>}<ChevronDown size={16} aria-hidden="true"/></summary>
      <div className="mk-filter-panel" onKeyDown={event=>{
        if(!compact&&event.key==="Enter"&&event.target instanceof HTMLInputElement){
          const form=event.target.form,button=form?.querySelector<HTMLButtonElement>(".mk-filter-apply")
          if(form&&button){event.preventDefault();form.requestSubmit(button)}
        }
      }}>
      {compact&&<><CategoryStreet es={es} selected={draft.categoria} onCategory={categoria=>changeFilter({...draft,categoria,item:undefined,date:undefined})}/>
       {onServiceMode&&<div className="wf-service-modes" role="group" aria-label={es?'Modalidad de servicio':'Service mode'}>{serviceModes(es).map(([id,label])=><button key={id} type="button" aria-pressed={serviceMode===id} onClick={()=>onServiceMode(id)}>{label}</button>)}</div>}
       <div className="mk-filter-selects">{municipality}</div></>}
      {(shops||barbers)&&<label>{shops?(es?'Producto':'Product'):(es?'Servicio':'Service')}
       <select value={draft.item||''} onChange={e=>changeFilter({...draft,item:e.target.value,date:undefined})}>
        <option value="">{es?'Todos':'All'}</option>
        {options.map(o=><option key={o.id} value={o.id}>{o.name} · {o.business}</option>)}
       </select>
      </label>}
      <div className="mk-price-row"><div className="mk-price-fields">{(['min','max'] as const).map(key=><label key={key}>{key==='min'?(compact?(es?'Precio mín. ($)':'Min price ($)'):(es?'Precio mínimo ($)':'Minimum price ($)')):(compact?(es?'Precio máx. ($)':'Max price ($)'):(es?'Precio máximo ($)':'Maximum price ($)'))}<input name={key} type="number" inputMode="decimal" placeholder={key==='min'?'0.00':(es?'Sin límite':'No limit')} min={key==='max'?(draft.min||0):0} max={key==='min'?(draft.max||99999999.99):99999999.99} step="0.01" value={draft[key]||''} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></label>)}</div>{compact&&<button type="submit" className="mk-filter-apply">{es?'Aplicar':'Apply'}</button>}</div>
      {barbers&&options.some(o=>o.id===draft.item)&&<label>{es?'Fecha disponible':'Available date'}<input type="date" name="date" value={draft.date||''} onChange={e=>changeFilter({...draft,date:e.target.value})}/></label>}
      {compact?<button type="button" className="mk-filter-clear" onClick={()=>{nearby?.clear();onServiceMode?.('all');applyFilters({q:explore?'':draft.q,categoria:'',municipio:'',min:'',max:''});if(explore){const node=filterDisclosure.current;if(node){node.open=false;node.querySelector('summary')?.focus({preventScroll:true})}}}}>{es?'Limpiar':'Clear'}</button>:<button type="submit" className="mk-filter-apply">{es?'Aplicar filtros':'Apply filters'}</button>}
      </div>
     </details></div>
     {gpsStatus}
    </form>
}

export function useMarketplaceAvailability(filters:MarketplaceFilters,entries:DirectoryBusiness[],es:boolean){
 const [resolved,setResolved]=useState({key:'',state:''}),[attempt,retry]=useState(0)
 const [slug,id]=(filters.item||'').split('/')
 const business=entries.find(b=>b.slug===slug)
 const selected=business?.services.find(s=>s.id===id&&s.requiresAppointment)
 const branches=business?.locations.filter(l=>!filters.municipio||business.serviceMunicipalities?.includes(filters.municipio)||l.municipalities?.includes(filters.municipio))||[]
 const ids=branches.map(l=>l.id||'')
 if(!business?.locations.length)ids.push('')
 const key=JSON.stringify([slug,id,filters.date,ids,!!selected,attempt])
 useEffect(()=>{
  if(!filters.date)return
  const controller=new AbortController()
  async function check(){
   try{
    const locations=selected?ids:[]
    let failed=false
    for(const locationId of locations){
     if(controller.signal.aborted)return
     try{
      const response=await fetch('/.netlify/functions/booking-availability',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,serviceId:id,date:filters.date,employeeId:'any',locationId}),signal:controller.signal})
      const result=await response.json()
      if(!response.ok||!result.ok||!Array.isArray(result.slots))throw Error()
      if(result.slots.length){if(!controller.signal.aborted)setResolved({key,state:'available'});return}
     }catch{failed=true}
    }
    if(!controller.signal.aborted)setResolved({key,state:failed?'failed':'empty'})
   }catch{if(!controller.signal.aborted)setResolved({key,state:'failed'})}
  }
  void check()
  return()=>controller.abort()
 },[key])
 const state=!filters.date?'available':resolved.key===key?resolved.state:'pending'
 const message=state==='failed'?(es?'No pudimos verificar la agenda.':'Could not verify availability.'):state==='empty'?(es?'Sin citas disponibles para esta selección.':'No appointments available for this selection.'):(es?'Consultando la agenda…':'Checking availability…')
 return {available:state==='available',notice:state==='available'?null:<p role="status">{message} {state==='failed'&&<button type="button" onClick={()=>retry(a=>a+1)}>{es?'Reintentar':'Retry'}</button>}</p>}
}
