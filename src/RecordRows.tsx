import {Children,useState,type ReactNode} from 'react'
import './record-rows.css'

const STEP=50
/** A record list: columns on wide panels, one card per record on narrow ones. */
export function RecordRows({columns,layout,className='',lang,empty,reveal=-1,children}:{columns:string[];layout:'record'|'customer'|'points'|'stock'|'held'|'movement';className?:string;lang:'es'|'en';empty:string;reveal?:number;children:ReactNode}){
  const [limit,setLimit]=useState(STEP),rows=Children.toArray(children)
  // A notice can lead to a record further down than the first page.
  const shown=Math.max(limit,reveal+1),left=rows.length-shown
  return <div className={'wf-rows '+className} data-layout={layout}>
    {rows.length===0?<p>{empty}</p>:<div className="wf-rows-head" aria-hidden="true">{columns.map(label=><span key={label}>{label}</span>)}</div>}
    {rows.slice(0,shown)}
    {left>0&&<button type="button" className="wf-rows-more" onClick={()=>setLimit(shown+STEP)}>{lang==='es'?'Mostrar más':'Show more'} ({left})</button>}
  </div>
}
export function RecordRow({id,notes,children}:{id?:string;notes?:ReactNode;children:ReactNode}){
  return <article className="wf-row" {...(id?{tabIndex:-1,'data-notice-id':id}:{})}>{children}{notes&&<div className="wf-row-notes">{notes}</div>}</article>
}
/** The label is read aloud and shown on cards; on wide panels the column already says it. */
export function Cell({area,label,children}:{area:string;label?:string;children:ReactNode}){
  return <div className="wf-cell" data-area={area}>{children}{label&&<span className="wf-cell-name">{label}</span>}</div>
}
