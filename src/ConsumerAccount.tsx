import {lazy,Suspense,useCallback,useEffect,useRef,useState,type FormEvent,type ReactNode} from 'react'
import {ArrowUpRight,Bell,CalendarCheck,CalendarDays,ChevronRight,Gift,Hourglass,Languages,MapPin,Megaphone,MessageCircle,Pencil,Phone,ScanLine,ShoppingBag,Star,UserRound,X,type LucideIcon} from 'lucide-react'
import CalleFranja from './calle-boricua/CalleFranja'
import {AccountPanel} from './ConsumerControls'
import ConsumerPhotoField from './ConsumerPhotoField'
import DirectionsSheet from './DirectionsSheet'
import MarketplacePushPreference from './MarketplacePushPreference'
import type {ReceiptRecord} from './ReceiptPaper'
import {municipalities} from './marketplace-model'
import {marketplaceRequest,type ConsumerProfile} from './marketplace-api'
import {startVisiblePolling} from './visible-polling'
import {confirmAction} from './confirmation'
import './consumer-account.css'
import './pay-page.css'

const ScanToPay=lazy(()=>import('./ScanToPay'))
const BuyerReceipt=lazy(()=>import('./BuyerReceipt'))
type Lang='es'|'en'
type Names={name:string;nameEs?:string;nameEn?:string}
type Entry={
 id:string;kind:'booking'|'order'|'waitlist';upcoming:boolean;status:string;title:{es:string;en:string};at:string;until?:string;timeZone:string;image:string
 business:Names&{slug:string;open:boolean};location:{name:string;address:string;mapsUrl:string;point?:{lat:number;lng:number}}|null
 itemId?:string;professional?:string;manageUrl?:string;canChange?:boolean;total?:number;paymentStatus?:string;receipt?:boolean;balance?:boolean;count?:number
 track?:{table?:number;steps:string[];at:number;method:string;trackingUrl?:string}
}
type Activity={upcoming:Entry[];past:Entry[];more:boolean}
type Points=Names&{slug:string;image:string;timeZone:string;balance:number;rewardPoints:number;rewardCents:number;expires:string}
const money=(cents:number,es:boolean)=>new Intl.NumberFormat(es?'es-PR':'en-US',{style:'currency',currency:'USD',...(cents%100?{}:{maximumFractionDigits:0})}).format(cents/100)
const named=(b:Names,es:boolean)=>(es?b.nameEs:b.nameEn)||b.name
const parts=(value:string,timeZone:string,es:boolean)=>{
 const only=/^\d{4}-\d{2}-\d{2}$/.test(value),date=new Date(only?value+'T12:00:00Z':value),zone=only?'UTC':timeZone,ask=(options:Intl.DateTimeFormatOptions)=>new Intl.DateTimeFormat(es?'es-PR':'en-US',{timeZone:zone,...options}).format(date)
 // The year only matters when it is not the coming or the last few months.
 const far=Math.abs(date.getTime()-Date.now())>300*86400000,month=ask({month:'short'}).replace('.',''),number=ask({day:'numeric'})
 return {day:`${ask({weekday:'long'}).replace(/^./,c=>c.toUpperCase())}${es?` ${number} ${month}`:`, ${month} ${number}`}${far?` ${ask({year:'numeric'})}`:''}`,time:only?'':ask({hour:'numeric',minute:'2-digit'})}
}
const day=(value:string,timeZone:string,es:boolean)=>parts(value,timeZone,es).day
function When({at,timeZone,es}:{at:string;timeZone:string;es:boolean}){const {day,time}=parts(at,timeZone,es);return <>{day}{time&&<> · <span>{time}</span></>}</>}

