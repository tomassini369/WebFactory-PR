
import type {FormEvent,Ref} from 'react'
import {MapPin,Search} from 'lucide-react'
import {marketplaceCategories,municipalities,type MarketplaceFilters} from './marketplace-model'

import type {DirectoryBusiness} from './marketplace-api'
import {useEffect,useState,useRef} from 'react'

type Props={entries:DirectoryBusiness[];es:boolean;draft:MarketplaceFilters;setDraft:(value:MarketplaceFilters)=>void;applyFilters:(value:MarketplaceFilters)=>void;submit:(event:FormEvent)=>void;queryInput?:Ref<HTMLInputElement>}
export default function MarketplaceSearch({entries,es,draft,setDraft,applyFilters,submit,queryInput}:Props){
 const form=useRef<HTMLFormElement>(null)
 useEffect(()=>{
  function key(e:KeyboardEvent){
   if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'&&!document.querySelector('dialog[open]')){
    e.preventDefault()
    form.current?.querySelector<HTMLInputElement>('input[name=q]')?.focus()
   }
  }
  document.addEventListener('keydown',key)
  return()=>document.removeEventListener('keydown',key)
 },[])
 const shops=draft.categoria==='tiendas',barbers=draft.categoria==='barberias'
 const options=entries.filter(b=>b.category===draft.categoria).flatMap(b=>b.services.filter(s=>shops?s.type==='product':s.requiresAppointment).map(s=>({id:b.slug+'/'+s.id,name:(es?s.nameEs:s.nameEn)||s.name,business:(es?b.nameEs:b.nameEn)||b.name})))
 return <form ref={form} className="mk-discovery-form" role="search" onSubmit={submit}>
    <div className="mk-search">
     <label className="mk-search-category">
       <span className="mk-sr-only">{es?'Categoría':'Category'}</span>
       <select id="mk-categories-title" name="categoria" value={draft.categoria}
         onChange={event=>applyFilters({q:draft.q,municipio:draft.municipio,categoria:event.target.value})}>
         <option value="">{es?'Categorías':'Categories'}</option>
         {marketplaceCategories.map(category=><option key={category.id} value={category.id}>{category[es?'es':'en']}</option>)}
       </select>
     </label>
     <label className="mk-query-field"><span className="mk-sr-only">{es?'¿Qué estás buscando?':'What are you looking for?'}</span><input type="search" ref={queryInput} name="q" maxLength={120} autoComplete="off" placeholder={es?'Buscar en Marketplace':'Search the Marketplace'} value={draft.q} onChange={e=>setDraft({...draft,q:e.target.value})}/></label>
     <button className="mk-search-button" type="submit" aria-label={es?'Buscar':'Search'}><Search size={23} aria-hidden="true"/></button>
    </div>
     <label className="mk-municipality"><span className="mk-sr-only">{es?'Municipio':'Municipality'}</span><MapPin aria-hidden="true" size={18}/><select name="municipio" value={draft.municipio} onChange={e=>applyFilters({...draft,municipio:e.target.value})}><option value="">{es?'Todo Puerto Rico':'All Puerto Rico'}</option>{municipalities.map(m=><option key={m}>{m}</option>)}</select></label>
     {(shops||barbers)&&<details className="mk-more-filters" key={draft.categoria} open={draft.item||draft.min||draft.max?true:undefined}>
      <summary>{es?'Más filtros':'More filters'}</summary>
      <label>{shops?(es?'Producto':'Product'):(es?'Servicio':'Service')}
       <select value={draft.item||''} onChange={e=>applyFilters({...draft,item:e.target.value,date:undefined})}>
        <option value="">{es?'Todos':'All'}</option>
        {options.map(o=><option key={o.id} value={o.id}>{o.name} · {o.business}</option>)}
       </select>
      </label>
      {shops&&(['min','max'] as const).map(key=><label key={key}>{key==='min'?(es?'Precio mínimo ($)':'Minimum price ($)'):(es?'Precio máximo ($)':'Maximum price ($)')}<input name={key} type="number" min={key==='max'?(draft.min||0):0} max={key==='min'?draft.max:undefined} step="0.01" value={draft[key]||''} onChange={e=>setDraft({...draft,[key]:e.target.value})}/></label>)}
      {barbers&&options.some(o=>o.id===draft.item)&&<label>{es?'Fecha disponible':'Available date'}<input type="date" name="date" value={draft.date||''} onChange={e=>applyFilters({...draft,date:e.target.value})}/></label>}
     </details>}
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
