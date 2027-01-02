import {HoldClear} from './InboxGestures'
import {ArrowDown,ArrowUp,Ban,Camera,Check,CheckCheck,Clock,Copy,Download,EllipsisVertical,FileText,Image as ImageIcon,Keyboard,Mic,Pencil,Plus,Smile,Trash2,X} from 'lucide-react'
import ChatAvatar from './ChatAvatar'
import ChatText,{onlyEmoji} from './ChatText'
import {canRecord,clock,isVoiceKey,voiceKeys,VoicePlayer,VoiceRecorder} from './ChatVoice'
import EmojiPicker from './EmojiPicker'
import {attach,chatFileUrl,documentTypes,fileSize,MAX_FILES,uploadChatFile,type Attachment,type ChatFile} from './chat-files'
import {chatDay,chatTime,sameDay} from './chat-time'
import {currentVisit} from './marketplace-audience'
import {startVisiblePolling} from './visible-polling'
import MarketplacePushPreference from './MarketplacePushPreference'
import {Fragment,useEffect,useLayoutEffect,useRef,useState,type ClipboardEvent,type DragEvent,type FormEvent,type MouseEvent,type PointerEvent,type ReactNode} from 'react'
import {marketplaceRequest} from './marketplace-api'
type Message={id:string;sender:'business'|'consumer';text:string;file?:ChatFile;sent:number;edited?:boolean;deleted?:boolean}
const byTime=(rows:Message[])=>rows.sort((a,b)=>a.sent-b.sent)
const merge=(previous:Message[],incoming:Message[])=>byTime([...new Map([...previous,...incoming].map(m=>[m.sender+m.id,m])).values()])
/** One conversation. Mount it with a key per contact: nothing here outlives the thread. */
const loadProblem=['No se pudo cargar la conversación.','Could not load conversation.']
export default function ChatThread({siteId,target,name,image,lang,back,onChange,onCleared}:{siteId?:string;target:string;name:string;image?:string;lang:'es'|'en';back?:(busy:boolean)=>ReactNode;onChange?:()=>void;onCleared?:()=>void}){
 const es=lang==='es',owner=!!siteId
 const [messages,setMessages]=useState<Message[]>([]),[body,setBody]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false),[loaded,setLoaded]=useState(false)
 const [before,setBefore]=useState<number|null>(null),[olderBusy,setOlderBusy]=useState(false)
 const [editing,setEditing]=useState<Message|null>(null),[correction,setCorrection]=useState('')
 const [outgoing,setOutgoing]=useState<{text:string;item?:Attachment}|null>(null)
 const [items,setItems]=useState<Attachment[]>([]),[preparing,setPreparing]=useState(false),[emoji,setEmoji]=useState(false),[recording,setRecording]=useState(false),[viewing,setViewing]=useState<Message|null>(null)
 const [peer,setPeer]=useState<{name:string;image?:string}|null>(null),[away,setAway]=useState(false)
 const [expiry,setExpiry]=useState<number|null>(null),[expired,setExpired]=useState(false),[reference,setReference]=useState<{siteId:string;id:string}|null>(null)
 const [reload,setReload]=useState(0),[seen,setSeen]=useState(0) // How far the other person has read.
 const [typing,setTyping]=useState(false),told=useRef(0),lively=useRef(0)
 const field=useRef<HTMLTextAreaElement>(null),anchor=useRef<number|null>(null)
 const revision=useRef<string|null>(null),generation=useRef<string|null>(null),historyInitialized=useRef(false)
 const pending=useRef<{text:string;id:string}|null>(null)
 const params:Record<string,string>=owner?{scope:'owner',siteId,id:target}:{slug:target}
 const contact=peer?.name||name,mine=owner?'business':'consumer',newest=useRef(0)
 const announce=()=>{window.dispatchEvent(new CustomEvent(owner?'wf-chat-read':'wf-consumer-chat-read',{detail:siteId}));onChange?.()}
 useEffect(()=>{
  let active=true,loading=false
  const controller=new AbortController()
  setEditing(null);setAway(false);revision.current=null;generation.current=null;historyInitialized.current=false
  setMessages([]);setExpiry(null);setReference(null);setExpired(false);setBefore(null);setSeen(0);setTyping(false);setLoaded(false);setError('')
  const load=async()=>{
   if(loading)return
   loading=true
   try{
    const result=await marketplaceRequest('messages?'+new URLSearchParams(params),undefined,controller.signal)
    if(!active)return
    const incoming:Message[]=result.messages||[]
    setPeer({name:result.contact||'',image:result.image});setExpired(!!result.expired);setReference(result.reference??null)
    if(result.expired||revision.current!==result.revision||generation.current!==(result.generation??null)){
     revision.current=result.revision;generation.current=result.generation??null
     setMessages([]);setBefore(null);historyInitialized.current=false
    }
    setExpiry(result.expiresAt??null);setSeen(result.readThrough||0)
    if(incoming[incoming.length-1]?.sender!==mine&&incoming[incoming.length-1]?.sent!==newest.current)setTyping(false)
    newest.current=incoming[incoming.length-1]?.sent||0
    setMessages(previous=>merge(previous,incoming))
    if(!historyInitialized.current){historyInitialized.current=true;setBefore(result.nextBefore??null)}
    if(incoming.some(m=>m.sender!==(owner?'business':'consumer'))&&read.current!==incoming[incoming.length-1].sent&&document.visibilityState==='visible')
     void marketplaceRequest('messages',{...params,action:'read',through:incoming[incoming.length-1].sent}).then(()=>{
      if(active&&read.current!==incoming[incoming.length-1].sent){read.current=incoming[incoming.length-1].sent;announce()}
     }).catch(()=>{})
    // A refresh clears only its own warning, never one about a file or a message that was not sent.
    setError(shown=>loadProblem.includes(shown)?'':shown);setLoaded(true)
   }catch{if(active)setError(shown=>shown&&!loadProblem.includes(shown)?shown:loadProblem[es?0:1])}
   finally{loading=false}
  }
  void load()
  const update=()=>{if(document.visibilityState==='visible')void load()}
  const timer=setInterval(update,15000)
  document.addEventListener('visibilitychange',update) // Coming back to the app shows what is new right away.
  // Between full loads, a light question every few seconds: is the other person typing, is there something new?
  let stamp='',asked=0
  lively.current=Date.now()
  const live=startVisiblePolling(async signal=>{
   if(Date.now()-lively.current>120000&&Date.now()-asked<10000)return
   asked=Date.now()
   const result=await marketplaceRequest('chat-live?'+new URLSearchParams(params),undefined,signal)
   if(!active)return
   if(result.typing||result.stamp!==stamp)lively.current=Date.now()
   setTyping(!!result.typing);setSeen(value=>Math.max(value,result.readThrough||0))
   if(loading)return // The next question notices it again.
   if(stamp&&result.stamp!==stamp)await load()
   stamp=result.stamp
  },2500,{timeoutMs:10000})
  return()=>{active=false;controller.abort();live.stop();clearInterval(timer);document.removeEventListener('visibilitychange',update)}
 },[siteId,target,reload])
 const read=useRef(0)
 // Tell the other side while there is text being written, at most every three seconds.
 function tell(text:string){
  lively.current=Date.now()
  const on=!!text.trim()
  if(!lastMessage||expired||(on?Date.now()-told.current<3000:!told.current))return
  told.current=on?Date.now():0
  void marketplaceRequest('chat-live',{...params,typing:on}).catch(()=>{})
 }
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
 const itemsNow=useRef(items);itemsNow.current=items
 useEffect(()=>()=>itemsNow.current.forEach(item=>item.url&&URL.revokeObjectURL(item.url)),[])
 async function add(files:File[]){
  if(!files.length||editing||recording||expired||busy||preparing)return
  setPreparing(true);setError('')
  const ready:Attachment[]=[];let problem=''
  for(const file of files){
   if(items.length+ready.length>=MAX_FILES){problem=es?`Puedes enviar hasta ${MAX_FILES} archivos a la vez.`:`You can send up to ${MAX_FILES} files at once.`;break}
   const result=await attach(file)
   if(result==='size')problem=es?'Ese documento pasa de 4 MB.':'That document is over 4 MB.'
   else if(result==='type')problem=es?'Ese archivo no se puede enviar. Usa fotos, PDF, Word, Excel, PowerPoint o texto.':'That file cannot be sent. Use photos, PDF, Word, Excel, PowerPoint or text.'
   else ready.push(result)
  }
  setItems(previous=>[...previous,...ready]);setError(problem);setPreparing(false)
  if(ready.length&&window.matchMedia('(pointer:fine)').matches)field.current?.focus()
 }
 const drop=(item:Attachment)=>{if(item.url)URL.revokeObjectURL(item.url);setItems(previous=>previous.filter(other=>other.id!==item.id))}
 const post=(text:string,messageId:string,file=false)=>marketplaceRequest('messages',{...params,marketplaceVisit:owner?undefined:currentVisit(target)?.id,action:'send',text,messageId,...(file?{file:true}:{})})
 async function send(e:FormEvent){
  e.preventDefault()
  if(editing){if(correction.trim()||editing.file)await change('edit',editing);return}
  await deliver(items,body.trim())
 }
 async function deliver(files:Attachment[],text:string){
  if(busy||preparing||expired||!loaded||!text&&!files.length)return
  setBusy(true);setError('');setEmoji(false);told.current=0
  try{
   // One message per file, as phones do. The text goes with the first one.
   for(const item of files){
    if(item.text!==undefined&&item.text!==text)item.id=crypto.randomUUID()
    item.text=text;setOutgoing({text,item})
    await uploadChatFile(params,item);await post(text,item.id,true)
    if(item.voice)stopRecording()
    else{text='';setBody('');drop(item)}
   }
   if(text){
    setOutgoing({text})
    if(pending.current?.text!==text)pending.current={text,id:crypto.randomUUID()}
    await post(text,pending.current.id)
    pending.current=null;setBody('')
   }
   const result=await marketplaceRequest('messages?'+new URLSearchParams(params))
   setExpiry(result.expiresAt??null);setExpired(!!result.expired);setSeen(result.readThrough||0)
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
   else setMessages(previous=>previous.map(m=>m.id===message.id&&m.sender===message.sender?{...m,...(action==='edit'?{text:correction.trim(),edited:true}:{text:'',deleted:true,file:undefined})}:m))
   setEditing(null);announce()
  }catch{setError(es?'No se pudo guardar el cambio. Revisa la conversación e inténtalo de nuevo.':'Could not save the change. Check the conversation and try again.')}
  finally{setBusy(false)}
 }
 const log=useRef<HTMLDivElement>(null)
 const nearEnd=useRef(true)
 const lastMessage=messages[messages.length-1]
 const toEnd=()=>{if(log.current)log.current.scrollTop=log.current.scrollHeight}
 useLayoutEffect(()=>{
  // Older messages are added above: keep the reader on the same line.
  if(log.current&&anchor.current!==null)log.current.scrollTop=log.current.scrollHeight-anchor.current
  anchor.current=null
 },[messages])
 useEffect(()=>{
  if(nearEnd.current||outgoing!==null||lastMessage?.sender===mine)toEnd()
 },[lastMessage?.id,outgoing,typing])
 useLayoutEffect(()=>{
  const el=field.current
  if(!el)return
  el.style.height='auto'
  el.style.height=Math.min(el.scrollHeight+2,132)+'px'
 },[body,correction,editing,outgoing])
 useEffect(()=>{
  function dismiss(event:Event){
   // Beside the list the emojis float over the conversation, so they close like a menu.
   const outside=event.target instanceof Element&&!event.target.closest('.wf-chat-dock')
   if(event instanceof KeyboardEvent?event.key==='Escape':outside&&field.current?.closest('.wf-chat-split'))setEmoji(false)
   if(event instanceof KeyboardEvent&&event.key!=='Escape')return
   document.querySelectorAll<HTMLDetailsElement>('#mensajes :is(.wf-chat-actions,.wf-thread-menu,.wf-chat-attach)[open]').forEach(menu=>{
    if(!(event instanceof KeyboardEvent)&&menu.contains(event.target as Node))return
    menu.open=false
    if(event instanceof KeyboardEvent)menu.querySelector('summary')?.focus()
   })
  }
  // On phones the keyboard covers the page instead of resizing it. Follow the
  // visible area so the text field stays right above the keyboard.
  const view=window.visualViewport,root=document.documentElement
  // An installed iPhone app also shrinks innerHeight, so compare with the tallest screen seen.
  let tallest=0,width=0,open=false,timers:number[]=[]
  const release=()=>{root.style.removeProperty('--wf-chat-height');root.style.removeProperty('--wf-chat-top');delete root.dataset.wfKeyboard}
  function fit(){
   if(!view||view.scale>1.01)return
   if(width!==view.width){width=view.width;tallest=0}
   tallest=Math.max(tallest,window.innerHeight,view.height)
   const keyboard=tallest-view.height>120
   if(keyboard){
    root.style.setProperty('--wf-chat-height',view.height+'px');root.style.setProperty('--wf-chat-top',view.offsetTop+'px');root.dataset.wfKeyboard=''
   }else{
    release()
    // iOS can leave the page scrolled where the keyboard had pushed it.
    if(open&&window.scrollY&&!field.current?.closest('.wf-chat-embed'))window.scrollTo(0,0)
   }
   open=keyboard
   if(nearEnd.current)toEnd()
  }
  // iOS keeps moving the page after its last event while the keyboard slides.
  const settle=()=>{timers.forEach(clearTimeout);timers=[0,120,350,700].map(wait=>window.setTimeout(fit,wait))}
  fit()
  document.addEventListener('pointerdown',dismiss)
  document.addEventListener('keydown',dismiss)
  view?.addEventListener('resize',fit)
  view?.addEventListener('scroll',fit)
  document.addEventListener('focusin',settle);document.addEventListener('focusout',settle)
  return()=>{
   document.removeEventListener('pointerdown',dismiss);document.removeEventListener('keydown',dismiss)
   view?.removeEventListener('resize',fit);view?.removeEventListener('scroll',fit)
   document.removeEventListener('focusin',settle);document.removeEventListener('focusout',settle)
   timers.forEach(clearTimeout);release()
  }
 },[])
 const text=editing?correction:body
 const voice=!editing&&!busy&&!preparing&&!text.trim()&&!items.length&&canRecord()
 // Hold the microphone to record and let go to send, or tap it once to record hands-free.
 const [hold,setHold]=useState(false),dock=useRef<HTMLDivElement>(null)
 const press=useRef<{x:number;timer:number;held:boolean}>({x:0,timer:0,held:false}),release=useRef<(()=>void)|null>(null)
 const record=(held:boolean)=>{setError('');setEmoji(false);setHold(held);setRecording(true)}
 const stopRecording=()=>{setHold(false);setRecording(false)}
 const slide=(distance:number)=>dock.current?.style.setProperty('--voice-slide',distance+'px')
 useEffect(()=>()=>clearTimeout(press.current.timer),[])
 const microphone={
  onContextMenu:(e:MouseEvent)=>e.preventDefault(),
  onPointerDown:(e:PointerEvent<HTMLButtonElement>)=>{
   if(e.button||!e.isPrimary)return
   e.currentTarget.setPointerCapture(e.pointerId)
   clearTimeout(press.current.timer);slide(0)
   press.current={x:e.clientX,held:false,timer:window.setTimeout(()=>{press.current.held=true;navigator.vibrate?.(15);record(true)},250)}
  },
  onPointerMove:(e:PointerEvent)=>{
   if(!hold)return
   const distance=Math.min(0,e.clientX-press.current.x)
   if(distance<-90)stopRecording();else slide(distance)
  },
  onPointerUp:()=>{clearTimeout(press.current.timer);if(hold){setHold(false);release.current?.()}},
  // The phone took over (a call, the permission question): nothing is sent by itself.
  onPointerCancel:()=>{clearTimeout(press.current.timer);setHold(false)},
  // The click that ends a hold is not a tap; one from the keyboard has no pointer.
  onClick:(e:MouseEvent)=>{if(e.detail&&press.current.held)return;record(false)}
 }
 const shortcut=useRef<(e:KeyboardEvent)=>void>(()=>{})
 shortcut.current=e=>{if(isVoiceKey(e)&&voice&&!recording&&loaded&&!expired&&!document.querySelector('dialog[open]')){e.preventDefault();record(false)}}
 useEffect(()=>{
  const press=(e:KeyboardEvent)=>shortcut.current(e)
  document.addEventListener('keydown',press)
  return()=>document.removeEventListener('keydown',press)
 },[])
 const caret=useRef(0)
 // Works on the text, not the field: focusing it would bring the phone keyboard over the emojis.
 function write(change:(value:string,at:number)=>[string,number]){
  const [value,at]=change(text,Math.min(caret.current,text.length))
  if(value.length>2000)return
  caret.current=at;(editing?setCorrection:setBody)(value)
  if(!editing)tell(value)
  if(window.matchMedia('(pointer:fine)').matches)requestAnimationFrame(()=>field.current?.setSelectionRange(at,at))
 }
 const insert=(char:string)=>write((value,at)=>[value.slice(0,at)+char+value.slice(at),at+char.length])
 const erase=()=>write((value,at)=>{const last=Array.from(new Intl.Segmenter().segment(value.slice(0,at))).pop();return last?[value.slice(0,last.index)+value.slice(at),last.index]:[value,at]})
 const photos=useRef<HTMLInputElement>(null),camera=useRef<HTMLInputElement>(null),papers=useRef<HTMLInputElement>(null),menu=useRef<HTMLDetailsElement>(null)
 const choose=(input:typeof photos)=>()=>{if(menu.current)menu.current.open=false;input.current?.click()}
 const chosen=(e:{currentTarget:HTMLInputElement})=>{const files=Array.from(e.currentTarget.files||[]);e.currentTarget.value='';void add(files)}
 const paste=(e:ClipboardEvent)=>{const files=Array.from(e.clipboardData.files);if(files.length&&!editing){e.preventDefault();void add(files)}}
 const dropped=(e:DragEvent)=>{const files=Array.from(e.dataTransfer.files);if(files.length){e.preventDefault();void add(files)}}
 const retention=<p className="wf-chat-retention">{es?'Las conversaciones están sujetas a una política de eliminación después de 7 días de inactividad, salvo conservación requerida.':'Conversations are subject to deletion after 7 days of inactivity, except where retention is required.'}</p>
 return <div className="wf-chat-pane wf-chat-thread" onDragOver={e=>{if(e.dataTransfer.types.includes('Files'))e.preventDefault()}} onDrop={dropped}>
  <header className="wf-thread-head">
   {back?.(busy||olderBusy)}
   <ChatAvatar name={contact} image={peer?.image??image} logo={!owner}/><div className="wf-thread-who"><h2>{contact}</h2>{typing&&!expired&&<small aria-hidden="true">{es?'Escribiendo…':'Typing…'}</small>}</div>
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
      <Bubble {...{m,own,es,busy,expired}} seen={m.sent<=seen} first={newDay||previous.sender!==m.sender} author={own?(es?'Tú':'You'):contact} editing={editing?.id===m.id&&editing.sender===m.sender}
       url={download=>chatFileUrl(params,m,download)} view={()=>setViewing(m)}
       edit={()=>{setEditing(m);caret.current=m.text.length;setCorrection(m.text);field.current?.focus()}} remove={()=>void change('delete',m)}/>
     </Fragment>
    })}
    {typing&&!expired&&<article className="wf-chat-bubble wf-chat-typing" data-own="false" data-first={lastMessage?.sender===mine}><span className="wf-chat-author">{contact} {es?'está escribiendo':'is typing'}</span><i aria-hidden="true"/><i aria-hidden="true"/><i aria-hidden="true"/></article>}
    {outgoing!==null&&<article className="wf-chat-bubble" data-own="true" data-first={lastMessage?.sender!==mine}>{outgoing.item&&(outgoing.item.url?<span className="wf-chat-photo"><img src={outgoing.item.url} alt=""/></span>:<span className="wf-chat-file">{outgoing.item.voice?<Mic size={24} aria-hidden="true"/>:<FileText size={26} aria-hidden="true"/>}<span><strong>{outgoing.item.voice?clock(outgoing.item.voice.seconds):outgoing.item.name}</strong></span></span>)}{outgoing.text&&<p>{outgoing.text}</p>}<small className="wf-chat-meta"><Clock size={13} role="img" aria-label={es?'Enviando':'Sending'}/></small></article>}
   </div>
   {away&&<button type="button" className="wf-chat-end" aria-label={es?'Ir al último mensaje':'Go to the latest message'} onClick={toEnd}><ArrowDown size={20} aria-hidden="true"/></button>}
  </div>
  {expiry!==null&&expiry-Date.now()<=86400000&&<p className="wf-chat-note" role="status">{es?'Esta conversación vence en las próximas 24 horas si no se envía un mensaje nuevo.':'This conversation expires within 24 hours unless a new message is sent.'}</p>}
  {error&&<p className="wf-chat-note" role="alert">{error}</p>}
  {editing&&<div className="wf-chat-editing"><Pencil size={16} aria-hidden="true"/><span><strong>{es?'Editando mensaje':'Editing message'}</strong><span>{editing.text||editing.file?.name}</span></span>
   <button type="button" disabled={busy} aria-label={es?'Cancelar edición':'Cancel editing'} onClick={()=>setEditing(null)}><X size={18} aria-hidden="true"/></button></div>}
  {!editing&&(items.length>0||preparing)&&<ul className="wf-chat-items" aria-label={es?'Archivos por enviar':'Files to send'}>{items.map(item=><li key={item.id}>
    {item.url?<img src={item.url} alt={item.name}/>:<span className="wf-chat-paper"><FileText size={22} aria-hidden="true"/><span>{item.name}</span></span>}
    <button type="button" disabled={busy} aria-label={(es?'Quitar ':'Remove ')+item.name} onClick={()=>drop(item)}><X size={16} aria-hidden="true"/></button></li>)}
   {preparing&&<li role="status"><span className="wf-chat-paper">{es?'Preparando…':'Preparing…'}</span></li>}</ul>}
  <div ref={dock} className="wf-chat-dock" data-hold={recording&&hold||undefined}>
  {recording&&!expired&&<VoiceRecorder {...{es,busy,hold}} control={release} send={item=>void deliver([item],'')} close={stopRecording} fail={setError}/>}
  {/* The microphone stays on screen while it is held: a finger loses a button that goes away. */}
  {(!recording||hold||expired)&&<form className="wf-chat-composer" onSubmit={send}>
   {!editing&&<details ref={menu} className="wf-chat-attach"><summary aria-label={es?'Adjuntar':'Attach'} aria-disabled={busy||expired||!loaded} onClick={e=>{if(busy||expired||!loaded)e.preventDefault()}}><Plus size={24} aria-hidden="true"/></summary>
    <div className="wf-chat-pop wf-dropdown-enter">
     <button type="button" onClick={choose(photos)}>{es?'Fotos':'Photos'}<ImageIcon size={18} aria-hidden="true"/></button>
     <button type="button" className="wf-chat-camera" onClick={choose(camera)}>{es?'Cámara':'Camera'}<Camera size={18} aria-hidden="true"/></button>
     <button type="button" onClick={choose(papers)}>{es?'Documento':'Document'}<FileText size={18} aria-hidden="true"/></button>
    </div></details>}
   <input ref={photos} hidden type="file" accept="image/*" multiple onChange={chosen}/>
   <input ref={camera} hidden type="file" accept="image/*" capture="environment" onChange={chosen}/>
   <input ref={papers} hidden type="file" accept={documentTypes} multiple onChange={chosen}/>
   <span className="wf-chat-field">
    <textarea ref={field} aria-label={editing?(es?'Editar mensaje':'Edit message'):(es?'Mensaje':'Message')} placeholder={es?'Mensaje':'Message'} disabled={expired} readOnly={busy} value={outgoing!==null?'':text} onChange={e=>{caret.current=e.target.selectionStart;(editing?setCorrection:setBody)(e.target.value);if(!editing)tell(e.target.value)}} onSelect={e=>{caret.current=e.currentTarget.selectionStart}} maxLength={2000} rows={1} onPaste={paste}
     onFocus={()=>{if(window.matchMedia('(pointer:coarse)').matches)setEmoji(false)}}
     onKeyDown={e=>{
      if(e.key==='Escape'&&emoji){setEmoji(false);return}
      if(e.key==='Escape'&&editing){setEditing(null);return}
      // A mouse means a real keyboard: Enter sends. On touch it adds a line.
      if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing&&window.matchMedia('(pointer:fine)').matches){e.preventDefault();e.currentTarget.form?.requestSubmit()}
     }}/>
    <button type="button" className="wf-chat-smile" aria-expanded={emoji} aria-label={emoji?(es?'Cerrar emojis':'Close emojis'):'Emojis'} disabled={expired||busy} onClick={()=>{if(emoji)field.current?.focus();else field.current?.blur();setEmoji(!emoji)}}>{emoji?<Keyboard size={22} strokeWidth={1.6} aria-hidden="true"/>:<Smile size={22} strokeWidth={1.6} aria-hidden="true"/>}</button>
   </span>
   {voice?<button key="voice" type="button" className="wf-voice-mic" aria-label={es?'Grabar mensaje de voz':'Record voice message'} aria-keyshortcuts="Alt+R" title={(es?'Grabar mensaje de voz':'Record voice message')+' ('+voiceKeys()+')'} disabled={busy||expired||!loaded} {...microphone}><Mic size={18} aria-hidden="true"/></button>
   :<button key="send" aria-busy={busy} aria-label={editing?(es?'Guardar':'Save'):(es?'Enviar':'Send')} onPointerDown={e=>e.preventDefault()} disabled={busy||preparing||expired||!loaded||!text.trim()&&!(editing?editing.file:items.length)}>{editing?<Check size={18} aria-hidden="true"/>:<ArrowUp size={18} aria-hidden="true"/>}</button>}
  </form>}
  {emoji&&!expired&&<EmojiPicker es={es} pick={insert} erase={erase}/>}</div>
  {viewing?.file&&<Viewer es={es} file={viewing.file} url={chatFileUrl(params,viewing)} download={chatFileUrl(params,viewing,true)} close={()=>setViewing(null)}/>}
 </div>
}