/** Unread private messages, refreshed while the page is visible. */
export function useUnreadMessages(enabled:boolean,view:string){
 const [unread,setUnread]=useState(0)
 useEffect(()=>{
  if(!enabled)return
  const polling=startVisiblePolling(async signal=>{const r=await marketplaceRequest('messages?scope=inbox',undefined,signal);if(!signal.aborted)setUnread((r.conversations||[]).reduce((n:number,t:{unread?:number})=>n+(t.unread||0),0))},60000)
  return()=>polling.stop()
 },[enabled,view])
 return unread
}
export function AccountTools({es,unread,onAlerts}:{es:boolean;unread:number;onAlerts:()=>void}){
 const label=es?'Mensajes':'Messages'
 return <div className="mac-tools"><button type="button" aria-haspopup="dialog" aria-label={es?'Avisos':'Alerts'} onClick={onAlerts}><Bell size={22} aria-hidden="true"/></button>
  <a href="#mensajes" aria-label={unread?`${label}: ${unread} ${es?'sin leer':'unread'}`:label}><MessageCircle size={22} aria-hidden="true"/>{unread>0&&<b aria-hidden="true">{unread>99?'99+':unread}</b>}</a></div>
}
export function AlertsDialog({lang,onClose}:{lang:Lang;onClose:()=>void}){
 const dialog=useRef<HTMLDialogElement>(null),es=lang==='es'
 useEffect(()=>{const node=dialog.current;node?.showModal();return()=>node?.close()},[])
 return <dialog ref={dialog} className="cc-panel mac-alerts" aria-label={es?'Avisos':'Alerts'} onClose={()=>{if(!dialog.current?.open)onClose()}}>
  <h2>{es?'Avisos':'Alerts'}<button type="button" autoFocus aria-label={es?'Cerrar':'Close'} onClick={()=>dialog.current?.close()}><X size={22}/></button></h2>
  <p>{es?'Recibe en este dispositivo un aviso cuando un negocio te escriba o conteste tu reseña.':'Get an alert on this device when a business writes to you or answers your review.'}</p>
  <MarketplacePushPreference lang={lang} explain/>
 </dialog>
}

export function useCustomerActivity(enabled:boolean){
 const [activity,setActivity]=useState<Activity|null>(null),[failed,setFailed]=useState(false),[attempt,retry]=useState(0)
 useEffect(()=>{
  if(!enabled)return
  setFailed(false)
  // An order moves while the customer waits, so the open screen keeps itself up to date.
  const polling=startVisiblePolling(signal=>marketplaceRequest('activity',undefined,signal).then(r=>{if(signal.aborted)return;if(!Array.isArray(r.upcoming)||!Array.isArray(r.past))throw new Error('Invalid activity');setActivity(r);setFailed(false)}).catch(()=>{if(!signal.aborted)setFailed(true)}),45000,{timeoutMs:20000})
  return()=>polling.stop()
 },[enabled,attempt])
 return {activity,failed:failed&&!activity,reload:useCallback(()=>retry(n=>n+1),[])}
}
export type CustomerActivity=ReturnType<typeof useCustomerActivity>
function Failed({es,again}:{es:boolean;again:()=>void}){
 return <div className="mac-card mac-note" role="alert"><p>{es?'No pudimos cargar tus citas y pedidos.':'We could not load your bookings and orders.'}</p><button type="button" className="mac-blue" onClick={again}>{es?'Reintentar':'Retry'}</button></div>
}
const Loading=({es,rows=1}:{es:boolean;rows?:number})=><div role="status" className="mac-loading"><span className="mk-sr-only">{es?'Cargando…':'Loading…'}</span>{Array.from({length:rows},(_,i)=><i key={i} aria-hidden="true"/>)}</div>

