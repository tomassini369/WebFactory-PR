import type {PageStyleId} from '../../shared/page-styles.mjs'
import {pageStylesFor} from '../../shared/page-styles.mjs'

/** In the template gallery: see the same page in every style before choosing one. */
export default function GenrePicker({slug,value,es,change}:{slug:string;value:PageStyleId|'';es:boolean;change:(style:PageStyleId|'')=>void}){
 return <label className="ag-picker"><span>{es?'Estilo':'Style'}</span><select value={value} onChange={event=>{
  const style=event.target.value as PageStyleId|'',url=new URL(location.href)
  url.searchParams.set('estilo',style||'clasico');history.replaceState(history.state,'',url);change(style);window.scrollTo(0,0)
 }}>{pageStylesFor(slug).map(entry=><option key={entry.id} value={entry.id}>{entry[es?'es':'en']}</option>)}<option value="">{es?'Clásico':'Classic'}</option></select></label>
}
