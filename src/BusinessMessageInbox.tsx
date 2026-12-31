import './dropdown-motion.css'
import {elasticList,SwipeThread} from './InboxGestures'
import ChatAvatar from './ChatAvatar'
import {currentVisit} from './marketplace-audience'
import {type ReactNode, useMemo, useRef, useState} from 'react'
import {ArrowUp, Ban, Camera, FileText, MessagesSquare, Pin, Plus, Search, SquarePen, X,Mic} from 'lucide-react'
import {inboxTime} from './chat-time'
import {marketplaceRequest} from './marketplace-api'

export type BusinessThread = {id:string; name:string; image?:string; updatedAt:number; preview?:string; previewFile?:'photo'|'file'|'voice'; unread?:number}
type Draft = {text:string; messageId:string}
const normalize = (text:string) => text.trim().normalize('NFD').replace(/\p{M}/gu,'').toLocaleLowerCase()

export default function MessageInbox({threads,recipients,siteId,es,loaded,open,active='',pinned,togglePin,pagination}:{
  active?:string;
  pagination?:ReactNode;
  threads:BusinessThread[]; recipients:{id:string;name:string;image?:string}[]; siteId?:string; es:boolean; loaded:boolean; open:(id:string)=>void; pinned:string[]; togglePin:(id:string)=>void
}) {
  const tr=(en:string,sp:string)=>es?sp:en
  const [query,setQuery]=useState(''), [to,setTo]=useState(''), [recipient,setRecipient]=useState('')
  const [filter,setFilter]=useState('all')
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
  const compose=()=>{setError('');dialog.current?.showModal()}
  const some=!!siteId||threads.length>0
  return <>
    {some&&<div className="wf-inbox-bar">
      <button type="button" aria-pressed={editing} onClick={()=>setEditing(!editing)}>{editing?tr('Done','Listo'):tr('Edit','Editar')}</button>
      <button className="wf-message-icon" type="button" aria-label={newMessage} onClick={compose}><SquarePen size={20}/></button>
    </div>}
    {siteId&&<h2>{tr('Private messages','Mensajes privados')}</h2>}
    {some&&<label className="wf-contact-input"><Search size={18} aria-hidden="true"/><input type="search" value={query} aria-label={tr('Search contacts','Buscar contactos')} placeholder={tr('Search contacts','Buscar contactos')} onChange={e=>setQuery(e.target.value)}/></label>}
    {some&&<div className="wf-inbox-filters" role="group" aria-label={tr('Filter conversations','Filtrar conversaciones')}>{[['all',tr('All','Todas')],['unread',tr('Unread','Sin leer')],['pinned',tr('Pinned','Fijadas')]].map(([key,label])=><button type="button" key={key} aria-pressed={filter===key} onClick={()=>setFilter(key)}>{label}</button>)}</div>}
    {editing&&<small>{tr('Select conversations to pin or unpin during this visit.','Selecciona conversaciones para fijarlas o soltarlas durante esta visita.')}</small>}
    {editing&&pins.length>0&&<div className="wf-pin-stack" role="status">
      {pins.slice(-3).map(t=><ChatAvatar key={t.id} name={t.name} image={t.image} logo={!siteId}/>)}
      <small>{tr('Pinned','Fijadas')} · {pins.length}</small>
    </div>}
    <div className="wf-inbox-list" {...edge}>
      {visible.map(t=><SwipeThread key={t.id} pinned={pinned.includes(t.id)} toggle={()=>togglePin(t.id)} es={es}><button type="button" className="wf-inbox-row" aria-current={!editing&&active===t.id?'true':undefined} aria-pressed={editing?pinned.includes(t.id):undefined} onClick={()=>editing?togglePin(t.id):open(t.id)}>
        <ChatAvatar name={t.name} image={t.image} logo={!siteId}/>
        <span className="wf-inbox-copy"><strong>{t.name}</strong><span>{t.previewFile?<>{t.previewFile==='photo'?<Camera size={13} aria-hidden="true"/>:t.previewFile==='voice'?<Mic size={13} aria-hidden="true"/>:<FileText size={13} aria-hidden="true"/>} {t.preview||(t.previewFile==='photo'?tr('Photo','Foto'):t.previewFile==='voice'?tr('Voice message','Mensaje de voz'):tr('Document','Documento'))}</>:t.preview===''?<><Ban size={13} aria-hidden="true"/> {tr('Message deleted','Mensaje eliminado')}</>:t.preview}</span></span>
        <span className="wf-inbox-meta" data-unread={!!t.unread}><time>{inboxTime(t.updatedAt,es)}</time>
        <span>{pinned.includes(t.id)&&<Pin size={14} role="img" aria-label={tr('Pinned chat','Chat fijado')}/>}{!!t.unread&&<b aria-label={t.unread+' '+tr('unread','no leídos')}>{new Intl.NumberFormat(es?'es-PR':'en-US',{notation:'compact',maximumFractionDigits:1}).format(t.unread!)}</b>}</span></span>
        {editing&&<span aria-hidden="true">{pinned.includes(t.id)?'✓':'+'}</span>}</button></SwipeThread>)}
      {loaded&&!siteId&&!threads.length?<div className="cc-empty">
       <MessagesSquare/><strong>{tr('No conversations yet','Aún no hay conversaciones')}</strong><p>{tr('Start a chat with a business.','Inicia un chat con un negocio.')}</p>
       <button type="button" onClick={compose}><SquarePen size={18}/>{newMessage}</button>
      </div>:loaded&&!visible.length&&<p role="status">{threads.length?tr('No matching conversations.','Ninguna conversación coincide.'):tr('No conversations.','No hay conversaciones.')}</p>}
      {pagination}
    </div>
    <dialog ref={dialog} className="wf-compose" aria-label={newMessage} onCancel={e=>{if(sending.current)e.preventDefault()}}>
      <header><h2>{newMessage}</h2><button className="wf-compose-icon" type="button" disabled={busy} aria-label={tr('Close','Cerrar')} onClick={()=>dialog.current?.close()}><X size={20} aria-hidden="true"/></button></header>
      <div className="wf-contact-input"><label htmlFor="wf-chat-to">{tr('To','Para')}</label>
        <input id="wf-chat-to" autoFocus disabled={busy} value={selected?selected.name:to} onChange={e=>{setRecipient('');setTo(e.target.value);setDraft(d=>({...d,messageId:crypto.randomUUID()}))}}/>
        <button className="wf-compose-icon" type="button" disabled={busy} aria-label={tr('Choose contact','Elegir contacto')} onClick={()=>{setRecipient('');setTo('');dialog.current?.querySelector('input')?.focus()}}><Plus size={20} aria-hidden="true"/></button>
      </div>
      <div className="wf-recipients">{!selected&&(contacts.length?contacts.map(t=><button key={t.id} onClick={()=>{setRecipient(t.id);setDraft(d=>({...d,messageId:crypto.randomUUID()}));message.current?.focus()}}><ChatAvatar name={t.name} image={t.image} logo={!siteId}/>{t.name}</button>):<p>{!siteId?tr('No matching businesses.','No se encontraron negocios.'):tr('No contacts found. Contacts appear here when they message your business.','No se encontraron contactos. Aquí aparecen quienes le escriben a tu negocio.')}</p>)}</div>
      {error&&<p role="alert">{error}</p>}
      <form onSubmit={e=>{e.preventDefault();void send()}}><textarea ref={message} rows={2} maxLength={2000} disabled={busy} aria-label={tr('Message','Mensaje')} placeholder={tr('Message','Mensaje')} value={draft.text} onChange={e=>setDraft({text:e.target.value,messageId:crypto.randomUUID()})}/><button aria-busy={busy} aria-label={tr('Send','Enviar')} disabled={busy||!selected||!draft.text.trim()}><ArrowUp size={18} aria-hidden="true"/></button></form>
    </dialog>
  </>
}