const stepNames:Record<string,[string,string]>={received:['Recibido','Received'],preparing:['Preparando','Preparing'],ready:['Listo','Ready'],shipped:['Enviado','Shipped'],out_for_delivery:['En camino','On its way'],completed:['Entregado','Delivered']}
function state(entry:Entry,es:boolean):[string,'good'|'busy'|'quiet']{
 const t=(a:string,b:string)=>es?a:b
 if(entry.kind==='waitlist')return entry.status==='invited'?[t('Se liberó un espacio','A time opened up'),'good']:[t('Lista de espera','Waiting list'),'quiet']
 if(entry.status==='cancelled')return [t('Cancelado','Cancelled'),'quiet']
 if(entry.paymentStatus==='refunded')return [t('Reembolsado','Refunded'),'quiet']
 if(entry.paymentStatus==='partially_refunded')return [t('Reembolso parcial','Partly refunded'),'quiet']
 if(entry.kind==='booking')return entry.status==='pending_approval'?[t('Por confirmar','Not confirmed yet'),'busy']:entry.status==='no_show'?[t('No asististe','Missed'),'quiet']:entry.upcoming?[t('Cita confirmada','Booking confirmed'),'good']:[t('Cita pasada','Past booking'),'quiet']
 if(entry.track&&entry.upcoming){const [a,b]=({received:['Pedido recibido','Order received'],preparing:['Pedido en preparación','Order being prepared'],ready:entry.track.table?['Listo, va a tu mesa','Ready, coming to your table']:['Listo para recoger','Ready for pickup'],shipped:['Enviado','Shipped'],out_for_delivery:['En camino','On its way']} as Record<string,[string,string]>)[entry.track.steps[entry.track.at]]||['Pedido','Order'];return [t(a,b),['ready','shipped','out_for_delivery'].includes(entry.track.steps[entry.track.at])?'good':'busy']}
 if(entry.paymentStatus==='due')return [t('Por pagar','To pay'),'busy']
 return entry.balance?[t('Saldo de cita','Booking balance'),'quiet']:[t('Compra completada','Purchase completed'),'quiet']
}
const kindIcon:Record<Entry['kind'],LucideIcon>={booking:CalendarCheck,order:ShoppingBag,waitlist:Hourglass}
function Picture({src,Icon}:{src:string;Icon:LucideIcon}){
 const [broken,setBroken]=useState('')
 return <span className="mac-picture">{src&&broken!==src?<img src={src} alt="" loading="lazy" onError={()=>setBroken(src)}/>:<Icon size={26} aria-hidden="true"/>}</span>
}
function EntryCard({entry,lang,home=false,onReceipt}:{entry:Entry;lang:Lang;home?:boolean;onReceipt:(entry:Entry)=>void}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,[label,tone]=state(entry,es),name=named(entry.business,es),title=entry.title[lang]||entry.title.es
 const order=entry.kind==='order',site='/sites/'+encodeURIComponent(entry.business.slug)
 const actions:ReactNode[]=[]
 if(entry.manageUrl)actions.push(<a key="manage" className="mac-orange" href={entry.manageUrl}>{entry.canChange&&!home?t('Cambiar o cancelar','Change or cancel'):t('Ver cita','View booking')}</a>)
 if(entry.track?.trackingUrl)actions.push(<a key="track" className="mac-orange" href={entry.track.trackingUrl} target="_blank" rel="noreferrer">{t('Rastrear envío','Track package')}</a>)
 if(!entry.upcoming&&entry.business.open&&!entry.balance)actions.push(<a key="again" className="mac-orange" href={site+(entry.itemId?'?item='+encodeURIComponent(entry.itemId):'')}>{order?t('Comprar otra vez','Buy again'):t('Reservar otra vez','Book again')}</a>)
 if(home&&entry.kind==='booking'&&entry.location)actions.push(<DirectionsSheet key="way" lang={lang} name={name} locations={[entry.location]} image={entry.image} className="mac-blue"/>)
 if(entry.receipt)actions.push(<button key="receipt" type="button" className="mac-blue" onClick={()=>onReceipt(entry)}>{t('Ver recibo','View receipt')}</button>)
 if(entry.upcoming&&entry.business.open&&actions.length<2)actions.push(<a key="message" className="mac-blue" href={'/cuenta?negocio='+encodeURIComponent(entry.business.slug)+'#mensajes'}>{t('Mensaje','Message')}</a>)
 return <article className="mac-card mac-entry" data-kind={entry.kind}>
  <div className="mac-entry-main"><Picture src={entry.image} Icon={kindIcon[entry.kind]}/><div>
   <small className="mac-state" data-tone={tone}>{label}</small>
   <h3>{order&&!entry.balance&&(entry.count||0)>1?`${entry.count} ${t('artículos','items')}`:title||t('Compra','Purchase')}{order&&typeof entry.total==='number'&&' · '+money(entry.total,es)}</h3>
   <p>{name}{entry.professional&&` · ${t('con','with')} ${entry.professional}`}</p>
   <p className="mac-when">{entry.kind==='waitlist'?(entry.until&&entry.until!==entry.at?`${t('Del','From')} ${day(entry.at,entry.timeZone,es).toLowerCase()} ${t('al','to')} ${day(entry.until,entry.timeZone,es).toLowerCase()}`:day(entry.at,entry.timeZone,es)):<When at={entry.at} timeZone={entry.timeZone} es={es}/>}</p>
   {entry.kind==='waitlist'&&<p>{entry.status==='invited'?t('Revisa tu correo para tomarlo.','Check your email to take it.'):t('Te avisamos por correo si se libera un espacio.','We will email you if a time opens up.')}</p>}
  </div></div>
  {entry.track&&entry.upcoming&&<ol className="mac-steps" style={{gridTemplateColumns:`repeat(${entry.track.steps.length},minmax(0,1fr))`}}>{entry.track.steps.map((step,i)=><li key={step} data-done={i<=entry.track!.at||undefined} aria-current={i===entry.track!.at?'step':undefined}>{stepNames[step]?.[es?0:1]||step}</li>)}</ol>}
  {actions.length>0&&<div className="mac-two" data-count={actions.length}>{actions.slice(0,2)}</div>}
 </article>
}
/** Opens the receipt of one own purchase, or says why it could not. */
function useReceipt(lang:Lang){
 const es=lang==='es',[receipt,setReceipt]=useState<{receipt:ReceiptRecord;timeZone?:string}|null>(null),[notice,setNotice]=useState('')
 const open=useCallback((entry:Entry)=>{setNotice(es?'Abriendo recibo…':'Opening receipt…')
  marketplaceRequest('activity?receipt='+entry.id).then(r=>{if(r.status!=='ready')throw new Error('Receipt pending');setReceipt(r);setNotice('')}).catch(()=>setNotice(es?'No pudimos abrir el recibo. Intenta de nuevo.':'We could not open the receipt. Try again.'))},[es])
 return {open,view:<>{notice&&<p className="mac-notice" role="status">{notice}</p>}{receipt&&<Suspense fallback={null}><BuyerReceipt receipt={receipt.receipt} timeZone={receipt.timeZone} lang={lang} onClose={()=>setReceipt(null)}/></Suspense>}</>}
}

