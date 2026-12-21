import {ExpandSearch} from './ConsumerControls'
import './dropdown-motion.css'
import {MessagesSquare} from 'lucide-react'
import {elasticList,SwipeThread} from './InboxGestures'
import {currentVisit} from './marketplace-audience'
import {type ReactNode, useEffect, useMemo, useRef, useState} from 'react'
import {ArrowUp, ListFilter, Plus, Search, SquarePen, X} from 'lucide-react'
import {marketplaceRequest} from './marketplace-api'

export type BusinessThread = {id:string; name:string; updatedAt:number; preview?:string; unread?:number}
type Draft = {text:string; messageId:string}
const normalize = (text:string) => text.trim().normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase()

export default function MessageInbox({threads,recipients,siteId,es,loaded,open,pinned,togglePin,pagination}:{
  pagination?:ReactNode;
  threads:BusinessThread[]; recipients:{id:string;name:string}[]; siteId?:string; es:boolean; loaded:boolean; open:(id:string)=>void; pinned:string[]; togglePin:(id:string)=>void
}) {
  const tr=(en:string,sp:string)=>es?sp:en
  const [query,setQuery]=useState(''), [to,setTo]=useState(''), [recipient,setRecipient]=useState('')
  const [filter,setFilter]=useState('all'), [showFilters,setShowFilters]=useState(false)
  const [editing,setEditing]=useState(false)
  const [draft,setDraft]=useState<Draft>({text:'',messageId:''}), [busy,setBusy]=useState(false), [error,setError]=useState('')
  const dialog=useRef<HTMLDialogElement>(null), message=useRef<HTMLTextAreaElement>(null), sending=useRef(false)
  const selected=recipients.find(t=>t.id===recipient)
  const matches=(thread:{name:string},value:string)=>normalize(thread.name).includes(normalize(value))
  const visible=threads.filter(t=>matches(t,query)&&(filter!=='unread'||t.unread)&&(filter!=='pinned'||pinned.includes(t.id)))
    .sort((a,b)=>Number(pinned.includes(b.id))-Number(pinned.includes(a.id)))
  const edge=useMemo(elasticList,[])
  const pins=threads.filter(t=>pinned.includes(t.id))
  const contacts=recipients.filter(t=>matches(t,to))
  const newMessage=tr('New message','Nuevo mensaje')
  async function send(){
    if(!selected||!draft.text.trim()||sending.current)return
    sending.current=true;setBusy(true);setError('')
    try {
      await marketplaceRequest('messages',{...(siteId?{scope:'owner',siteId,id:selected.id}:{slug:selected.id}),marketplaceVisit:siteId?undefined:currentVisit(selected.id)?.id,action:'send',text:draft.text.trim(),messageId:draft.messageId})
      dialog.current?.close();setDraft({text:'',messageId:''});open(selected.id)
    }catch{setError(tr('Could not send. Try again.','No se pudo enviar. Intenta de nuevo.'))}
    finally{sending.current=false;setBusy(false)}
  }
  const filterButton=useRef<HTMLButtonElement>(null)
  useEffect(()=>{
    if(!showFilters||siteId)return
    function close(event:Event){
      if(event instanceof KeyboardEvent){
        if(event.key!=='Escape')return
        filterButton.current?.focus()
      }else if((event.target as Element).closest('.wf-inbox-filters')||filterButton.current?.contains(event.target as Node))return
      setShowFilters(false)
    }
    document.addEventListener('keydown',close)
    document.addEventListener('pointerdown',close)
    return()=>{document.removeEventListener('keydown',close);document.removeEventListener('pointerdown',close)}
  },[showFilters,siteId])
  const compose=()=>{setError('');dialog.current?.showModal()}
  const toolbar=siteId&&<div className="wf-inbox-toolbar">
      <label className="wf-contact-input"><Search size={18}/><input type="search" value={query} aria-label={tr('Search contacts','Buscar contactos')} placeholder={tr('Search contacts','Buscar contactos')} onChange={e=>setQuery(e.target.value)}/></label>
      <button className="wf-message-icon" type="button" aria-label={newMessage} onClick={compose}><SquarePen size={20}/></button>
    </div>
  return <>
    {!siteId&&<div className="cc-mail">
     <ExpandSearch always={!threads.length} es={es} label={tr('Search contacts','Buscar contactos')} value={query} change={setQuery}/>
     {threads.length>0&&<button className="wf-message-icon" type="button" aria-label={newMessage} onClick={compose}><SquarePen size={20}/></button>}
    </div>}
    {(siteId||threads.length>0||filter!=='all')&&<div className="wf-inbox-actions">
      <button type="button" aria-pressed={editing} onClick={()=>setEditing(!editing)}>{editing?tr('Done','Listo'):tr('Edit','Editar')}</button>
      <button className="wf-message-icon" type="button" aria-label={tr('Filter conversations','Filtrar conversaciones')} ref={filterButton} aria-expanded={showFilters} onClick={()=>setShowFilters(!showFilters)}><ListFilter size={18}/></button>
    </div>}
    {showFilters&&<div className="wf-inbox-filters wf-dropdown-enter">{[['all',tr('All','Todas')],['unread',tr('Unread','Sin leer')],['pinned',tr('Pinned','Fijadas')]].map(([key,label])=><button key={key} aria-pressed={filter===key} onClick={()=>{setFilter(key);setShowFilters(false)}}>{label}</button>)}</div>}
    {editing&&<small>{tr('Select conversations to pin or unpin during this visit.','Selecciona conversaciones para fijarlas o soltarlas durante esta visita.')}</small>}
    {editing&&pins.length>0&&<div className="wf-pin-stack" role="status">
      {pins.slice(-3).map(t=><span className="wf-chat-avatar" aria-hidden="true" key={t.id}>{Array.from(t.name)[0]}</span>)}
      <small>{tr('Pinned','Fijadas')} · {pins.length}</small>
    </div>}
    <div className="wf-inbox-list" {...edge}>
      {visible.map(t=><SwipeThread key={t.id} pinned={pinned.includes(t.id)} toggle={()=>togglePin(t.id)} es={es}><button type="button" className="wf-inbox-row" aria-pressed={editing?pinned.includes(t.id):undefined} onClick={()=>editing?togglePin(t.id):open(t.id)}>
        <span className="wf-chat-avatar" aria-hidden="true">{Array.from(t.name)[0]}</span>
        <span className="wf-inbox-copy"><strong>{pinned.includes(t.id)?'★ ':''}{t.name}</strong><span>{t.preview}</span></span>
        <span className="wf-inbox-meta"><time>{new Date(t.updatedAt).toLocaleDateString(es?'es-PR':'en-US',{month:'short',day:'numeric'})}</time>
        {!!t.unread&&<b aria-label={t.unread+' '+tr('unread','no leídos')}>{new Intl.NumberFormat(es?'es-PR':'en-US',{notation:'compact',maximumFractionDigits:1}).format(t.unread!)}</b>}</span>
        <span aria-hidden="true">{editing?(pinned.includes(t.id)?'✓':'+'):'›'}</span></button></SwipeThread>)}
      {loaded&&!siteId&&!threads.length?<div className="cc-empty">
       <MessagesSquare/><strong>{tr('No conversations yet','Aún no hay conversaciones')}</strong><p>{tr('Start a chat with a business.','Inicia un chat con un negocio.')}</p>
       <button type="button" onClick={compose}><SquarePen size={18}/>{newMessage}</button>
      </div>:loaded&&!visible.length&&<p role="status">{threads.length?tr('No matching conversations.','Ninguna conversación coincide.'):tr('No conversations.','No hay conversaciones.')}</p>}
      {pagination}
    </div>
    {toolbar}
    <dialog ref={dialog} className="wf-compose" aria-label={newMessage} onCancel={e=>{if(sending.current)e.preventDefault()}}>
      <header><h2>{newMessage}</h2><button className="wf-message-icon" type="button" disabled={busy} aria-label={tr('Close','Cerrar')} onClick={()=>dialog.current?.close()}><X size={16}/></button></header>
      <div className="wf-contact-input"><label htmlFor="wf-chat-to">{tr('To','Para')}</label>
        <input id="wf-chat-to" autoFocus disabled={busy} value={selected?selected.name:to} onChange={e=>{setRecipient('');setTo(e.target.value);setDraft(d=>({...d,messageId:crypto.randomUUID()}))}}/>
        <button className="wf-message-icon" type="button" disabled={busy} aria-label={tr('Choose contact','Elegir contacto')} onClick={()=>{setRecipient('');setTo('');dialog.current?.querySelector('input')?.focus()}}><Plus size={18}/></button>
      </div>
      <div className="wf-recipients">{!selected&&(contacts.length?contacts.map(t=><button key={t.id} onClick={()=>{setRecipient(t.id);setDraft(d=>({...d,messageId:crypto.randomUUID()}));message.current?.focus()}}><span className="wf-chat-avatar">{Array.from(t.name)[0]}</span>{t.name}</button>):<p>{!siteId?tr('No matching businesses.','No se encontraron negocios.'):tr('No contacts found. Contacts appear here when they message your business.','No se encontraron contactos. Aquí aparecen quienes le escriben a tu negocio.')}</p>)}</div>
      {error&&<p role="alert">{error}</p>}
      <form onSubmit={e=>{e.preventDefault();void send()}}><textarea ref={message} rows={2} maxLength={2000} disabled={busy} aria-label={tr('Message','Mensaje')} placeholder={tr('Message','Mensaje')} value={draft.text} onChange={e=>setDraft({text:e.target.value,messageId:crypto.randomUUID()})}/><button aria-busy={busy} className="wf-message-icon" aria-label={tr('Send','Enviar')} disabled={busy||!selected||!draft.text.trim()}><ArrowUp size={18}/></button></form>
    </dialog>
  </>
}
