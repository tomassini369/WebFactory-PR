import {useMemo,useRef,useState} from 'react'
import {cardRefundLeft,manualRefundLeft} from '../shared/refunds.mjs'
import type {KitchenWork} from '../shared/kitchen-stations.mjs'
import type {ConfirmedLocation} from '../shared/storefront-fulfillment.mjs'
import {BookingBalanceReview} from './BookingBalanceReview'
import DirectionsSheet from './DirectionsSheet'
import {PortalPanel} from './PortalPanel'
import {RecordFilters,recordLabel,useRecordFilters} from './RecordFilters'
import {Cell,RecordRow,RecordRows} from './RecordRows'
import {Avatar,Badge,Facts,RecordSheet,type Tone} from './RecordSheet'
import {usePractice} from './training/practice-context'

type Language='es'|'en'
export type Transaction={tableNumber?:number;cashCents?:number;athCents?:number;manualCents?:number;splitMethod?:string;couponCode?:string;bookingDiscountCents?:number;kitchenWork?:KitchenWork;fulfillment?:{method:string;status:string;locationName?:string;address?:string;destination?:{street:string;unit?:string;urbanization?:string;municipality:string;postalCode:string};trackingUrl?:string;location?:ConfirmedLocation};canCancelStorefrontCheckout?:boolean;bookingBalance?:{known:boolean;total:number|null;paid:number|null;due:number|null};checkedInAt?:string;balancePaymentStatus?:string;balanceAttempt?:{attempt:string};balanceReconciliation?:{state:string;reason?:string};transactionId:string;bookingCode?:string;kind:'order'|'booking';source?:string;paymentProvider?:string;paymentMethod?:string;athReferenceNumber?:string;athFulfillmentNeedsReview?:boolean;commerceEmailNeedsReview?:boolean;posRecoveryNeeded?:boolean;inventoryNeedsReview?:boolean;inventoryRestockNeedsReview?:boolean;customer:{name:string;email:string;phone:string};items:Array<{name:string;quantity:number;unitAmount:number}>;amountTotal:number;refundedAmount?:number;manualRefunds?:{cash?:number;ath?:number};refundHistory?:{athConfirmed?:boolean}[];paymentStatus:string;status:string;createdAt:string;paidAt?:string;start?:string;googleEventId?:string;calendarSyncStatus?:string;customerCalendarInviteStatus?:string;customerCalendarInviteEmail?:string;confirmationEmailRequested?:boolean;customerEmailSent?:boolean;customerEmailDeliveryStatus?:string;customerEmailDeliveryStatusReason?:string;businessEmailSent?:boolean;businessEmailDeliveryStatus?:string;calendarCancellationPending?:boolean;employeeId?:string;queueNumber?:string;kitchenStatus?:string;locationName?:string;locationId?:string}
type Send=(record:Transaction,action:string,trackingUrl?:string)=>void
type Action={id:string;label:string;run:()=>void;disabled?:boolean}
type Order='recent'|'date'|'amount'

const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format((Number(cents)||0)/100)
const GOOD=['confirmed','completed','fulfilled'],BAD=['cancelled','canceled','failed','payment_failed','payment_review_required','expired','no_show']
const tone=(status:string):Tone=>GOOD.includes(status)?'good':BAD.includes(status)?'bad':'wait'
const itemsText=(record:Transaction)=>(record.items||[]).map(item=>item.quantity>1?`${item.quantity} × ${item.name}`:item.name).join(', ')
const methods:Record<string,[string,string]>={pickup:['Recogido','Pickup'],shipping:['Envío por correo','Shipping'],delivery:['Entrega directa','Direct delivery'],onsite:['A domicilio','On-site']}