export function ActivityView({lang,view,...data}:{lang:Lang;view:string}&CustomerActivity){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,[past,setPast]=useState(false),receipt=useReceipt(lang),{activity}=data
 const rows=(activity?(past?activity.past:activity.upcoming):[]).filter(entry=>view==='citas'?entry.kind!=='order':view==='pedidos'?entry.kind==='order':true)
 return <section id={view} className="mac-activity">
  <nav className="mac-filter" aria-label={t('Mostrar','Show')}>{[['actividad',t('Todo','All')],['citas',t('Citas','Bookings')],['pedidos',t('Pedidos','Orders')]].map(([key,label])=><a key={key} href={'#'+key} aria-current={view===key?'true':undefined}>{label}</a>)}</nav>
  <div className="mac-switch">{[t('Próximos','Upcoming'),t('Anteriores','Past')].map((label,i)=><button key={label} type="button" aria-pressed={past===Boolean(i)} onClick={()=>setPast(Boolean(i))}>{label}</button>)}</div>
  {receipt.view}
  {data.failed?<Failed es={es} again={data.reload}/>:!activity?<Loading es={es} rows={2}/>:rows.map(entry=><EntryCard key={entry.id} entry={entry} lang={lang} onReceipt={receipt.open}/>)}
  {activity&&!rows.length&&<div className="mac-card mac-note"><p><b>{past?t('Todavía no hay nada aquí','Nothing here yet'):t('No tienes nada pendiente','Nothing coming up')}</b></p><p>{t('Lo que reserves o compres con tu correo aparece aquí.','What you book or buy with your email shows up here.')}</p><a className="mac-orange" href="/#explorar">{t('Explorar negocios','Explore businesses')}</a></div>}
  {past&&activity?.more&&<p className="mac-notice">{t('Se muestran los más recientes.','Showing the most recent ones.')}</p>}
 </section>
}