function Bubble({m,own,seen,first,author,es,busy,expired,editing,url,view,edit,remove}:{url:(download?:boolean)=>string;view:()=>void;m:Message;own:boolean;seen:boolean;first:boolean;author:string;es:boolean;busy:boolean;expired:boolean;editing:boolean;edit:()=>void;remove:()=>void}){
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
 const file=m.deleted?undefined:m.file
 return <article className="wf-chat-bubble" data-own={own} data-first={first} data-file={file?.kind} data-large={!file&&!m.deleted&&onlyEmoji(m.text)||undefined} data-editing={editing||undefined}
  onContextMenu={options?e=>{e.preventDefault();open()}:undefined}
  onTouchStart={options?()=>{release();press.current=setTimeout(open,450)}:undefined} onTouchMove={release} onTouchEnd={release} onTouchCancel={release}>
  <span className="wf-chat-author">{author}: </span>
  {m.deleted?<p className="wf-chat-deleted"><Ban size={15} aria-hidden="true"/>{es?'Mensaje eliminado':'Message deleted'}</p>:<>
   {file?.kind==='photo'&&<button type="button" className="wf-chat-photo" aria-label={es?'Abrir foto':'Open photo'} onClick={view}><img src={url()} width={file.width} height={file.height} loading="lazy" decoding="async" alt=""/></button>}
   {file?.kind==='voice'&&<VoicePlayer es={es} seconds={file.seconds||1} wave={file.wave||'0'.repeat(40)} load={async()=>{const response=await fetch(url());if(!response.ok)throw Error('Unavailable');return response.blob()}}/>}
   {file?.kind==='file'&&<a className="wf-chat-file" href={url(true)} download={file.name}><FileText size={26} aria-hidden="true"/><span><strong>{file.name}</strong><small>{file.name.split('.').pop()?.toUpperCase()} · {fileSize(file.size,es)}</small></span><Download size={18} aria-hidden="true"/></a>}
   {m.text&&<p><ChatText text={m.text}/></p>}</>}
  <small className="wf-chat-meta">{m.edited&&!m.deleted&&<span>{es?'Editado':'Edited'}</span>}<time dateTime={new Date(m.sent).toISOString()}>{chatTime(m.sent,es)}</time>{own&&!m.deleted&&(seen?<CheckCheck className="wf-chat-seen" size={16} role="img" aria-label={es?'Leído':'Read'}/>:<Check size={14} role="img" aria-label={es?'Enviado':'Sent'}/>)}</small>
  {options&&<details ref={menu} className="wf-chat-actions" onToggle={place}><summary aria-label={es?'Opciones del mensaje':'Message options'}><EllipsisVertical size={14} aria-hidden="true"/></summary>
   <div className="wf-chat-pop wf-dropdown-enter">
    {m.text&&<button type="button" onClick={act(()=>void navigator.clipboard?.writeText(m.text).catch(()=>{}))}>{es?'Copiar':'Copy'}<Copy size={18} aria-hidden="true"/></button>}
    {file?.kind!=='voice'&&Date.now()-m.sent<=900000&&<button type="button" disabled={busy} onClick={act(edit)}>{es?'Editar':'Edit'}<Pencil size={18} aria-hidden="true"/></button>}
    <button type="button" className="wf-chat-danger" disabled={busy} onClick={act(remove)}>{es?'Eliminar para ambos':'Delete for both'}<Trash2 size={18} aria-hidden="true"/></button>
   </div></details>}
 </article>
}

function Viewer({es,file,url,download,close}:{es:boolean;file:ChatFile;url:string;download:string;close:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null)
 useEffect(()=>{dialog.current?.showModal()},[])
 return <dialog ref={dialog} className="wf-chat-viewer" aria-label={es?'Foto':'Photo'} onClose={close} onClick={e=>{if(e.target===e.currentTarget)dialog.current?.close()}}>
  <header><button type="button" autoFocus aria-label={es?'Cerrar foto':'Close photo'} onClick={()=>dialog.current?.close()}><X size={24} aria-hidden="true"/></button><a href={download} download={file.name} aria-label={es?'Descargar foto':'Download photo'}><Download size={22} aria-hidden="true"/></a></header>
  <img src={url} width={file.width} height={file.height} alt={es?'Foto recibida en el chat':'Photo from the chat'}/>
 </dialog>
}
