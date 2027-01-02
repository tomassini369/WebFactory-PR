import {useState} from 'react'
import type {SaleRow,TeamMember} from '../shared/business-analytics.mjs'

const FIRST=5
/** Sales nobody is linked to yet. The Owner says who attended; whoever charged is only offered. */
export default function AssignSales({rows,people,es,money,time,busy,onAssign}:{rows:SaleRow[];people:TeamMember[];es:boolean;money:(cents:number)=>string;time:(at:string)=>string;busy:boolean;onAssign:(row:SaleRow,employeeId:string)=>void}) {
  const t=(sp:string,en:string)=>es?sp:en
  const [chosen,setChosen]=useState<Record<string,string>>({}),[shown,setShown]=useState(FIRST)
  const sorted=[...rows].sort((a,b)=>Date.parse(b.at)-Date.parse(a.at))
  return <section className="wf-team-open"><h3>{t('Ventas sin asignar','Sales not assigned')} · {rows.length}</h3><p>{t('Di quién atendió para que cuente en sus números.','Say who attended so it counts in their numbers.')}</p>
    <ul>{sorted.slice(0,shown).map(row=>{
      const label=`${row.what||row.name||t('Venta','Sale')}, ${money(row.netCents)}`,value=chosen[row.id]??(people.some(person=>person.id===row.suggested)?row.suggested!:'')
      return <li key={row.id}><span><strong>{row.what||t('Venta','Sale')} · {money(row.netCents)}</strong><small>{[row.name,time(row.at)].filter(Boolean).join(' · ')}</small></span>
        <div><label><span className="wf-team-hidden">{t('¿Quién atendió?','Who attended?')} {label}</span><select value={value} disabled={busy} onChange={event=>setChosen(current=>({...current,[row.id]:event.target.value}))}><option value="">{t('¿Quién atendió?','Who attended?')}</option>{people.map(person=><option key={person.id} value={person.id}>{person.name||person.id}</option>)}</select></label>
          <button type="button" disabled={busy||!value} aria-label={`${t('Asignar','Assign')}: ${label}`} onClick={()=>onAssign(row,value)}>{t('Asignar','Assign')}</button></div></li>
    })}</ul>
    {rows.length>shown&&<button type="button" onClick={()=>setShown(value=>value+20)}>{t('Ver más','Show more')} ({rows.length-shown})</button>}
  </section>
}