export function usePoints(enabled:boolean){
 const [points,setPoints]=useState<Points[]|null>(null),[failed,setFailed]=useState(false),[attempt,retry]=useState(0)
 useEffect(()=>{
  if(!enabled)return
  const controller=new AbortController();setFailed(false)
  marketplaceRequest('activity?points=1',undefined,controller.signal).then(r=>{if(!Array.isArray(r.points))throw new Error('Invalid points');if(!controller.signal.aborted)setPoints(r.points)}).catch(()=>{if(!controller.signal.aborted)setFailed(true)})
  return()=>controller.abort()
 },[enabled,attempt])
 return {points,failed:failed&&!points,reload:useCallback(()=>retry(n=>n+1),[])}
}
export function PointsView({lang,points,failed,reload}:{lang:Lang}&ReturnType<typeof usePoints>){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,number=(n:number)=>new Intl.NumberFormat(es?'es-PR':'en-US').format(n)
 return <section id="puntos" className="mac-activity">
  {failed?<div className="mac-card mac-note" role="alert"><p>{t('No pudimos cargar tus puntos.','We could not load your points.')}</p><button type="button" className="mac-blue" onClick={reload}>{t('Reintentar','Retry')}</button></div>:!points?<Loading es={es} rows={2}/>:!points.length?<div className="mac-card mac-note"><p><b>{t('Todavía no tienes puntos','You do not have points yet')}</b></p><p>{t('Los ganas al comprar con tu correo en los negocios que los ofrecen.','You earn them when you buy with your email at businesses that offer them.')}</p><a className="mac-orange" href="/#explorar">{t('Explorar negocios','Explore businesses')}</a></div>:
  points.map(row=>{
   const rewards=Math.floor(row.balance/row.rewardPoints),left=row.rewardPoints-row.balance,share=rewards?100:Math.max(3,Math.round(row.balance/row.rewardPoints*100)),site='/sites/'+encodeURIComponent(row.slug)
   return <article key={row.slug} className="mac-card mac-points"><div className="mac-entry-main"><Picture src={row.image} Icon={Gift}/><div><h3>{named(row,es)}</h3><p>{row.expires?`${t('Los próximos vencen el','The next ones expire on')} ${new Intl.DateTimeFormat(es?'es-PR':'en-US',{timeZone:row.timeZone,day:'numeric',month:'long',year:'numeric'}).format(new Date(row.expires))}`:t('No vencen','They do not expire')}</p></div><strong aria-label={`${number(row.balance)} ${t('puntos','points')}`}>{number(row.balance)}</strong></div>
    <div className="mac-bar" aria-hidden="true"><i style={{width:share+'%'}}/></div>
    <p>{rewards?<b>{t('Ya puedes usar','You can use')} {money(rewards*row.rewardCents,es)} {t('de descuento','off')}</b>:<>{t('Te faltan','You need')} {number(left)} {t('para','more for')} {money(row.rewardCents,es)} {t('de descuento','off')}</>}</p>
    <a className={rewards?'mac-orange':'mac-blue'} href={site}>{rewards?t('Usar en su tienda','Use at their store'):t('Ver su página','View website')}</a></article>})}
 </section>
}

