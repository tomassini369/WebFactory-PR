import {HoldClear} from './InboxGestures'
import {ArrowUp,ChevronDown,EllipsisVertical} from 'lucide-react'
import {currentVisit} from './marketplace-audience'
import MessageInbox from './BusinessMessageInbox'
import MarketplacePushPreference from './MarketplacePushPreference'
import './marketplace-chat.css'
import './dropdown-motion.css'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {marketplaceRequest,businessName,type DirectoryBusiness} from './marketplace-api'
type Message={id:string;sender:'business'|'consumer';text:string;sent:number;edited?:boolean;deleted?:boolean}
type Thread={id:string;name:string;updatedAt:number;slug?:string;preview?:string;unread?:number}
export default function MarketplaceChat({slug,siteId,businesses,lang,initialThread}:{initialThread?:string;businesses?:DirectoryBusiness[];slug?:string;siteId?:string;lang:'es'|'en'}){
 const es=lang==='es',owner=!!siteId,[threads,setThreads]=useState<Thread[]>([]),[id,setId]=useState(initialThread||''),[selected,setSelected]=useState(''),[messages,setMessages]=useState<Message[]>([]),[body,setBody]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false)
 const [before,setBefore]=useState<number|null>(null),[olderBusy,setOlderBusy]=useState(false)
 const [editing,setEditing]=useState<Message|null>(null)
 const [correction,setCorrection]=useState('')
 const [reload,setReload]=useState(0)
 const revision=useRef<string|null>(null)
 const [expiry,setExpiry]=useState<number|null>(null)
 const historyInitialized=useRef(false)
 const generation=useRef<string|null>(null)
 const [expired,setExpired]=useState(false),[reference,setReference]=useState<{siteId:string;id:string}|null>(null)
 const pending=useRef<{text:string;id:string}|null>(null)
 const fullInbox=owner||businesses!==undefined
 const inbox=owner?!id:!slug&&!selected
 const [pages,setPages]=useState<number[]>([0])
 const [nextPage,setNextPage]=useState<number|null>(null)
 const offset=owner&&inbox?pages[pages.length-1]:0
 useEffect(()=>{setPages([0]);setThreads([]);setNextPage(null)},[siteId])
 const params:Record<string,string>=owner?{scope:'owner',siteId:siteId!,id,...(offset?{inboxOffset:String(offset)}:{})}:inbox?{scope:'inbox'}:{slug:slug||selected}
 useEffect(()=>{let active=true;let loading=false;const controller=new AbortController();setEditing(null);revision.current=null;setMessages([]);setExpiry(null);setReference(null);setExpired(false);generation.current=null;setBefore(null);historyInitialized.current=false;if(inbox)setThreads([]);setNextPage(null);setLoaded(false);setError('')
 const load=async()=>{if(loading)return;loading=true;try{const result=await marketplaceRequest('messages?'+new URLSearchParams(params),undefined,controller.signal);if(!active)return;if(inbox){
   setThreads(result.conversations||[])
   setNextPage(owner&&Number.isSafeInteger(result.nextOffset)&&result.nextOffset>offset?result.nextOffset:null)
  }else {setExpired(!!result.expired);setReference(result.reference??null);if(result.expired||revision.current!==result.revision||generation.current!==(result.generation??null)){revision.current=result.revision;generation.current=result.generation??null;setMessages([]);setBefore(null);historyInitialized.current=false;}setExpiry(result.expiresAt??null);setMessages(previous=>{const incoming:Message[]=result.messages||[];const merged=new Map(previous.map(m=>[m.sender+m.id,m]));incoming.forEach(m=>merged.set(m.sender+m.id,m));return [...merged.values()].sort((a,b)=>a.sent-b.sent)});if(!historyInitialized.current){historyInitialized.current=true;setBefore(result.nextBefore??null)}if(result.messages?.some((m:Message)=>m.sender!==(owner?'business':'consumer'))&&document.visibilityState==='visible')void marketplaceRequest('messages',{...params,action:'read',through:result.messages[result.messages.length-1].sent}).then(()=>{if(active)window.dispatchEvent(new CustomEvent(owner?'wf-chat-read':'wf-consumer-chat-read',{detail:siteId}))}).catch(()=>{})}setError('');setLoaded(true)}catch{if(active)setError(es?'No se pudo cargar la conversación.':'Could not load conversation.')}finally{loading=false}}
 void load();const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},15000);return()=>{active=false;controller.abort();clearInterval(timer)}},[slug,siteId,id,selected,reload,offset])
 useEffect(()=>{setBody('');pending.current=null},[slug,siteId,id,selected])
 async function older(){if(!before||olderBusy||expired)return;const currentGeneration=generation.current,currentRevision=revision.current;setOlderBusy(true);try{const result=await marketplaceRequest('messages?'+new URLSearchParams({...params,before:String(before)}));if(result.expired||currentRevision!==revision.current||result.revision!==currentRevision||currentGeneration!==generation.current||(result.generation??null)!==currentGeneration)return;setMessages(previous=>{const merged=new Map(previous.map(m=>[m.sender+m.id,m]));for(const m of (result.messages||[]) as Message[])merged.set(m.sender+m.id,m);return [...merged.values()].sort((a,b)=>a.sent-b.sent)});setBefore(result.nextBefore??null)}catch{setError(es?'No se pudo cargar el historial.':'Could not load history.')}finally{setOlderBusy(false)}}
 async function send(e:FormEvent){e.preventDefault();if(busy||expired||!body.trim())return;setBusy(true);setError('');try{const text=body.trim();if(pending.current?.text!==text)pending.current={text,id:crypto.randomUUID()};await marketplaceRequest('messages',{...params,marketplaceVisit:owner?undefined:currentVisit(slug||selected)?.id,action:'send',text,messageId:pending.current.id});pending.current=null;setBody('');const result=await marketplaceRequest('messages?'+new URLSearchParams(params));setExpiry(result.expiresAt??null);setExpired(!!result.expired);if(result.expired||generation.current!==(result.generation??null)){generation.current=result.generation??null;setMessages([]);setBefore(result.nextBefore??null);}setMessages(previous=>{const merged=new Map(previous.map(m=>[m.sender+m.id,m]));for(const m of (result.messages||[]) as Message[])merged.set(m.sender+m.id,m);return [...merged.values()].sort((a,b)=>a.sent-b.sent)})}catch{setError(es?'No se pudo completar el envío. Puedes reintentar el mismo mensaje.':'Could not complete sending. You can retry the same message.')}finally{setBusy(false)}}
 async function change(action:'edit'|'delete'|'clear',message:Message,held=false){
  if(busy||!generation.current)return
  if(action==='delete'&&!window.confirm(es?'¿Eliminar este mensaje para ambos?':'Delete this message for both participants?'))return
  if(action==='clear'&&!held&&!window.confirm(es?'¿Eliminar este chat de tu bandeja? La otra persona conservará su historial.':'Delete this chat from your inbox? The other person will keep their history.'))return
  setBusy(true)
  try{
   await marketplaceRequest('messages',{...params,action,messageId:message.id,sent:message.sent,generation:generation.current,text:action==='edit'?correction:undefined})
   if(action==='clear'){setId('');setSelected('')}
   setEditing(null);setReload(value=>value+1)
   window.dispatchEvent(new CustomEvent(owner?'wf-chat-read':'wf-consumer-chat-read',{detail:siteId}))
  }catch{setError(es?'No se pudo guardar el cambio. Revisa la conversación e inténtalo de nuevo.':'Could not save the change. Check the conversation and try again.')}
  finally{setBusy(false)}
 }
 const [pinned,setPinned]=useState<string[]>([])
 const inboxThreads=owner?threads:threads.flatMap(t=>t.slug?[{...t,id:t.slug}]:[])
 const recipients=new Map(inboxThreads.map(t=>[t.id,{id:t.id,name:t.name}]))
 for(const business of businesses||[])recipients.set(business.slug,{id:business.slug,name:businessName(business,lang)})
 const contact=recipients.get(owner?id:slug||selected)?.name || (owner?(es?'Consumidor':'Consumer'):(slug||selected))
 const log=useRef<HTMLDivElement>(null)
 const nearEnd=useRef(true)
 const lastMessage=messages[messages.length-1]
 useEffect(()=>{
  if(fullInbox && log.current && (nearEnd.current || lastMessage?.sender===(owner?'business':'consumer')))log.current.scrollTop=log.current.scrollHeight
 },[fullInbox,owner,id,selected,lastMessage?.id])
 useEffect(()=>{
  if(!fullInbox||owner||inbox)return
  function dismiss(event:Event){
   if(event instanceof KeyboardEvent&&event.key!=='Escape')return
   document.querySelectorAll<HTMLDetailsElement>('.wf-consumer-chat :is(.wf-chat-actions,.cc-thread-menu)[open]').forEach(menu=>{
    if(!(event instanceof KeyboardEvent)&&menu.contains(event.target as Node))return
    menu.open=false
    if(event instanceof KeyboardEvent)menu.querySelector('summary')?.focus()
   })
  }
  document.addEventListener('pointerdown',dismiss)
  document.addEventListener('keydown',dismiss)
  return()=>{document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',dismiss)}
 },[fullInbox,owner,inbox])
 const backLabel=es?'Volver a conversaciones':'Back to conversations'
 return <section className={fullInbox?'wf-private-chat wf-inbox '+(owner?'wf-business-chat':'wf-consumer-chat'):'wf-private-chat'} id="mensajes">{fullInbox&&!inbox?<header className="wf-thread-head">
  {slug?<a href="/cuenta#mensajes" aria-label={backLabel}>‹</a>:<button type="button" disabled={busy||olderBusy} aria-label={backLabel} onClick={()=>{setId('');setSelected('')}}>‹</button>}
  <span className="wf-chat-avatar" aria-hidden="true">{Array.from(contact)[0]}</span><strong>{contact}</strong>
 </header>:businesses!==undefined?null:<h2>{es?'Mensajes privados':'Private messages'}</h2>}<MarketplacePushPreference {...{lang,siteId}}/><p className="wf-chat-retention">{es?'Las conversaciones están sujetas a una política de eliminación después de 7 días de inactividad, salvo conservación requerida.':'Conversations are subject to deletion after 7 days of inactivity, except where retention is required.'}</p>{expiry!==null&&expiry-Date.now()<=86400000&&<p role="status">{es?'Esta conversación vence en las próximas 24 horas si no se envía un mensaje nuevo.':'This conversation expires within 24 hours unless a new message is sent.'}</p>}{error&&<p role="alert">{error}</p>}{!loaded&&!error&&<p className="wf-chat-loading" role="status">{es?'Cargando…':'Loading…'}</p>}{inbox?<MessageInbox pagination={owner&&(pages.length>1||nextPage!==null)?<div className="ca-actions">
    <button type="button" disabled={pages.length===1} onClick={()=>setPages(p=>p.slice(0,-1))}>{es?'Anterior':'Previous'}</button>
    <span role="status">{es?'Página':'Page'} {pages.length}</span>
    <button type="button" disabled={!loaded||nextPage===null} onClick={()=>{if(nextPage!==null)setPages(p=>[...p,nextPage])}}>{es?'Siguiente':'Next'}</button>
   </div>:null} pinned={pinned} togglePin={key=>setPinned(previous=>previous.includes(key)?previous.filter(id=>key!==id):[...previous,key])} threads={inboxThreads} recipients={[...recipients.values()]} siteId={siteId} es={es} loaded={loaded} open={key=>{nearEnd.current=true;if(owner)setId(key);else setSelected(key)}}/>:<>{expired&&<p role="status">{es?'La conversación venció. El historial ya no está disponible.':'This conversation expired. History is no longer available.'}</p>}{lastMessage&&!expired&&<ClearControl consumer={!owner&&fullInbox} es={es}><HoldClear key={lastMessage.id} es={es} disabled={busy} clear={held=>void change('clear',lastMessage,held)}/></ClearControl>}{before!==null&&!expired&&<button disabled={olderBusy} onClick={()=>void older()}>{es?'Cargar mensajes anteriores':'Load older messages'}</button>}{reference&&messages.length>0&&<details><summary>{es?'Referencia de la conversación':'Conversation reference'}</summary><small style={{overflowWrap:'anywhere'}}>{reference.siteId} / {reference.id}</small></details>}<div ref={log} onScroll={e=>{const el=e.currentTarget;nearEnd.current=el.scrollHeight-el.clientHeight-el.scrollTop<40}} role="log" aria-live="polite" className="wf-chat-log">{messages.map(m=><article className="wf-chat-bubble" data-own={m.sender===(owner?'business':'consumer')} key={m.sender+m.id}><strong>{m.sender==='business'?(es?'Negocio':'Business'):(es?'Consumidor':'Consumer')}</strong><p style={{overflowWrap:'anywhere',whiteSpace:'pre-wrap'}}>{m.deleted?(es?'Mensaje eliminado':'Message deleted'):m.text}</p><small>{new Date(m.sent).toLocaleString(es?'es-PR':'en-US')}{m.edited&&!m.deleted&&(es?' · Editado':' · Edited')}</small>
 {m.sender===(owner?'business':'consumer')&&!m.deleted&&!expired&&<details className="wf-chat-actions wf-menu-details"><summary aria-label={es?'Opciones del mensaje':'Message options'}><EllipsisVertical size={14} aria-hidden="true"/></summary>
 {Date.now()-m.sent<=900000&&<button type="button" disabled={busy} onClick={event=>{const menu=event.currentTarget.closest('details');if(menu)menu.open=false;setEditing(m);setCorrection(m.text)}}>{es?'Editar':'Edit'}</button>}
 <button type="button" disabled={busy} onClick={()=>void change('delete',m)}>{es?'Eliminar para ambos':'Delete for both'}</button></details>}
 {editing?.id===m.id&&editing.sender===m.sender&&!m.deleted&&<div className="wf-chat-edit"><label>{es?'Editar mensaje':'Edit message'}<textarea autoFocus maxLength={2000} value={correction} onChange={e=>setCorrection(e.target.value)}/></label><button disabled={busy||!correction.trim()} onClick={()=>void change('edit',m)}>{es?'Guardar':'Save'}</button><button disabled={busy} onClick={()=>setEditing(null)}>{es?'Cancelar':'Cancel'}</button></div>}
 </article>)}</div><form onSubmit={send}><label>{es?'Mensaje':'Message'}<textarea placeholder={fullInbox?(es?'Mensaje':'Message'):undefined} disabled={busy||expired} value={body} onChange={e=>setBody(e.target.value)} maxLength={2000} required rows={fullInbox?1:3}/></label><button aria-busy={busy} aria-label={es?'Enviar':'Send'} disabled={busy||expired||!loaded||!body.trim()}>{fullInbox?(owner?'↑':<ArrowUp size={20} aria-hidden="true"/>):es?'Enviar':'Send'}</button></form></>}</section>
}

function ClearControl({consumer,es,children}:{consumer:boolean;es:boolean;children:React.ReactNode}){
 if(!consumer)return children
 return <details className="cc-thread-menu wf-menu-details">
  <summary>{es?'Opciones del chat':'Chat options'}<ChevronDown size={16}/></summary>
  {children}
 </details>
}