/** Where a pickup, shipment or delivery is, and the step that can be recorded now. */
function deliveryStep(record:Transaction):{current:string;next:string}{
 const f=record.fulfillment;if(!f||f.method==='onsite')return {current:'',next:''}
 const queued=f.method==='pickup'&&Boolean(record.queueNumber),current=queued?record.kitchenStatus||'received':f.status
 const next=current==='received'?'preparing':current==='preparing'?(f.method==='shipping'?'shipped':f.method==='delivery'?'out_for_delivery':'ready'):['ready','out_for_delivery'].includes(current)?'completed':''
 const open=!queued&&['paid','paid_in_person'].includes(record.paymentStatus)&&['confirmed','completed'].includes(record.status)&&!record.inventoryNeedsReview&&!record.inventoryRestockNeedsReview
 return {current,next:open?next:''}
}
const stepLabels:Record<string,[string,string]>={preparing:['Empezar a preparar','Start preparing'],ready:['Marcar listo','Mark ready'],shipped:['Registrar envío','Record shipment'],out_for_delivery:['Salió a entregar','Out for delivery'],completed:['Marcar entregado','Mark delivered']}
function FulfillmentOrderDetails({record,es,busy,onAction}:{record:Transaction;es:boolean;busy:boolean;onAction:(r:Transaction,a:string,trackingUrl?:string)=>void}){
 const f=record.fulfillment;const [trackingUrl,setTrackingUrl]=useState(f?.trackingUrl||'');
 if(!f)return null;
 const address=[f.destination?.street,f.destination?.unit,f.destination?.urbanization,f.destination?.municipality,f.destination?.postalCode,'PR'].filter(Boolean).join(', ')
 const directions=f.location&&<><DirectionsSheet lang={es?'es':'en'} name={es?'Ubicación confirmada':'Confirmed location'} address={address} point={f.location.point}/>{f.location.instructions&&<small>{es?'Instrucciones: ':'Instructions: '}{f.location.instructions}</small>}</>
 if(f.method==='onsite')return <section><strong>{es?'Servicio a domicilio':'On-site service'}</strong><small>{[f.destination?.street,f.destination?.unit,f.destination?.urbanization,f.destination?.municipality,f.destination?.postalCode,'PR'].filter(Boolean).join(', ')}</small>{directions}</section>;
 const labels:Record<string,string>={received:es?'Recibido':'Received',preparing:es?'En preparación':'Preparing',ready:es?'Listo para recoger':'Ready for pickup',shipped:es?'Enviado':'Shipped',out_for_delivery:es?'En ruta':'Out for delivery',completed:es?'Completado':'Completed'};
 const {current,next}=deliveryStep(record),active=Boolean(next);
 return <section><strong>{f.method==='pickup'?(es?'Recogido':'Pickup'):f.method==='shipping'?(es?'Envío por correo':'Shipping'):(es?'Entrega directa':'Direct delivery')} · {labels[current]||current}</strong>{f.method==='pickup'?<small>{f.locationName} · {f.address}</small>:<small>{[f.destination?.street,f.destination?.unit,f.destination?.urbanization,f.destination?.municipality,f.destination?.postalCode,'PR'].filter(Boolean).join(', ')}</small>}{f.method==='delivery'&&directions}{f.trackingUrl&&<a href={f.trackingUrl} target="_blank" rel="noopener noreferrer">{es?'Ver rastreo':'Track shipment'}</a>}{active&&<>{next==='shipped'&&<label>{es?'Enlace de rastreo HTTPS':'HTTPS tracking link'}<input type="url" value={trackingUrl} onChange={event=>setTrackingUrl(event.target.value)} placeholder="https://" maxLength={2000}/></label>}<button type="button" disabled={busy||(next==='shipped'&&!trackingUrl.startsWith('https://'))} onClick={()=>onAction(record,'fulfillment_status:'+next,next==='shipped'?trackingUrl:undefined)}>{stepLabels[next][es?0:1]}</button></>}</section>
}