/** Who is signed in, and on a computer the menu of the account: the same column on every screen of it. */
export function AccountFrame({show,home,view,lang,profile,unread,children}:{show:boolean;home:boolean;view:string;lang:Lang;profile:ConsumerProfile|null;unread:number;children:ReactNode}){
 if(!show||!profile)return <>{children}</>
 const es=lang==='es',t=(a:string,b:string)=>es?a:b
 const name=profile.name.trim()||t('Tu cuenta','Your account'),initials=name.split(/\s+/).slice(0,2).map(word=>Array.from(word)[0]).join('').toLocaleUpperCase()
 const stats:[string,string,number][]=[['siguiendo',t('Siguiendo','Following'),profile.following.length],['favoritos',t('Guardados','Saved'),profile.favorites.length+(profile.savedPromotions?.length||0)],['me-gusta',t('Me gusta','Likes'),(profile.likedPromotions?.length||0)+(profile.likedItems?.length||0)]]
 const place=view==='citas'||view==='pedidos'?'actividad':view
 const menu:[string,LucideIcon,string,number?][]=[['mi-perfil',UserRound,t('Mi cuenta','My account')],['actividad',CalendarDays,t('Citas y pedidos','Bookings and orders')],['puntos',Gift,t('Mis puntos','My points')],['resenas',Star,t('Mis reseñas','My reviews')],['mensajes',MessageCircle,t('Mensajes','Messages'),unread],['perfil',Pencil,t('Editar cuenta','Edit account')],['publicidad',Megaphone,t('Publicidad','Advertising')]]
 return <div className="mc-profile mac-layout" data-overview={home||undefined}>
  <div className="mc-profile-summary"><section className="mac-card mac-identity" aria-label={name}><CalleFranja/>
   <div className="mac-who"><span className="mac-avatar" aria-hidden="true">{profile.photo?<img src={profile.photo} alt=""/>:initials}</span><div><h2>{name}</h2>{profile.municipality&&<p><MapPin size={15} aria-hidden="true"/>{profile.municipality}, PR</p>}</div>
    <a className="mac-edit" href="#perfil" aria-label={t('Editar cuenta','Edit account')}><Pencil size={17} aria-hidden="true"/>{t('Editar','Edit')}</a></div>
   <div className="mac-stats">{stats.map(([key,label,value])=><a key={key} href={'#'+key} aria-current={view===key?'page':undefined}><b>{value}</b>{label}</a>)}</div></section>
   <nav className="mac-card mac-menu" aria-label={t('Menú de tu cuenta','Your account menu')}>{menu.map(([key,Icon,label,badge])=><a key={key} href={'#'+key} aria-current={place===key?'page':undefined}><Icon size={21} aria-hidden="true"/>{label}{badge?<b>{badge>99?'99+':badge}</b>:null}</a>)}</nav></div>
  <div className="mc-profile-settings">{children}</div>
 </div>
}
export function AccountHome({lang,pendingReviews,points,...data}:{lang:Lang;pendingReviews:number|null;points:Points[]|null}&CustomerActivity){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,receipt=useReceipt(lang),{activity}=data
 const [scan,setScan]=useState(false)
 const next=activity?.upcoming.slice(0,2)||[],count=(kind:Entry['kind'])=>activity?.upcoming.filter(entry=>entry.kind===kind).length||0
 const bookings=count('booking'),orders=count('order')
 const tiles:[string,LucideIcon,string,string][]=[
  ['citas',CalendarDays,t('Mis citas','My bookings'),!activity?'':bookings?`${bookings} ${bookings===1?t('próxima','upcoming'):t('próximas','upcoming')}`:t('Ninguna próxima','None coming up')],
  ['pedidos',ShoppingBag,t('Mis pedidos','My orders'),!activity?'':orders?`${orders} ${t('en curso','in progress')}`:t('Ninguno en curso','None in progress')],
  ['puntos',Gift,t('Mis puntos','My points'),!points?'':points.length?`${t('En','At')} ${points.length} ${points.length===1?t('negocio','business'):t('negocios','businesses')}`:t('Aún sin puntos','No points yet')],
  ['resenas',Star,t('Mis reseñas','My reviews'),pendingReviews===null?'':pendingReviews?`${pendingReviews} ${t('por escribir','to write')}`:t('Al día','All done')]]
 return <>
  {receipt.view}
  <button type="button" className="mac-orange scan-open" aria-haspopup="dialog" onClick={()=>setScan(true)}><ScanLine size={24} aria-hidden="true"/>{t('Escanear y pagar','Scan and pay')}</button>
  {scan&&<Suspense fallback={null}><ScanToPay lang={lang} onClose={()=>setScan(false)}/></Suspense>}
  {(data.failed||!activity||next.length>0)&&<section aria-label={t('Lo próximo','Coming up')}><h2 className="mac-title">{t('Lo próximo','Coming up')}{activity&&activity.upcoming.length>1&&<a href="#actividad">{t('Ver todo','View all')} <ChevronRight size={17} aria-hidden="true"/></a>}</h2>
   {data.failed?<Failed es={es} again={data.reload}/>:!activity?<Loading es={es}/>:<div className="mac-next">{next.map(entry=><EntryCard key={entry.id} entry={entry} lang={lang} home onReceipt={receipt.open}/>)}</div>}</section>}
  <h2 className="mac-title">{t('Mi actividad','My activity')}</h2>
  <nav className="mac-tiles" aria-label={t('Mi actividad','My activity')}>{tiles.map(([key,Icon,label,note])=><a key={key} className="mac-card" href={'#'+key}><Icon size={24} aria-hidden="true"/><b>{label}</b><small>{note||'\u00a0'}</small></a>)}</nav>
 </>
}
/** Purchases still waiting for a review. */
export function usePendingReviews(enabled:boolean){
 const [pending,setPending]=useState<number|null>(null)
 useEffect(()=>{if(!enabled)return;const controller=new AbortController();marketplaceRequest('reviews?scope=experiences',undefined,controller.signal).then(r=>{if(!controller.signal.aborted)setPending((r.experiences||[]).filter((row:{review:unknown})=>!row.review).length)}).catch(()=>{});return()=>controller.abort()},[enabled])
 return pending
}

