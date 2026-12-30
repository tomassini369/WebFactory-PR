import {useEffect,useId,useRef,useState} from 'react'
import {createPortal} from 'react-dom'
import {clientNeedsAttention,clientPage} from '../shared/client-directory.mjs'
import {accountLabel,pageLabel,planLabel,platformLabel} from './ClientFilters'
import './client-directory.css'

export type ClientRow={siteId:string;slug:string;businessName:string;ownerEmail:string;status:string;revision:number;catalogItems:number;employees:number;stripeStatus:string;calendarConnected:boolean;planName:string;billingModel:string;billingStatus:string;subscriptionStatus:string;tier?:string;trialEndsAt?:string;cancelAtPeriodEnd?:boolean;online?:boolean;templateMode?:string;templateName?:string;templateCategory?:string;templatePath?:string;updatedAt:string;publicPath:string;qrAccent?:string}
type Language='es'|'en'
type Actions={
  onShowQr:(client:ClientRow)=>void
  onBackup:(client:ClientRow)=>Promise<void>
  onRevoke:(client:ClientRow)=>Promise<void>
  onDelete:(client:ClientRow,confirmation:string)=>Promise<void>
}
const STEP=25,DELETE='DELETE PAGE',zone='America/Puerto_Rico'
const locale=(lang:Language)=>lang==='es'?'es-PR':'en-US'
const when=(value:string|undefined,lang:Language,time=false)=>value&&Number.isFinite(Date.parse(value))
  ? new Intl.DateTimeFormat(locale(lang),{dateStyle:'medium',...(time?{timeStyle:'short'}:{}),timeZone:zone} as Intl.DateTimeFormatOptions).format(new Date(value)) : '—'
/** "Hoy", "Ayer", "Hace 5 días"; a date once it is over a month old. */
function ago(value:string,lang:Language){
  const at=Date.parse(value)
  if(!Number.isFinite(at))return '—'
  const day=(time:number)=>Date.parse(new Intl.DateTimeFormat('en-CA',{timeZone:zone}).format(time)),days=Math.round((day(at)-day(Date.now()))/86400000)
  const text=days<-30||days>0?when(value,lang):new Intl.RelativeTimeFormat(locale(lang),{numeric:'auto'}).format(days,'day')
  return text.charAt(0).toUpperCase()+text.slice(1)
}
const count=(value:number,one:string,many:string)=>`${value} ${value===1?one:many}`
const tone=(client:ClientRow)=>{const page=clientPage(client);return page==='active'?'good':['offline','suspended','deleted'].includes(page)?'bad':'wait'}
const Avatar=({client}:{client:ClientRow})=><span className="wf-store-avatar" aria-hidden="true">{(client.businessName||client.slug||'?').trim().split(/\s+/).filter((word,i)=>!i||!/^(de|del|el|la|las|los|y|of|the|and)$/i.test(word)).slice(0,2).map(word=>Array.from(word)[0]).join('').toUpperCase()}</span>
const PageBadge=({client,lang}:{client:ClientRow;lang:Language})=><span className="wf-store-badge" data-tone={tone(client)}>{pageLabel(client,lang==='es')}</span>
const Link=({name,ready,state}:{name:string;ready:boolean;state:string})=><span className="wf-store-link" data-ready={ready}>{name}<span>{state}</span></span>
const connection=(client:ClientRow,es:boolean)=>({
  stripe:client.stripeStatus?platformLabel(client.stripeStatus,es):platformLabel('not_started',es),
  calendar:client.calendarConnected?(es?'Conectado':'Connected'):(es?'Sin conectar':'Not connected')
})

