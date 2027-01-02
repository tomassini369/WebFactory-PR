import {useState} from 'react'
import {municipalities} from '../shared/pr-municipalities.mjs'
import {serviceModeOf,withoutStorefront,type ServiceFields,type ServiceMode} from '../shared/service-mode.mjs'
import './service-coverage.css'

export const modeNames={
 local:['Local físico','Storefront'],mobile:['A domicilio','At home'],
 online:['Online','Online'],hybrid:['Local y a domicilio','Storefront and home visits']
}
export function ServiceCoverage({value,lang,onChange}:{value:ServiceFields;lang:'es'|'en';onChange:(fields:ServiceFields)=>void}){
 const es=lang==='es',mode=serviceModeOf(value),towns=value.serviceMunicipalities||[]
 const [search,setSearch]=useState('')
 const fold=(s:string)=>s.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim()
 const international=mode==='online'&&!!value.internationalService
 function update(next:ServiceMode,selection:string[],global=false){
   onChange({serviceMode:next,serviceMunicipalities:selection,internationalService:global})
 }
 return <div className="wf-coverage-editor wide">
  <label>{es?'Modalidad de servicio':'Service mode'}
   <select value={mode} onChange={e=>{
    const next=e.target.value as ServiceMode
    update(next,next==='online'&&!towns.length?[...municipalities]:towns)
   }}>{(Object.keys(modeNames) as ServiceMode[]).map(k=><option key={k} value={k}>{modeNames[k][es?0:1]}</option>)}</select>
  </label>
  {withoutStorefront(mode)&&<small>{es?'Se ocultan las direcciones y los enlaces de navegación. Tus horarios se conservan.':'Addresses and directions are hidden. Your schedules stay in place.'}</small>}
  {mode!=='local'&&<>
   {mode==='online'&&<label className="wf-town"><input type="checkbox" checked={international} onChange={e=>update(mode,[...municipalities],e.target.checked)}/>{es?'Puerto Rico e internacional':'Puerto Rico and worldwide'}</label>}
   {!international&&<details>
    <summary>{es?'Municipios donde prestas servicio':'Municipalities you serve'} · {towns.length}/78</summary>
    <div className="wf-town-actions">
      <button type="button" onClick={()=>update(mode,[...municipalities])}>{es?'Todo Puerto Rico':'All Puerto Rico'}</button>
      <button type="button" onClick={()=>update(mode,[])}>{es?'Limpiar':'Clear'}</button>
    </div>
    <input type="search" aria-label={es?'Buscar municipio':'Search towns'} placeholder={es?'Buscar municipio':'Search towns'} value={search} onChange={e=>setSearch(e.target.value)}/>
    <div className="wf-town-list">{municipalities.filter(t=>fold(t).includes(fold(search))).map(t=><label className="wf-town" key={t}><input type="checkbox" checked={towns.includes(t)} onChange={e=>update(mode,e.target.checked?[...towns,t]:towns.filter(v=>v!==t))}/>{t}</label>)}</div>
   </details>}
   {!towns.length&&<small role="status">{es?'Selecciona al menos un municipio.':'Select at least one municipality.'}</small>}
  </>}
 </div>
}