function actionsFor(record:Transaction,{es,busy,practice,googleConnected,employees,send}:{es:boolean;busy:boolean;practice:boolean;googleConnected:boolean;employees:Array<{id:string;calendarId?:string}>;send:(action:string)=>void}){
  const booking=record.kind==='booking',held=['confirmed','completed'].includes(record.status),next:Action[]=[],more:Action[]=[],careful:Action[]=[]
  const add=(list:Action[],when:unknown,id:string,label:string,disabled=busy,run=()=>send(id))=>{if(when)list.push({id,label,run,disabled})}
  add(next,!booking&&record.source==='pos'&&(record.status==='processing'||record.posRecoveryNeeded),'recover_pos',es?'Revisar y recuperar venta POS':'Review and recover POS sale')
  add(next,!booking&&record.paymentProvider==='ath_movil'&&record.athFulfillmentNeedsReview,'recover_ath',es?'Verificar y recuperar pago ATH':'Verify and recover ATH payment')
  add(next,record.paymentStatus==='partial'&&typeof record.manualCents==='number','mark_paid',`${es?'Confirmar saldo':'Confirm balance'} · ${money(record.manualCents||0)} · ${record.splitMethod==='cash'?(es?'Efectivo':'Cash'):'ATH Móvil'}`)
  add(next,!record.balanceAttempt&&record.paymentStatus==='due'&&(booking||record.source==='in_person_order')&&!['cancelled','failed','refunded'].includes(record.status),'mark_paid',es?'Marcar pagado':'Mark paid')
  add(next,record.source==='in_person_order'&&record.paymentStatus==='paid_in_person'&&record.status==='processing','mark_paid',es?'Recuperar registros de pago':'Recover payment records')
  add(next,!record.inventoryNeedsReview&&record.status!=='processing'&&(['paid','paid_in_person'].includes(record.paymentStatus)||record.balancePaymentStatus==='paid')&&!['completed','refunded','cancelled'].includes(record.status),'complete',es?'Completar':'Complete')
  add(more,booking&&(held||record.status==='cancelled'),'preview_confirmation',es?'Ver confirmación':'Preview confirmation')
  add(more,booking&&held&&record.customerCalendarInviteStatus!=='sent'&&record.customer?.email&&record.start&&Date.parse(record.start)>Date.now()&&googleConnected,'invite_customer',es?'Invitar al calendario del cliente':'Invite customer to calendar',busy,()=>{if(confirm(es?`¿Enviar invitación de calendario a ${record.customer.email}?`:`Send a calendar invitation to ${record.customer.email}?`))send('invite_customer')})
  add(more,booking&&held&&!record.googleEventId&&googleConnected&&employees.find(row=>row.id===record.employeeId)?.calendarId,'sync_calendar',es?'Sincronizar Google Calendar':'Sync Google Calendar')
  add(careful,cardRefundLeft(record)>0,'refund',record.refundedAmount?(es?'Reembolsar restante':'Refund remaining'):(es?'Reembolsar':'Refund'))
  add(careful,!practice&&manualRefundLeft(record)>0&&record.status!=='processing'&&!record.athFulfillmentNeedsReview,'record_refund',es?'Registrar reembolso':'Record refund')
  add(careful,!booking&&record.canCancelStorefrontCheckout,'cancel_storefront_checkout',es?'Cancelar pago en línea pendiente':'Cancel pending online payment')
  add(careful,record.source==='in_person_order'&&record.paymentStatus==='due','cancel_in_person',es?'Cancelar orden sin cobrar':'Cancel unpaid order')
  add(careful,booking&&!['cancelled','completed'].includes(record.status),'cancel',es?'Cancelar':'Cancel',busy||Boolean(record.balanceAttempt&&record.balancePaymentStatus!=='paid'))
  return {next,more,careful}
}
/** What someone has to look at. It stays on the list, never only inside the panel. */
function warningsFor(record:Transaction,es:boolean){
  const list:string[]=[],add=(when:unknown,sp:string,en:string)=>{if(when)list.push(es?sp:en)}
  add(record.kind==='order'&&record.paymentStatus==='due'&&record.source!=='in_person_order','Orden anterior sin reserva verificable. Concilia el inventario antes de registrar el pago.','Older order without a verifiable reservation. Reconcile inventory before recording payment.')
  add(record.status==='payment_failed','Pago diferido fallido. Crea una nueva compra para intentar pagar de nuevo.','Delayed payment failed. Start a new purchase to try payment again.')
  add(record.status==='payment_review_required','Stripe reportó un pago después del fallo. Concilia el pago y el inventario antes de entregar.','Stripe reported payment after failure. Reconcile payment and stock before fulfillment.')
  add(record.inventoryNeedsReview||record.inventoryRestockNeedsReview,'Revisar inventario antes de entregar o reponer unidades.','Review inventory before fulfillment or restocking.')
  add(record.commerceEmailNeedsReview,'Revisar entrega de correos; no se reenviaron durante la recuperación.','Review email delivery; recovery did not resend messages.')
  add(record.athFulfillmentNeedsReview,'Pago verificado · Revisar procesamiento','Payment verified · Review fulfillment')
  add(record.calendarCancellationPending,'Cancelación de Google Calendar pendiente','Google Calendar cancellation pending')
  return list
}
function emailWarning(record:Transaction,es:boolean){
  if(record.kind!=='booking'||!record.confirmationEmailRequested||!['confirmed','completed'].includes(record.status)||record.customerEmailSent)return ''
  const reason=record.customerEmailDeliveryStatusReason
  if(reason==='gmail_api_disabled')return es?'Confirmación NO enviada: Gmail API está deshabilitada en el proyecto de Google. El administrador de la integración debe habilitarla. La conexión de Calendar permanece activa.':'Confirmation NOT sent: Gmail API is disabled in the Google project. The integration administrator must enable it. Calendar remains connected.'
  if(reason==='workspace_policy')return es?'Confirmación NO enviada: una política de Google Workspace bloqueó el envío. Consulta al administrador de tu cuenta de Google.':'Confirmation NOT sent: a Google Workspace policy blocked sending. Contact your Google account administrator.'
  if(reason==='rate_limited')return es?'Confirmación pendiente: Gmail alcanzó un límite de envío. WebFactory volverá a intentarlo.':'Confirmation pending: Gmail reached a sending limit. WebFactory will retry.'
  if(record.customerEmailDeliveryStatus==='action_required')return es?'Confirmación del cliente NO enviada. Revisa la conexión/autorización de correo del negocio en Conexiones.':'Customer confirmation NOT sent. Review the business email connection/authorization under Connected apps.'
  return es?'Confirmación por email pendiente de entrega. WebFactory intentará reenviarla; verifica tu correo conectado.':'Email confirmation pending delivery. WebFactory will retry; check your connected business mailbox.'
}
const paymentText=(record:Transaction,es:boolean)=>(record.paymentProvider==='ath_movil'?'ATH Móvil · ':record.paymentMethod==='manual_ath'?'ATH Móvil (manual) · ':'')+recordLabel(record.paymentStatus,es)