export function ClientTable({clients,lang,...actions}:{clients:ClientRow[];lang:Language}&Actions){
  const es=lang==='es',[limit,setLimit]=useState(STEP),[openId,setOpenId]=useState('')
  const open=clients.find(client=>client.siteId===openId)
  const columns=es?['Negocio','Página','Plan y pago','Conexiones','Actualizado','Acciones']:['Business','Page','Plan and payment','Connections','Updated','Actions']
  if(!clients.length)return <div role="status" className="wfa-empty">{es?'No hay tiendas que coincidan con los filtros.':'No stores match the filters.'}</div>
  return <div className="wf-stores">
    <table role="table" aria-label={es?'Directorio de clientes':'Client directory'}>
      <thead role="rowgroup"><tr role="row">{columns.map(label=><th role="columnheader" scope="col" key={label}>{label}</th>)}</tr></thead>
      <tbody role="rowgroup">{clients.slice(0,limit).map(client=>{
        const link=connection(client,es)
        return <tr role="row" key={client.siteId} tabIndex={-1} data-notice-id={client.siteId}>
          <td role="cell"><div className="wf-store-name"><Avatar client={client}/><div><strong>{client.businessName}</strong><small>{client.ownerEmail||client.slug}</small></div></div></td>
          <td role="cell"><PageBadge client={client} lang={lang}/></td>
          <td role="cell"><strong>{planLabel(client,es)}</strong><small data-attention={clientNeedsAttention(client)||undefined}>{accountLabel(client,es)}</small></td>
          <td role="cell"><Link name="Stripe" ready={client.stripeStatus==='active'} state={link.stripe}/><Link name="Calendar" ready={client.calendarConnected} state={link.calendar}/></td>
          <td role="cell"><time dateTime={client.updatedAt} title={when(client.updatedAt,lang,true)}>{ago(client.updatedAt,lang)}</time></td>
          <td role="cell"><div className="wf-store-actions">
            {client.publicPath&&<a href={client.publicPath} target="_blank" rel="noreferrer" aria-label={`${es?'Abrir página de':'Open page of'} ${client.businessName}`}>{es?'Abrir':'Open'} <span aria-hidden="true">↗</span></a>}
            <button type="button" aria-haspopup="dialog" aria-label={`${es?'Gestionar':'Manage'} ${client.businessName}`} onClick={()=>setOpenId(client.siteId)}>{es?'Gestionar':'Manage'}</button>
          </div></td>
        </tr>})}</tbody>
    </table>
    {clients.length>limit&&<button type="button" className="wf-stores-more" onClick={()=>setLimit(limit+STEP)}>{es?`Mostrar más (${clients.length-limit})`:`Show more (${clients.length-limit})`}</button>}
    {open&&createPortal(<ClientDetails key={open.siteId} client={open} lang={lang} {...actions} onClose={()=>setOpenId('')}/>,document.body)}
  </div>
}

