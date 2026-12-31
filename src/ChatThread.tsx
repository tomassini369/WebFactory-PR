import {HoldClear} from './InboxGestures'
import {ArrowDown,ArrowUp,Ban,Check,Clock,Copy,EllipsisVertical,Pencil,Trash2,X} from 'lucide-react'
import {chatDay,chatTime,sameDay} from './chat-time'
import {currentVisit} from './marketplace-audience'
import MarketplacePushPreference from './MarketplacePushPreference'
import {Fragment,useEffect,useLayoutEffect,useRef,useState,type FormEvent,type ReactNode} from 'react'
import {marketplaceRequest} from './marketplace-api'
type Message={id:string;sender:'business'|'consumer';text:string;sent:number;edited?:boolean;deleted?:boolean}
const byTime=(rows:Message[])=>rows.sort((a,b)=>a.sent-b.sent)
const merge=(previous:Message[],incoming:Message[])=>byTime([...new Map([...previous,...incoming].map(m=>[m.sender+m.id,m])).values()])
/** One conversation. Mount it with a key per contact: nothing here outlives the thread. */
export default function ChatThread({siteId,target,name,lang,back,onChange,onCleared}:{siteId?:string;target:string;name:string;lang:'es'|'en';back?:(busy:boolean)=>ReactNode;onChange?:()=>void;onCleared?:()=>void}){
 const es=lang==='es',owner=!!siteId
 const [messages,setMessages]=useState<Message[]>([]),[body,setBody]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false)
 const [before,setBefore]=useState<number|null>(null),[olderBusy,setOlderBusy]=useState(false)
 const [editing,setEditing]=useState<Message|null>(null),[correction,setCorrection]=useState('')
 const [outgoing,setOutgoing]=useState<string|null>(null)
 const [peer,setPeer]=useState(''),[away,setAway]=useState(false)
 const [expiry,setExpiry]=useState<number|null>(null),[expired,setExpired]=useState(false),[reference,setReference]=useState<{siteId:string;id:string}|null>(null)
 const [reload,setReload]=useState(0)
 const field=useRef<HTMLTextAreaElement>(null),anchor=useRef<number|null>(null)
 const revision=useRef<string|null>(null),generation=useRef<string|null>(null),historyInitialized=useRef(false)
 const pending=useRef<{text:string;id:string}|null>(null)
 const params:Record<string,string>=owner?{scope:'owner',siteId,id:target}:{slug:target}
 const contact=peer||name
 const announce=()=>{window.dispatchEvent(new CustomEvent(owner?'wf-chat-read':'wf-consumer-chat-read',{detail:siteId}));onChange?.()}
 useEffect(()=>{
  let active=true,loading=false
  const controller=new AbortController()
  setEditing(null);setAway(false);revision.current=null;generation.current=null;historyInitialized.current=false
  setMessages([]);setExpiry(null);setReference(null);setExpired(false);setBefore(null);setLoaded(false);setError('')
  const load=async()=>{
   if(loading)return
   loading=true
   try{
    const result=await marketplaceRequest('messages?'+new URLSearchParams(params),undefined,controller.signal)
    if(!active)return
    const incoming:Message[]=result.messages||[]
    setPeer(result.contact||'');setExpired(!!result.expired);setReference(result.reference??null)
    if(result.expired||revision.current!==result.revision||generation.current!==(result.generation??null)){
     revision.current=result.revision;generation.current=result.generation??null
     setMessages([]);setBefore(null);historyInitialized.current=false
    }
    setExpiry(result.expiresAt??null)
    setMessages(previous=>merge(previous,incoming))
    if(!historyInitialized.current){historyInitialized.current=true;setBefore(result.nextBefore??null)}
    if(incoming.some(m=>m.sender!==(owner?'business':'consumer'))&&document.visibilityState==='visible')
     void marketplaceRequest('messages',{...params,action:'read',through:incoming[incoming.length-1].sent}).then(()=>{
      if(active&&read.current!==incoming[incoming.length-1].sent){read.current=incoming[incoming.length-1].sent;announce()}
     }).catch(()=>{})
    setError('');setLoaded(true)
   }catch{if(active)setError(es?'No se pudo cargar la conversación.':'Could not load conversation.')}
   finally{loading=false}
  }
  void load()
  const timer=setInterval(()=>{if(document.visibilityState==='visible')void load()},15000)
  return()=>{active=false;controller.abort();clearInterval(timer)}
 },[siteId,target,reload])
 const read=useRef(0)
 async function older(){
  if(!before||olderBusy||expired)return
  const currentGeneration=generation.current,currentRevision=revision.current
  setOlderBusy(true)
  try{
   const result=await marketplaceRequest('messages?'+new URLSearchParams({...params,before:String(before)}))
   if(result.expired||currentRevision!==revision.current||result.revision!==currentRevision||currentGeneration!==generation.current||(result.generation??null)!==currentGeneration)return
   if(log.current)anchor.current=log.current.scrollHeight-log.current.scrollTop
   setMessages(previous=>merge(previous,result.messages||[]));setBefore(result.nextBefore??null)
  }catch{setError(es?'No se pudo cargar el historial.':'Could not load history.')}
  finally{setOlderBusy(false)}
 }
 async function send(e:FormEvent){
  e.preventDefault()
  if(editing){if(correction.trim())await change('edit',editing);return}
  if(busy||expired||!loaded||!body.trim())return
  const text=body.trim()
  setBusy(true);setError('');setOutgoing(text)
  try{
   if(pending.current?.text!==text)pending.current={text,id:crypto.randomUUID()}
   await marketplaceRequest('messages',{...params,marketplaceVisit:owner?undefined:currentVisit(target)?.id,action:'send',text,messageId:pending.current.id})
   pending.current=null;setBody('')
   const result=await marketplaceRequest('messages?'+new URLSearchParams(params))
   setExpiry(result.expiresAt??null);setExpired(!!result.expired)
   if(result.expired||generation.current!==(result.generation??null)){generation.current=result.generation??null;setMessages([]);setBefore(result.nextBefore??null)}
   setMessages(previous=>merge(previous,result.messages||[]));onChange?.()
  }catch{setError(es?'No se pudo completar el envío. Puedes reintentar el mismo mensaje.':'Could not complete sending. You can retry the same message.')}
  finally{setOutgoing(null);setBusy(false)}
 }
 async function change(action:'edit'|'delete'|'clear',message:Message,held=false){
  if(busy||!generation.current)return
  if(action==='delete'&&!window.confirm(es?'¿Eliminar este mensaje para ambos?':'Delete this message for both participants?'))return
  if(action==='clear'&&!held&&!window.confirm(es?'¿Eliminar este chat de tu bandeja? La otra persona conservará su historial.':'Delete this chat from your inbox? The other person will keep their history.'))return
  setBusy(true)
  try{
   await marketplaceRequest('messages',{...params,action,messageId:message.id,sent:message.sent,generation:generation.current,text:action==='edit'?correction:undefined})
   if(action==='clear'){if(onCleared)onCleared();else setReload(value=>value+1)}
   else setMessages(previous=>previous.map(m=>m.id===message.id&&m.sender===message.sender?{...m,...(action==='edit'?{text:correction.trim(),edited:true}:{text:'',deleted:true})}:m))
   setEditing(null);announce()
  }catch{setError(es?'No se pudo guardar el cambio. Revisa la conversación e inténtalo de nuevo.':'Could not save the change. Check the conversation and try again.')}
  finally{setBusy(false)}
 }
 const log=useRef<HTMLDivElement>(null)
 const nearEnd=useRef(true)
 const mine=owner?'business':'consumer'
 const lastMessage=messages[messages.length-1]
 const toEnd=()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight}
 useLayoutEffect(()=>{
  // Older messages are added above: keep the reader on the same line.
  if(log.current&&anchor.current!==null)log.current.scrollTop=log.current.scrollHeight-anchor.current
  anchor.current=null
 },[messages])
 useEffect(()=>{
  if(nearEnd.current||outgoing!==null||lastMessage?.sender===mine)toEnd()
 },[lastMessage?.id,outgoing])
 useLayoutEffect(()=>{
  const el=field.current
  if(!el)return
  el.style.height='auto'
  el.style.height=Math.min(el.scrollHeight+2,132)+'px'
 },[body,correction,editing,outgoing])
 useEffect(()=>{
  function dismiss(event:Event){
   if(event instanceof KeyboardEvent&&event.key!=='Escape')return
   document.querySelectorAll<HTMLDetailsElement>('#mensajes :is(.wf-chat-actions,.wf-thread-menu)[open]').forEach(menu=>{
    if(!(event instanceof KeyboardEvent)&&menu.contains(event.target as Node))return
    menu.open=false
    if(event instanceof KeyboardEvent)menu.querySelector('summary')?.focus()
   })
  }
  // On phones the keyboard covers the page instead of resizing it. Follow the
  // visible area so the text field stays right above the keyboard.
  const view=window.visualViewport,root=document.documentElement
  function fit(){
   if(!view||view.scale>1.01)return
   const keyboard=window.innerHeight-view.height>80
   if(keyboard){root.style.setProperty('--wf-chat-height',view.height+'px');root.style.setProperty('--wf-chat-top',view.offsetTop+'px')}
   else{root.style.removeProperty('--wf-chat-height');root.style.removeProperty('--wf-chat-top')}
   if(nearEnd.current)toEnd()
  }
  document.addEventListener('pointerdown',dismiss)
  document.addEventListener('keydown',dismiss)
  view?.addEventListener('resize',fit)
  view?.addEventListener('scroll',fit)
  return()=>{
   document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',dismiss)
   view?.removeEventListener('resize',fit);view?.removeEventListener('scroll',fit)
   root.style.removeProperty('--wf-chat-height');root.style.removeProperty('--wf-chat-top')
  }
 },[])
 const text=editing?correction:body
 const retention=<p className="wf-chat-retention">{es?'Las conversaciones están sujetas a una política de eliminación después de 7 días de inactividad, salvo conservación requerida.':'Conversations are subject to deletion after 7 days of inactivity, except where retention is required.'}</p>
 return <div className="wf-chat-pane wf-chat-thread">
  <header className="wf-thread-head">
   {back?.(busy||olderBusy)}
   <span className="wf-chat-avatar" aria-hidden="true">{Array.from(contact)[0]}</span><h2>{contact}</h2>
   <details className="wf-thread-menu"><summary aria-label={es?'Opciones del chat':'Chat options'}><EllipsisVertical size={20} aria-hidden="true"/></summary>
    <div className="wf-chat-pop wf-dropdown-enter">
     {lastMessage&&!expired&&<HoldClear key={lastMessage.id} es={es} disabled={busy} clear={held=>void change('clear',lastMessage,held)}/>}
     <MarketplacePushPreference {...{lang,siteId}}/>
     {reference&&messages.length>0&&<p><strong>{es?'Referencia de la conversación':'Conversation reference'}</strong><small>{reference.siteId} / {reference.id}</small></p>}
     {!lastMessage&&<p>{es?'Aún no hay mensajes en este chat.':'There are no messages in this chat yet.'}</p>}
    </div>
   </details>
  </header>
  <div className="wf-chat-area">
   <div ref={log} onScroll={e=>{const el=e.currentTarget;nearEnd.current=el.scrollHeight-el.clientHeight-el.scrollTop<40;setAway(el.scrollHeight-el.clientHeight-el.scrollTop>200)}} role="log" aria-live="polite" tabIndex={0} aria-label={(es?'Conversación con ':'Conversation with ')+contact} className="wf-chat-log">
    {retention}
    {expired&&<p className="wf-chat-note" role="status">{es?'La conversación venció. El historial ya no está disponible.':'This conversation expired. History is no longer available.'}</p>}
    {before!==null&&!expired&&<button type="button" className="wf-chat-older" disabled={olderBusy} onClick={()=>void older()}>{es?'Cargar mensajes anteriores':'Load older messages'}</button>}
    {!loaded&&!error&&<p className="wf-chat-loading" role="status">{es?'Cargando…':'Loading…'}</p>}
    {messages.map((m,index)=>{
     const own=m.sender===mine,previous=messages[index-1],newDay=!previous||!sameDay(previous.sent,m.sent)
     return <Fragment key={m.sender+m.id}>
      {newDay&&<p className="wf-chat-day"><time>{chatDay(m.sent,es)}</time></p>}
      <Bubble {...{m,own,es,busy,expired}} first={newDay||previous.sender!==m.sender} author={own?(es?'Tú':'You'):contact} editing={editing?.id===m.id&&editing.sender===m.sender}
       edit={()=>{setEditing(m);setCorrection(m.text);field.current?.focus()}} remove={()=>void change('delete',m)}/>
     </Fragment>
    })}
    {outgoing!==null&&<article className="wf-chat-bubble" data-own="true" data-first={lastMessage?.sender!==mine}><p>{outgoing}</p><small className="wf-chat-meta"><Clock size={13} role="img" aria-label={es?'Enviando':'Sending'}/></small></article>}
   </div>
   {away&&<button type="button" className="wf-chat-end" aria-label={es?'Ir al último mensaje':'Go to the latest message'} onClick={toEnd}><ArrowDown size={20} aria-hidden="true"/></button>}
  </div>
  {expiry!==null&&expiry-Date.now()<=86400000&&<p className="wf-chat-note" role="status">{es?'Esta conversación vence en las próximas 24 horas si no se envía un mensaje nuevo.':'This conversation expires within 24 hours unless a new message is sent.'}</p>}
  {error&&<p className="wf-chat-note" role="alert">{error}</p>}
  {editing&&<div className="wf-chat-editing"><Pencil size={16} aria-hidden="true"/><span><strong>{es?'Editando mensaje':'Editing message'}</strong><span>{editing.text}</span></span>
   <button type="button" disabled={busy} aria-label={es?'Cancelar edición':'Cancel editing'} onClick={()=>setEditing(null)}><X size={18} aria-hidden="true"/></button></div>}
  <form onSubmit={send}>
   <textarea ref={field} aria-label={editing?(es?'Editar mensaje':'Edit message'):(es?'Mensaje':'Message')} placeholder={es?'Mensaje':'Message'} disabled={expired} readOnly={busy} value={outgoing!==null?'':text} onChange={e=>editing?setCorrection(e.target.value):setBody(e.target.value)} maxLength={2000} rows={1}
    onKeyDown={e=>{
     if(e.key==='Escape'&&editing){setEditing(null);return}
     // A mouse means a real keyboard: Enter sends. On touch it adds a line.
     if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia('(pointer:fine)').matches){e.preventDefault();e.currentTarget.form?.requestSubmit()}
    }}/>
   <button aria-busy={busy} aria-label={editing?(es?'Guardar':'Save'):(es?'Enviar':'Send')} onPointerDown={e=>e.preventDefault()} disabled={busy||expired||!loaded||!text.trim()}>{editing?<Check size={20} aria-hidden="true"/>:<ArrowUp size={20} aria-hidden="true"/>}</button>
  </form>
 </div>
}