export function TransactionPanel({records,kind,lang,onAction,busy,timeZone='America/Puerto_Rico',googleConnected=false,employees=[],canReconcileBalance=false,initialStatus='',recordId=''}:{recordId?:string;initialStatus?:string;records:Transaction[];kind:'order'|'booking';lang:Language;onAction:Send;busy:boolean;timeZone?:string;googleConnected?:boolean;employees?:Array<{id:string;name?:string;calendarId?:string}>;canReconcileBalance?:boolean}){
  const es=lang==='es',practice=usePractice(),booking=kind==='booking'
  const [order,setOrder]=useState<Order>('recent'),[openId,setOpenId]=useState(''),sheet=useRef<HTMLDialogElement>(null)
  const ordered=useMemo(()=>records.filter(x=>x.kind===kind).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)),[records,kind])
  const filters=useRecordFilters(ordered,initialStatus)
  const rows=useMemo(()=>order==='recent'?filters.matches:[...filters.matches].sort(order==='amount'
    ? (a,b)=>b.amountTotal-a.amountTotal
    : (a,b)=>(Date.parse(b.start||'')||0)-(Date.parse(a.start||'')||0)),[filters.matches,order])
  const date=(value?:string)=>value&&Number.isFinite(Date.parse(value))?new Date(value).toLocaleString(es?'es-PR':'en-US',{timeZone,dateStyle:'medium',timeStyle:'short'}):'—'
  const nameOf=(record:Transaction)=>record.customer?.name||record.customer?.email||record.transactionId
  const act=(record:Transaction)=>actionsFor(record,{es,busy,practice:Boolean(practice),googleConnected,employees,send:action=>{sheet.current?.close();onAction(record,action)}})
  const open=ordered.find(record=>record.transactionId===openId)
  const columns=[es?'Cliente':'Customer',booking?(es?'Cita':'Appointment'):(es?'Fecha':'Date'),es?'Estado':'Status',es?'Total y pago':'Total and payment',es?'Acciones':'Actions']
  return <PortalPanel className="ca-panel"><header><h2>{booking?(es?'Reservaciones':'Bookings'):(es?'Órdenes':'Orders')}</h2><p>{booking?(es?'Administra citas, pagos y cancelaciones por separado.':'Manage appointments, payments and cancellations separately.'):(es?'Ventas online, links de pago y ventas POS aparecen aquí.':'Online sales, payment links and POS sales appear here.')}</p></header>
  <RecordFilters filters={filters} es={es} scope={kind}>
    <label>{es?'Ordenar por':'Sort by'}<select value={order} onChange={event=>setOrder(event.target.value as Order)}>
      <option value="recent">{es?'Más recientes':'Most recent'}</option>{booking&&<option value="date">{es?'Fecha de la cita':'Appointment date'}</option>}<option value="amount">{es?'Mayor total':'Highest total'}</option>
    </select></label>
  </RecordFilters>
  <RecordRows className="ca-transactions" columns={columns} layout="record" lang={lang} reveal={rows.findIndex(row=>row.transactionId===recordId)}
    empty={filters.active?(es?'Ningún registro coincide con los filtros.':'No records match the filters.'):(es?'No hay registros todavía.':'No records yet.')}>
    {rows.map(record=>{
      const {next}=act(record),step=deliveryStep(record).next
      // Shipping asks for the tracking link, so that step opens the panel.
      const primary:Action|undefined=step?{id:step,label:stepLabels[step][es?0:1],disabled:busy,run:()=>step==='shipped'?setOpenId(record.transactionId):onAction(record,'fulfillment_status:'+step)}:next[0],warnings=warningsFor(record,es),email=emailWarning(record,es),name=nameOf(record),when=booking?record.start:record.createdAt
      return <RecordRow key={record.transactionId} id={record.transactionId} notes={<>
          {warnings.map(text=><small role="status" key={text}>{text}</small>)}
          {email&&<small role="alert" className="ca-warning">{email}</small>}
          {booking&&<BookingBalanceReview record={record} es={es} canManage={canReconcileBalance} busy={busy} onAction={action=>onAction(record,action)}/>}
        </>}>
        <Cell area="name"><Avatar name={name}/><div><strong>{name}</strong><small>{[record.bookingCode,itemsText(record)].filter(Boolean).join(' · ')||record.transactionId}</small></div></Cell>
        <Cell area="when">{when&&<time dateTime={when}>{date(when)}</time>}</Cell>
        <Cell area="state"><Badge tone={tone(record.status)}>{recordLabel(record.status,es)}</Badge>{record.fulfillment&&<small>{methods[record.fulfillment.method]?.[es?0:1]||record.fulfillment.method}</small>}</Cell>
        <Cell area="value"><strong>{money(record.amountTotal)}</strong><small data-attention={['due','partial','failed','payment_failed'].includes(record.paymentStatus)&&!BAD.includes(record.status)||undefined}>{paymentText(record,es)}</small>
          {Number(record.refundedAmount)>0&&<small>{es?'Reembolsado':'Refunded'}: {money(Number(record.refundedAmount))}</small>}
          {booking&&record.bookingBalance?.known&&Number(record.bookingBalance.due)>0&&<small>{es?'Saldo pendiente: ':'Balance due: '}{money(record.bookingBalance.due||0)}</small>}</Cell>
        <Cell area="actions"><nav aria-label={`${es?'Acciones de':'Actions for'} ${name}`}>{primary&&<button type="button" className="wf-row-main" disabled={primary.disabled} onClick={primary.run}>{primary.label}</button>}
          <button type="button" aria-haspopup="dialog" aria-label={`${es?'Gestionar':'Manage'} ${name}`} onClick={()=>setOpenId(record.transactionId)}>{es?'Gestionar':'Manage'}</button></nav></Cell>
      </RecordRow>})}
  </RecordRows>
  {open&&<TransactionSheet key={open.transactionId} sheet={sheet} record={open} lang={lang} title={nameOf(open)} actions={act(open)} date={date} onClose={()=>setOpenId('')}
    calendar={booking&&['confirmed','completed'].includes(open.status)?open.googleEventId?(es?'Sincronizado':'Synced'):!googleConnected?(es?'Conecta tu cuenta en Conexiones':'Connect your account in Connected apps'):!employees.find(row=>row.id===open.employeeId)?.calendarId?(es?'Asigna un calendario al empleado en Conexiones':'Assign a calendar to the employee in Connected apps'):(es?'Pendiente de sincronizar':'Pending sync'):''}
    employee={employees.find(row=>row.id===open.employeeId)?.name||''} busy={busy} onAction={(record,action,trackingUrl)=>{sheet.current?.close();onAction(record,action,trackingUrl)}}/>}
  </PortalPanel>
}