function ClientDetails({client,lang,onShowQr,onBackup,onRevoke,onDelete,onClose}:{client:ClientRow;lang:Language;onClose:()=>void}&Actions){
  const t=(es:string,en:string)=>lang==='es'?es:en,es=lang==='es',link=connection(client,es)
  const dialog=useRef<HTMLDialogElement>(null),title=useId(),[busy,setBusy]=useState(''),[error,setError]=useState(''),[ask,setAsk]=useState<''|'revoke'|'delete'>(''),[typed,setTyped]=useState('')
  useEffect(()=>{if(!dialog.current?.open)dialog.current?.showModal()},[])
  const close=()=>dialog.current?.close()
  const run=async(name:string,task:()=>Promise<void>,done?:()=>void)=>{
    if(busy)return
    setBusy(name);setError('')
    try{await task();setBusy('');done?.()}catch(reason){setBusy('');setError(reason instanceof Error&&reason.message||t('No se pudo completar. Intenta de nuevo.','It could not be completed. Try again.'))}
  }
  const trial=client.subscriptionStatus==='trial'&&client.trialEndsAt
  const groups:Array<[string,Array<[string,string]>]>=[
    [t('Membresía','Membership'),[[t('Plan','Plan'),planLabel(client,es)],[t('Pago','Payment'),accountLabel(client,es)],...(trial?[[t('Fin de la prueba','Trial ends'),when(client.trialEndsAt,lang)] as [string,string]]:[])]],
    [t('Conexiones','Connections'),[['Stripe',link.stripe],['Google Calendar',link.calendar]]],
    [t('Contenido','Content'),[[t('Catálogo','Catalog'),count(client.catalogItems,t('artículo','item'),t('artículos','items'))],[t('Equipo','Team'),count(client.employees,t('persona','person'),t('personas','people'))],[t('Plantilla','Template'),client.templateMode==='template_base'?(client.templateName||t('Plantilla','Template')):t('A la medida','Custom')],[t('Actualizado','Updated'),when(client.updatedAt,lang,true)]]]
  ]
  return <dialog ref={dialog} className="wf-store-details" aria-labelledby={title} onCancel={event=>{if(busy)event.preventDefault()}} onClose={onClose} onClick={event=>{if(event.target===event.currentTarget&&!busy)close()}}>
    <div>
      <header><Avatar client={client}/><div><h2 id={title}>{client.businessName}</h2>{client.ownerEmail&&<p>{client.ownerEmail}</p>}<PageBadge client={client} lang={lang}/></div>
        <button type="button" className="wf-store-close" aria-label={t('Cerrar','Close')} disabled={Boolean(busy)} onClick={close}>×</button></header>
      {error&&<p role="alert">{error}</p>}
      <section className="wf-store-tools" aria-label={t('Acciones','Actions')}>
        {client.publicPath&&<a className="wf-store-main" href={client.publicPath} target="_blank" rel="noreferrer">{t('Abrir página','Open page')} <span aria-hidden="true">↗</span></a>}
        <button type="button" disabled={Boolean(busy)} onClick={()=>{close();onShowQr(client)}}>{t('Código QR','QR code')}</button>
        <button type="button" disabled={Boolean(busy)} onClick={()=>run('backup',()=>onBackup(client))}>{busy==='backup'?t('Preparando…','Preparing…'):t('Descargar respaldo','Download backup')}</button>
        {client.templatePath&&<a href={client.templatePath} target="_blank" rel="noreferrer">{t('Ver plantilla','View template')} <span aria-hidden="true">↗</span></a>}
      </section>
      {groups.map(([name,rows])=><section key={name}><h3>{name}</h3><dl>{rows.map(([label,value])=><div key={label}><dt>{label}</dt><dd>{value}</dd></div>)}</dl></section>)}
      <section className="wf-store-danger"><h3>{t('Acciones delicadas','Sensitive actions')}</h3>
        {!ask&&<div className="wf-store-tools">
          {client.billingModel==='complimentary'&&<button type="button" disabled={Boolean(busy)} onClick={()=>{setError('');setAsk('revoke')}}>{t('Quitar acceso gratuito','Remove free access')}</button>}
          <button type="button" disabled={Boolean(busy)} onClick={()=>{setError('');setTyped('');setAsk('delete')}}>{t('Eliminar página','Delete page')}</button></div>}
        {ask==='revoke'&&<div className="wf-store-ask"><p>{t('La página se oculta hasta que el negocio elija una suscripción. La cuenta y sus datos se conservan.','The page is hidden until the business chooses a subscription. The account and its data are kept.')}</p>
          <div className="wf-store-tools"><button type="button" className="wf-store-red" disabled={Boolean(busy)} onClick={()=>run('revoke',()=>onRevoke(client),close)}>{busy==='revoke'?t('Quitando…','Removing…'):t('Sí, quitar acceso','Yes, remove access')}</button><button type="button" disabled={Boolean(busy)} onClick={()=>setAsk('')}>{t('Cancelar','Cancel')}</button></div></div>}
        {ask==='delete'&&<form className="wf-store-ask" onSubmit={event=>{event.preventDefault();if(typed.trim()===DELETE)void run('delete',()=>onDelete(client,DELETE),close)}}>
          <p>{t('La página se elimina para siempre. Descarga un respaldo antes si lo necesitas.','The page is deleted forever. Download a backup first if you need one.')}</p>
          <label>{t(`Escribe ${DELETE} para confirmar`,`Type ${DELETE} to confirm`)}<input autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} value={typed} disabled={Boolean(busy)} onChange={event=>setTyped(event.target.value)}/></label>
          <div className="wf-store-tools"><button type="submit" className="wf-store-red" disabled={Boolean(busy)||typed.trim()!==DELETE}>{busy==='delete'?t('Eliminando…','Deleting…'):t('Eliminar para siempre','Delete forever')}</button><button type="button" disabled={Boolean(busy)} onClick={()=>setAsk('')}>{t('Cancelar','Cancel')}</button></div></form>}
      </section>
    </div>
  </dialog>
}
