import {useState} from 'react'
import {TABLE_LIMIT} from '../shared/tables.mjs'
import {NumberField} from './DefaultFields'
import {confirmAction} from './confirmation'
import {usePractice} from './training/practice-context'
import {useWorkspaceFetch} from './training/workspace-services'

type Tables={enabled:boolean;count:number}
export function TableSettings({site,lang,busy,saved,value,onChange,onSave}:{site:any;lang:'es'|'en';busy:boolean;saved:Tables;value:Tables;onChange:(value:Tables)=>void;onSave:()=>void}){
 const fetch=useWorkspaceFetch(),practice=usePractice(),t=(es:string,en:string)=>lang==='es'?es:en
 const locations=((site.business?.locations||[]) as Array<{id:string;name:string;active?:boolean}>).filter(row=>row.active!==false)
 const [locationId,setLocationId]=useState(''),[message,setMessage]=useState(''),[working,setWorking]=useState(false)
 const chosen=locations.some(row=>row.id===locationId)?locationId:locations[0]?.id||''
 const valid=Number.isInteger(value.count)&&value.count>=1&&value.count<=TABLE_LIMIT,changed=value.enabled!==saved.enabled||value.count!==saved.count
 const download=async()=>{
  if(practice){setMessage(t('Training no emite códigos QR públicos.','Training does not issue public QR codes.'));return}
  setWorking(true);setMessage('')
  try{
   const response=await fetch(`/.netlify/functions/client-table-codes?siteId=${encodeURIComponent(site.siteId)}&locationId=${encodeURIComponent(chosen)}&lang=${lang}`,{credentials:'include',cache:'no-store'})
   if(!response.ok)throw new Error()
   const url=URL.createObjectURL(await response.blob()),anchor=document.createElement('a')
   anchor.href=url;anchor.download=`${site.slug}-${t('mesas','tables')}.pdf`;document.body.append(anchor);anchor.click();anchor.remove()
   // Revoking at once can cancel the download on a busy phone.
   setTimeout(()=>URL.revokeObjectURL(url),60000)
   confirmAction('download',lang==='es','portal')
  }catch{setMessage(t('No se pudieron preparar los códigos. Intenta de nuevo.','The codes could not be prepared. Try again.'))}finally{setWorking(false)}
 }
 return <section className="wf-table-settings" data-table-settings>
  <h3>{t('Mesas','Tables')}</h3>
  <p>{t('Cada orden puede llevar su número de mesa en el POS, el kiosco y tu página. La cocina lo ve al recibirla.','Every order can carry its table number at the POS, the kiosk and your page. The kitchen sees it when the order arrives.')}</p>
  <div className="ca-grid">
   <label className="check"><input type="checkbox" checked={value.enabled} onChange={event=>onChange({...value,enabled:event.target.checked})}/>{t('Servicio en mesas','Table service')}</label>
   {value.enabled&&<label>{t('Cantidad de mesas','Number of tables')}<NumberField min="1" max={TABLE_LIMIT} step="1" value={value.count} onChange={count=>onChange({...value,count})}/></label>}
  </div>
  <button type="button" disabled={busy||!changed||!valid} onClick={onSave}>{t('Guardar mesas','Save tables')}</button>
  {saved.enabled&&!changed&&<div className="wf-table-codes">
   <p>{t('Imprime un código QR por mesa. El cliente lo escanea y pide desde su celular.','Print one QR code per table. Customers scan it and order from their phone.')}</p>
   {locations.length>1&&<label>{t('Sucursal de los códigos','Location for the codes')}<select value={chosen} onChange={event=>setLocationId(event.target.value)}>{locations.map(row=><option key={row.id} value={row.id}>{row.name}</option>)}</select></label>}
   <button type="button" disabled={working} onClick={()=>void download()}>{working?t('Preparando…','Preparing…'):t('Descargar códigos QR','Download QR codes')}</button>
  </div>}
  {message&&<p role="status">{message}</p>}
 </section>
}
