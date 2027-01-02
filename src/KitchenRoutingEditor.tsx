import {useState} from 'react'
import {stations,type KitchenRouting} from '../shared/kitchen-stations.mjs'

export type KitchenProduct={id:string;type:string;name:string;nameEs?:string;nameEn?:string}
type Props={es:boolean;busy:boolean;config?:KitchenRouting;catalog:KitchenProduct[];save:(value:KitchenRouting)=>void}
export default function KitchenRoutingEditor({es,busy,config,catalog,save}:Props){
 const t=(a:string,b:string)=>es?a:b
 const [labels,setLabels]=useState(config?.labels??{})
 const [filter,setFilter]=useState('')
 const products=catalog.filter(p=>p.type==='product')
 const matches=products.filter(p=>[p.name,p.nameEs,p.nameEn].some(n=>n?.toLowerCase().includes(filter.trim().toLowerCase())))
 const name=(id:string)=>labels[id]?.trim()||stations[id][es?0:1]
 const options=Object.keys(stations)
 const duplicate=[0,1].some(i=>new Set(options.map(id=>(labels[id]?.trim()||stations[id][i]).normalize('NFC').toLowerCase())).size!==options.length)
 return <details className="kds-config">
  <summary>{t('Configurar estaciones','Station settings')}</summary>
  <form onSubmit={e=>{
    e.preventDefault()
    if(duplicate||busy)return
    const data=new FormData(e.currentTarget)
    const routes=products.map((p,i)=>({id:p.id,station:String(data.get('product-'+i))})).filter(r=>r.station!=='kitchen')
    save({enabled:data.has('enabled'),minutes:Number(data.get('minutes')),labels,routes})
  }}>
   <label className="kds-toggle"><input type="checkbox" name="enabled" defaultChecked={config?.enabled===true}/>{t('Distribuir pedidos nuevos automáticamente','Route new orders automatically')}</label>
   <p>{t('Los pedidos en curso mantienen sus asignaciones. Los artículos sin regla van a ','Current orders keep their assignments. Items without a rule go to ')}{name('kitchen')}.</p>
   <label>{t('Avisar después de (minutos)','Alert after (minutes)')}<input type="number" name="minutes" required min={1} max={240} defaultValue={config?.minutes??15}/></label>
   <details>
    <summary>{t('Nombres de las estaciones','Station names')}</summary>
    <div className="kds-fields">{options.map(key=><label key={key}>{stations[key][es?0:1]}
     <input maxLength={36} placeholder={stations[key][es?0:1]} value={labels[key]??''} onChange={e=>setLabels({...labels,[key]:e.target.value})}/>
    </label>)}</div>
   </details>
   {duplicate&&<p role="alert">{t('Asigna un nombre distinto a cada estación.','Give each station a different name.')}</p>}
   <strong>{t('Estación por producto','Station by product')}</strong>
   {products.length>6&&<input type="search" aria-label={t('Buscar producto','Search products')} placeholder={t('Buscar producto','Search products')} value={filter} onChange={e=>setFilter(e.target.value)}/>}
   {!matches.length&&<p>{products.length?t('Sin coincidencias.','No matches.'):t('Añade productos al catálogo para asignarlos.','Add products to the catalog to assign them.')}</p>}
   <div className="kds-fields">{products.map((p,i)=><label key={p.id} hidden={!matches.includes(p)}>
    {(es?p.nameEs:p.nameEn)||p.name}
    <select name={'product-'+i} defaultValue={config?.routes?.find(r=>r.id===p.id)?.station??'kitchen'}>
     {options.map(key=><option key={key} value={key}>{name(key)}</option>)}
    </select>
   </label>)}</div>
   <button type="submit" disabled={busy||duplicate}>{t('Guardar estaciones','Save stations')}</button>
  </form>
 </details>
}