type Changes={name?:string;phone?:string;municipality?:string;photo?:File|null}
/** One line of the account. Saving sends only what this line holds and closes it when the server has it. */
function Field({es,title,icon,value,busy,error,save,children,shown}:{es:boolean;title:string;icon:LucideIcon;value:string;shown?:string;busy:boolean;error:string;save:(value:string)=>Promise<boolean>;children:(value:string,change:(value:string)=>void)=>ReactNode}){
 const [draft,setDraft]=useState(value),[tried,setTried]=useState(false)
 useEffect(()=>setDraft(value),[value])
 async function submit(event:FormEvent<HTMLFormElement>){event.preventDefault();const dialog=event.currentTarget.closest('dialog');setTried(true);if(await save(draft)){dialog?.close();confirmAction('profile',es)}}
 return <AccountPanel title={title} icon={icon} caption={<small>{shown||value||(es?'Sin añadir':'Not added')}</small>} locked={busy} onClose={()=>{setDraft(value);setTried(false)}}>
  <form className="mk-auth-form" onSubmit={event=>void submit(event)}><label>{title}{children(draft,setDraft)}</label>{tried&&error&&<p role="alert">{error}</p>}<button disabled={busy}>{busy?'…':es?'Guardar':'Save'}</button></form>
 </AccountPanel>
}
export function EditAccount({lang,setLang,profile,busy,error,save,onAlerts,security,privacy,signOut}:{lang:Lang;setLang:(lang:Lang)=>void;profile:ConsumerProfile;busy:boolean;error:string;save:(changes:Changes)=>Promise<boolean>;onAlerts:()=>void;security:ReactNode;privacy:ReactNode;signOut:ReactNode}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,shared={es,busy,error}
 const [photo,setPhoto]=useState<File|null|undefined>()
 async function change(next:File|null|undefined){setPhoto(next);if(await save({photo:next??null}))confirmAction('profile',es);setPhoto(undefined)}
 return <section id="perfil" className="mac-settings">
  <div className="mac-card mac-photo"><ConsumerPhotoField name={profile.name} lang={lang} saved={profile.photo} draft={photo} disabled={busy} onChange={next=>void change(next)}/></div>
  <div className="mac-card mac-rows">
   <Field {...shared} title={t('Nombre','Name')} icon={UserRound} value={profile.name} save={name=>save({name})}>{(value,set)=><input value={value} maxLength={100} autoComplete="name" onChange={e=>set(e.target.value)} required/>}</Field>
   <Field {...shared} title={t('Teléfono','Phone')} icon={Phone} value={profile.phone||''} shown={profile.phone?t('Añadido','Added'):''} save={phone=>save({phone})}>{(value,set)=><input type="tel" name="phone" autoComplete="tel" inputMode="tel" maxLength={30} value={value} onChange={e=>set(e.target.value)}/>}</Field>
   <Field {...shared} title={t('Municipio','Municipality')} icon={MapPin} value={profile.municipality} save={municipality=>save({municipality})}>{(value,set)=><select value={value} onChange={e=>set(e.target.value)}><option value="">{t('Sin seleccionar','Not selected')}</option>{municipalities.map(m=><option key={m}>{m}</option>)}</select>}</Field>
  </div>
  <div className="mac-card mac-rows">
   <button type="button" className="cc-row" aria-haspopup="dialog" onClick={onAlerts}><Bell/><span>{t('Avisos','Alerts')}<small>{t('Mensajes y reseñas','Messages and reviews')}</small></span><ChevronRight/></button>
   <button type="button" className="cc-row" onClick={()=>setLang(es?'en':'es')}><Languages/><span>{t('Idioma','Language')}<small>{es?'Español · Switch to English':'English · Cambiar a español'}</small></span><ChevronRight/></button>
   {security}{privacy}
  </div>
  <div className="mac-card mac-rows"><a className="cc-row" href="#publicidad"><Megaphone/><span>{t('Anunciar en el Marketplace','Advertise on the Marketplace')}<small>{t('Crear anuncios y ver resultados','Create ads and see results')}</small></span><ArrowUpRight/></a></div>
  {signOut}
 </section>
}
