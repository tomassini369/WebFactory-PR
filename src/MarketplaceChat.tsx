import {ChevronLeft,MessagesSquare} from 'lucide-react'
import MessageInbox,{type BusinessThread} from './BusinessMessageInbox'
import ChatThread from './ChatThread'
import MarketplacePushPreference from './MarketplacePushPreference'
import './marketplace-chat.css'
import './dropdown-motion.css'
import {useEffect,useLayoutEffect,useRef,useState} from 'react'
import {marketplaceRequest,businessName,type DirectoryBusiness} from './marketplace-api'
type Row=BusinessThread&{slug?:string}
const roomy='(min-width:901px) and (min-height:561px)'
/** The list and the conversation: side by side where they fit, one at a time on phones. */
export default function MarketplaceChat({slug,siteId,businesses,lang,initialThread}:{initialThread?:string;businesses?:DirectoryBusiness[];slug?:string;siteId?:string;lang:'es'|'en'}){
 const es=lang==='es',owner=!!siteId,inboxed=owner||businesses!==undefined
 const [active,setActive]=useState(initialThread||slug||'')
 const [threads,setThreads]=useState<Row[]>([]),[loaded,setLoaded]=useState(false),[error,setError]=useState('')
 const [pages,setPages]=useState<number[]>([0]),[nextPage,setNextPage]=useState<number|null>(null)
 const [pinned,setPinned]=useState<string[]>([]),[refresh,setRefresh]=useState(0)
 const [wide,setWide]=useState(()=>window.matchMedia(roomy).matches)
 const listed=inboxed&&(wide||!active),offset=owner?pages[pages.length-1]:0
 useEffect(()=>{
  const query=window.matchMedia(roomy),update=()=>setWide(query.matches)
  query.addEventListener('change',update)
  return()=>query.removeEventListener('change',update)
 },[])
 useEffect(()=>{setThreads([]);setNextPage(null);setLoaded(false)},[siteId,offset])
 useEffect(()=>{
  if(!listed)return
  let current=true,loading=false
  const controller=new AbortController()
  const load=async()=>{
   if(loading)return
   loading=true
   try{
    const result=await marketplaceRequest('messages?'+new URLSearchParams(owner?{scope:'owner',siteId,id:'',...(offset?{inboxOffset:String(offset)}:{})}:{scope:'inbox'}),undefined,controller.signal)
    if(!current)return
    setThreads(result.conversations||[])
    setNextPage(owner&&Number.isSafeInteger(result.nextOffset)&&result.nextOffset>offset?result.nextOffset:null)
    setError('');setLoaded(true)
   }catch{if(current)setError(es?'No se pudieron cargar las conversaciones.':'Could not load conversations.')}
   finally{loading=false}
  }
  void load()
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},15000)
  return()=>{current=false;controller.abort();clearInterval(timer)}
 },[siteId,offset,listed,refresh])
 const screen=useRef<HTMLElement>(null)
 useLayoutEffect(()=>{
  // The portal frame is isolated from our styles; tell it which screen is open.
  const portal=owner?screen.current?.closest<HTMLElement>('.wf-original-workspace'):null
  if(!portal)return
  portal.dataset.wfChat=active?'thread':'list'
  return()=>{delete portal.dataset.wfChat}
 },[owner,active])
 useLayoutEffect(()=>{
  // On phones the conversation goes above the portal frame, which would clip it when iOS scrolls the page.
  const chat=screen.current
  if(!chat?.showPopover||!owner||!active||wide)return
  chat.popover='manual';chat.showPopover()
  return()=>{if(chat.matches(':popover-open'))chat.hidePopover();chat.removeAttribute('popover')}
 },[owner,active,wide])
 const rows=owner?threads:threads.flatMap(t=>t.slug?[{...t,id:t.slug}]:[])
 const recipients=new Map(rows.map(t=>[t.id,{id:t.id,name:t.name,image:t.image}]))
 for(const business of businesses||[])recipients.set(business.slug,{id:business.slug,name:businessName(business,lang),image:business.logoUrl})
 const backLabel=es?'Volver a conversaciones':'Back to conversations',arrow=<ChevronLeft size={26} aria-hidden="true"/>
 const again=()=>setRefresh(value=>value+1)
 return <section ref={screen} id="mensajes" className={'wf-private-chat '+(owner?'wf-business-chat':'wf-consumer-chat')+(inboxed?wide?' wf-chat-split':'':' wf-chat-embed')+(active?' wf-thread':'')}>
  {listed&&<div className="wf-chat-pane wf-chat-inbox">
   {error&&<p role="alert">{error}</p>}{!loaded&&!error&&<p className="wf-chat-loading" role="status">{es?'Cargando…':'Loading…'}</p>}
   <MessageInbox pagination={owner&&(pages.length>1||nextPage!==null)?<div className="ca-actions">
     <button type="button" disabled={pages.length===1} onClick={()=>setPages(p=>p.slice(0,-1))}>{es?'Anterior':'Previous'}</button>
     <span role="status">{es?'Página':'Page'} {pages.length}</span>
     <button type="button" disabled={!loaded||nextPage===null} onClick={()=>{if(nextPage!==null)setPages(p=>[...p,nextPage])}}>{es?'Siguiente':'Next'}</button>
    </div>:null} pinned={pinned} togglePin={key=>setPinned(previous=>previous.includes(key)?previous.filter(id=>key!==id):[...previous,key])}
    active={wide?active:''} threads={rows} recipients={[...recipients.values()]} siteId={siteId} es={es} loaded={loaded} open={key=>{setActive(key);if(wide)again()}}/>
   <MarketplacePushPreference {...{lang,siteId}}/>
   <p className="wf-chat-retention">{es?'Las conversaciones están sujetas a una política de eliminación después de 7 días de inactividad, salvo conservación requerida.':'Conversations are subject to deletion after 7 days of inactivity, except where retention is required.'}</p>
  </div>}
  {active?<ChatThread key={active} siteId={siteId} target={active} lang={lang} name={recipients.get(active)?.name||(owner?(es?'Consumidor':'Consumer'):active)}
    image={recipients.get(active)?.image}
    back={!inboxed||wide?undefined:busy=>slug===active?<a href="/cuenta#mensajes" aria-label={backLabel}>{arrow}</a>:<button type="button" disabled={busy} aria-label={backLabel} onClick={()=>setActive('')}>{arrow}</button>}
    onChange={wide?again:undefined} onCleared={inboxed?()=>{setActive('');again()}:undefined}/>
   :wide&&<div className="wf-chat-pane wf-chat-empty"><MessagesSquare size={52} strokeWidth={1.3} aria-hidden="true"/><h2>{es?'Elige una conversación':'Choose a conversation'}</h2><p>{es?'Los mensajes aparecerán aquí.':'The messages will show up here.'}</p></div>}
 </section>
}