function Bubble({m,own,first,author,es,busy,expired,editing,edit,remove}:{m:Message;own:boolean;first:boolean;author:string;es:boolean;busy:boolean;expired:boolean;editing:boolean;edit:()=>void;remove:()=>void}){
 const menu=useRef<HTMLDetailsElement>(null)
 const press=useRef<ReturnType<typeof setTimeout>|undefined>(undefined)
 const options=own&&!m.deleted&&!expired
 const release=()=>clearTimeout(press.current)
 useEffect(()=>release,[])
 const open=()=>{if(menu.current)menu.current.open=true}
 const act=(run:()=>void)=>()=>{if(menu.current)menu.current.open=false;run()}
 // Open towards the side of the conversation that has room.
 function place(){
  const el=menu.current,list=el?.closest('.wf-chat-log'),pop=el?.querySelector<HTMLElement>('.wf-chat-pop')
  if(!el?.open||!list||!pop)return
  const area=list.getBoundingClientRect(),at=el.parentElement!.getBoundingClientRect()
  el.dataset.up=String(at.top+40+pop.offsetHeight>area.bottom&&at.bottom-pop.offsetHeight>area.top)
 }
 return <article className="wf-chat-bubble" data-own={own} data-first={first} data-editing={editing||undefined}
  onContextMenu={options?e=>{e.preventDefault();open()}:undefined}
  onTouchStart={options?()=>{release();press.current=setTimeout(open,450)}:undefined} onTouchMove={release} onTouchEnd={release} onTouchCancel={release}>
  <span className="wf-chat-author">{author}: </span>
  {m.deleted?<p className="wf-chat-deleted"><Ban size={15} aria-hidden="true"/>{es?'Mensaje eliminado':'Message deleted'}</p>:<p>{m.text}</p>}
  <small className="wf-chat-meta">{m.edited&&!m.deleted&&<span>{es?'Editado':'Edited'}</span>}<time dateTime={new Date(m.sent).toISOString()}>{chatTime(m.sent,es)}</time>{own&&!m.deleted&&<Check size={14} role="img" aria-label={es?'Enviado':'Sent'}/>}</small>
  {options&&<details ref={menu} className="wf-chat-actions" onToggle={place}><summary aria-label={es?'Opciones del mensaje':'Message options'}><EllipsisVertical size={14} aria-hidden="true"/></summary>
   <div className="wf-chat-pop wf-dropdown-enter">
    <button type="button" onClick={act(()=>void navigator.clipboard?.writeText(m.text).catch(()=>{}))}>{es?'Copiar':'Copy'}<Copy size={18} aria-hidden="true"/></button>
    {Date.now()-m.sent<=900000&&<button type="button" disabled={busy} onClick={act(edit)}>{es?'Editar':'Edit'}<Pencil size={18} aria-hidden="true"/></button>}
    <button type="button" className="wf-chat-danger" disabled={busy} onClick={act(remove)}>{es?'Eliminar para ambos':'Delete for both'}<Trash2 size={18} aria-hidden="true"/></button>
   </div></details>}
 </article>
}
