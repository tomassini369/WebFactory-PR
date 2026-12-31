import {useEffect,useRef,useState,type ReactNode} from 'react'
import {ChevronLeft,ChevronRight} from 'lucide-react'
import './paged-list.css'

/** Fits whole rows in the space it is given; what is left goes to the next page.
 * The rows stay in the page, so swiping, searching and the keyboard keep working.
 * Styles set the smallest row with --row-min. */
export default function PagedList({as:Tag='div',className,lang,count,label,children}:{as?:'div'|'ul';className:string;lang:'es'|'en';count:number;label:string;children:ReactNode}){
 const box=useRef<HTMLElement>(null),[pages,setPages]=useState(1),[page,setPage]=useState(1),es=lang==='es'
 const step=(el:HTMLElement)=>el.clientHeight+(parseFloat(getComputedStyle(el).rowGap)||0)
 const locate=()=>{
  const el=box.current;if(!el||!el.clientHeight)return
  const total=Math.max(1,Math.ceil((el.scrollHeight-2)/step(el)))
  setPages(total);setPage(el.scrollTop+el.clientHeight>=el.scrollHeight-2?total:Math.min(total,Math.round(el.scrollTop/step(el))+1))
 }
 useEffect(()=>{
  const el=box.current;if(!el)return
  const fit=()=>{
   const height=el.clientHeight;if(!height)return
   const style=getComputedStyle(el),gap=parseFloat(style.rowGap)||0,least=parseFloat(style.getPropertyValue('--row-min'))||120
   const columns=style.gridTemplateColumns.split(' ').length,room=Math.max(1,Math.floor((height+gap)/(least+gap))),needed=Math.ceil(count/columns)
   // A short list does not stretch its rows to fill the screen.
   const most=parseFloat(style.getPropertyValue('--row-max'))||Infinity,rows=needed>room?room:Math.max(1,needed)
   el.style.setProperty('--row',Math.max(1,Math.min(needed>room?Infinity:most,Math.floor((height-gap*(rows-1))/rows*100)/100))+'px')
   locate()
  }
  const observer=new ResizeObserver(fit);observer.observe(el);fit()
  return()=>observer.disconnect()
 },[count,className])
 const turn=(way:1|-1)=>{const el=box.current;if(el)el.scrollBy({top:way*step(el),behavior:matchMedia('(prefers-reduced-motion:reduce)').matches?'instant':'smooth'})}
 return <>
  <Tag ref={box as never} className={`${className} wf-paged`} onScroll={locate}>{children}</Tag>
  {pages>1&&<nav className="wf-pager" aria-label={label}>
   <button type="button" disabled={page<=1} aria-label={es?'Página anterior':'Previous page'} onClick={()=>turn(-1)}><ChevronLeft aria-hidden="true"/></button>
   <span aria-live="polite">{es?`Página ${page} de ${pages}`:`Page ${page} of ${pages}`}</span>
   <button type="button" disabled={page>=pages} aria-label={es?'Página siguiente':'Next page'} onClick={()=>turn(1)}><ChevronRight aria-hidden="true"/></button>
  </nav>}
 </>
}