function TransactionSheet({sheet,record,lang,title,actions,date,calendar,employee,busy,onAction,onClose}:{sheet:React.RefObject<HTMLDialogElement|null>;record:Transaction;lang:Language;title:string;actions:ReturnType<typeof actionsFor>;date:(value?:string)=>string;calendar:string;employee:string;busy:boolean;onAction:Send;onClose:()=>void}){
  const t=(es:string,en:string)=>lang==='es'?es:en,es=lang==='es',booking=record.kind==='booking'
  const facts=(rows:Array<[string,string|false|undefined|null]>)=>rows.filter((row):row is [string,string]=>Boolean(row[1]))
  const button=(action:Action,className='')=><button type="button" key={action.id} data-action={action.id} className={className} disabled={action.disabled} onClick={action.run}>{action.label}</button>
  const tools=[...actions.next,...actions.more],warnings=[...warningsFor(record,es),emailWarning(record,es)].filter(Boolean)
  return <RecordSheet sheet={sheet} title={title} name={title} subtitle={[record.customer?.email,record.customer?.phone].filter(Boolean).filter(text=>text!==title).join(' · ')} lang={lang} onClose={onClose} badge={<Badge tone={tone(record.status)}>{recordLabel(record.status,es)}</Badge>}>
    {warnings.map(text=><p className="wf-rs-note" key={text}>{text}</p>)}
    {tools.length>0&&<section className="wf-rs-tools" aria-label={t('Acciones','Actions')}>{tools.map((action,i)=>button(action,i===0&&actions.next.length?'wf-rs-main':''))}</section>}
    {record.fulfillment&&<div className="wf-rs-extra"><FulfillmentOrderDetails record={record} es={es} busy={busy} onAction={onAction}/></div>}
    {record.items?.length>0&&<Facts title={booking?t('Servicio','Service'):t('Artículos','Items')} rows={record.items.map((item,i)=>[`${item.quantity} × ${item.name}${record.items.findIndex(row=>row.name===item.name)<i?` (${i+1})`:''}`,money(item.quantity*item.unitAmount)])}/>}
    <Facts title={t('Pago','Payment')} rows={facts([
      [t('Total','Total'),money(record.amountTotal)],[t('Estado','Status'),paymentText(record,es)],
      [`${t('Cupón','Coupon')} ${record.couponCode||''}`,booking&&Number(record.bookingDiscountCents)>0&&'−'+money(Number(record.bookingDiscountCents))],
      [t('Efectivo','Cash'),typeof record.cashCents==='number'&&typeof record.athCents==='number'&&money(record.cashCents)],
      ['ATH Móvil',typeof record.cashCents==='number'&&typeof record.athCents==='number'&&money(record.athCents)],
      [t('Saldo pendiente','Balance due'),booking&&record.bookingBalance?.known&&money(record.bookingBalance.due||0)],
      [t('Reembolsado','Refunded'),Number(record.refundedAmount)>0&&money(Number(record.refundedAmount))+(record.refundHistory?.some(entry=>entry.athConfirmed===false)?t(' · ATH Móvil no lo mostraba al registrarlo',' · ATH Móvil did not show it when recorded'):'')],
      [t('Referencia ATH','ATH reference'),record.athReferenceNumber]])}/>
    <Facts title={booking?t('Cita','Appointment'):t('Orden','Order')} rows={facts([
      [t('Código','Code'),record.bookingCode||record.transactionId],[t('Fecha de la cita','Appointment date'),booking&&record.start&&date(record.start)],
      [t('Con','With'),booking&&employee],[t('Sucursal','Location'),record.locationName],[t('Mesa','Table'),record.tableNumber?String(record.tableNumber):''],[t('Turno','Queue number'),record.queueNumber],[t('Creada','Created'),date(record.createdAt)],
      [t('Llegada registrada','Arrival recorded'),booking&&record.checkedInAt&&date(record.checkedInAt)],['Google Calendar',calendar],
      [t('Invitación al cliente','Customer invitation'),booking&&record.customerCalendarInviteStatus&&(record.customerCalendarInviteStatus==='sent'?t('Enviada · Puede requerir aceptación','Sent · Acceptance may be required'):t('Pendiente','Pending'))]])}/>
    {actions.careful.length>0&&<section className="wf-rs-danger"><h3>{t('Reembolsos y cancelaciones','Refunds and cancellations')}</h3>{record.paymentProvider==='ath_movil'&&<p>{t('El reembolso se envía desde ATH Business y se registra aquí.','Send the refund from ATH Business and record it here.')}</p>}<div className="wf-rs-tools">{actions.careful.map(action=>button(action))}</div></section>}
  </RecordSheet>
}
