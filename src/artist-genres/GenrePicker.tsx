import {Utensils} from 'lucide-react'
import type {PageStyleId} from '../../shared/page-styles.mjs'
import {pageStylesFor} from '../../shared/page-styles.mjs'

/** In the template gallery: see the same page in every style before choosing one. */
export default function GenrePicker({slug,value,es,change,table,setTable}:{/** Places that take orders at the table: see the page as a guest who scanned its QR. */table?:number;setTable?:(table:number)=>void;slug:string;value:PageStyleId|'';es:boolean;change:(style:PageStyleId|'')=>void}){
 const seat=(next:number)=>{const url=new URL(location.href);if(next)url.searchParams.set('mesa',String(next));else url.searchParams.delete('mesa');history.replaceState(history.state,'',url);setTable?.(next);window.scrollTo(0,0)}
 return <div className="ag-picker"><label><span>{es?'Estilo':'Style'}</span><select value={value} onChange={event=>{
  const style=event.target.value as PageStyleId|'',url=new URL(location.href)
  url.searchParams.set('estilo',style||'clasico');history.replaceState(history.state,'',url);change(style);window.scrollTo(0,0)
 }}>{pageStylesFor(slug).map(entry=><option key={entry.id} value={entry.id}>{entry[es?'es':'en']}</option>)}<option value="">{es?'Clásico':'Classic'}</option></select></label>
  {setTable&&<button type="button" aria-pressed={Boolean(table)} onClick={()=>seat(table?0:5)}><Utensils size={18} aria-hidden="true"/>{es?'Desde la mesa':'From a table'}</button>}
 </div>
}
