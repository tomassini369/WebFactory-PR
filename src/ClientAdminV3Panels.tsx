import KitchenRoutingEditor,{type KitchenProduct} from './KitchenRoutingEditor'
import {kitchenDay,stations,type KitchenWork,type KitchenRouting,type KitchenEdit} from '../shared/kitchen-stations.mjs'
import './kitchen-stations.css'
import {RecordFilters,recordLabel,useRecordFilters} from './RecordFilters'
import DirectionsSheet from './DirectionsSheet'
import type {ConfirmedLocation} from '../shared/storefront-fulfillment.mjs'
import {confirmAction} from './confirmation'
import {useV3Records,V3RecordsControls} from './useV3Records'
import {usePractice} from './training/practice-context'
import {useWorkspaceApi, useWorkspaceFetch} from './training/workspace-services'
import ReceiptPaper, { type ReceiptColors, type ReceiptRecord } from './ReceiptPaper'
import CopyButton from './CopyButton'
import {BookingBalanceReview} from './BookingBalanceReview'
import { useUnsavedChanges } from './interaction-state'
import ReviewDeliveryStatus from './ReviewDeliveryStatus'
import InventoryHealthStatus from './InventoryHealthStatus'
import { AthConnection } from './AthConnection'
import { StripeConnection } from './StripeConnection'
import { PortalPanel } from './PortalPanel'
import './public-site-link.css'
import { useEffect, useMemo, useRef, useState } from 'react'
import {publicSiteSlugMessage,validatePublicSiteSlug} from '../netlify/lib/client-site-slug.mjs'
import { withAuthRetry } from './auth-retry'

type Language='es'|'en'
type Transaction={kitchenWork?:KitchenWork;fulfillment?:{method:string;status:string;locationName?:string;address?:string;destination?:{street:string;unit?:string;urbanization?:string;municipality:string;postalCode:string};trackingUrl?:string;location?:ConfirmedLocation};canCancelStorefrontCheckout?:boolean;bookingBalance?:{known:boolean;total:number|null;paid:number|null;due:number|null};checkedInAt?:string;balancePaymentStatus?:string;balanceAttempt?:{attempt:string};balanceReconciliation?:{state:string;reason?:string};transactionId:string;bookingCode?:string;kind:'order'|'booking';source?:string;paymentProvider?:string;paymentMethod?:string;athReferenceNumber?:string;athFulfillmentNeedsReview?:boolean;commerceEmailNeedsReview?:boolean;posRecoveryNeeded?:boolean;inventoryNeedsReview?:boolean;inventoryRestockNeedsReview?:boolean;customer:{name:string;email:string;phone:string};items:Array<{name:string;quantity:number;unitAmount:number}>;amountTotal:number;refundedAmount?:number;paymentStatus:string;status:string;createdAt:string;paidAt?:string;start?:string;googleEventId?:string;calendarSyncStatus?:string;customerCalendarInviteStatus?:string;customerCalendarInviteEmail?:string;confirmationEmailRequested?:boolean;customerEmailSent?:boolean;customerEmailDeliveryStatus?:string;customerEmailDeliveryStatusReason?:string;businessEmailSent?:boolean;businessEmailDeliveryStatus?:string;calendarCancellationPending?:boolean;employeeId?:string;queueNumber?:string;kitchenStatus?:string;locationName?:string;locationId?:string}
type Customer={identityKey?:string;customerId:string;name:string;email:string;phone:string;tags:string[];notes:string;totalSpent:number;orderCount:number;bookingCount:number;lastActivityAt:string}
type PaymentLink={paymentLinkId:string;token:string;title:string;description:string;amount:number;active:boolean;expiresAt?:string;createdAt:string}
type Receipt=ReceiptRecord
type TaxConfig={enabled:boolean;stateRate:number;municipalRate:number;pricesIncludeTax:boolean;defaultTaxable:boolean}
type Payout={id:string;amount:number;currency:string;status:string;arrivalDate:string;createdAt:string;method:string;type:string}

const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format((Number(cents)||0)/100)

function FulfillmentOrderDetails({record,es,busy,onAction}:{record:Transaction;es:boolean;busy:boolean;onAction:(r:Transaction,a:string,trackingUrl?:string)=>void}){
 const f=record.fulfillment;const [trackingUrl,setTrackingUrl]=useState(f?.trackingUrl||'');
 if(!f)return null;
 const address=[f.destination?.street,f.destination?.unit,f.destination?.urbanization,f.destination?.municipality,f.destination?.postalCode,'PR'].filter(Boolean).join(', ')
 const directions=f.location&&<><DirectionsSheet lang={es?'es':'en'} name={es?'Ubicación confirmada':'Confirmed location'} address={address} point={f.location.point}/>{f.location.instructions&&<small>{es?'Instrucciones: ':'Instructions: '}{f.location.instructions}</small>}</>
 if(f.method==='onsite')return <section><strong>{es?'Servicio a domicilio':'On-site service'}</strong><small>{[f.destination?.street,f.destination?.unit,f.destination?.urbanization,f.destination?.municipality,f.destination?.postalCode,'PR'].filter(Boolean).join(', ')}</small>{directions}</section>;
 const labels:Record<string,string>={received:es?'Recibido':'Received',preparing:es?'En preparación':'Preparing',ready:es?'Listo para recoger':'Ready for pickup',shipped:es?'Enviado':'Shipped',out_for_delivery:es?'En ruta':'Out for delivery',completed:es?'Completado':'Completed'};
 const current=f.method==='pickup'&&record.queueNumber?record.kitchenStatus||'received':f.status;
 const next=current==='received'?'preparing':current==='preparing'?(f.method==='shipping'?'shipped':f.method==='delivery'?'out_for_delivery':'ready'):['ready','out_for_delivery'].includes(current)?'completed':'';
 const active=next&&!(f.method==='pickup'&&record.queueNumber)&&['paid','paid_in_person'].includes(record.paymentStatus)&&['confirmed','completed'].includes(record.status)&&!record.inventoryNeedsReview&&!record.inventoryRestockNeedsReview;
 return <section><strong>{f.method==='pickup'?(es?'Recogido':'Pickup'):f.method==='shipping'?(es?'Envío por correo':'Shipping'):(es?'Entrega directa':'Direct delivery')} · {labels[current]||current}</strong>{f.method==='pickup'?<small>{f.locationName} · {f.address}</small>:<small>{[f.destination?.street,f.destination?.unit,f.destination?.urbanization,f.destination?.municipality,f.destination?.postalCode,'PR'].filter(Boolean).join(', ')}</small>}{f.method==='delivery'&&directions}{f.trackingUrl&&<a href={f.trackingUrl} target="_blank" rel="noopener noreferrer">{es?'Ver rastreo':'Track shipment'}</a>}{active&&<>{next==='shipped'&&<label>{es?'Enlace de rastreo HTTPS':'HTTPS tracking link'}<input type="url" value={trackingUrl} onChange={event=>setTrackingUrl(event.target.value)} placeholder="https://" maxLength={2000}/></label>}<button type="button" disabled={busy||(next==='shipped'&&!trackingUrl.startsWith('https://'))} onClick={()=>onAction(record,'fulfillment_status:'+next,next==='shipped'?trackingUrl:undefined)}>{labels[next]}</button></>}</section>
}
export function TransactionPanel({records,kind,lang,onAction,busy,timeZone='America/Puerto_Rico',googleConnected=false,employees=[],canReconcileBalance=false,initialStatus=''}:{initialStatus?:string;records:Transaction[];kind:'order'|'booking';lang:Language;onAction:(r:Transaction,a:string,trackingUrl?:string)=>void;busy:boolean;timeZone?:string;googleConnected?:boolean;employees?:Array<{id:string;calendarId?:string}>;canReconcileBalance?:boolean}){
  const es=lang==='es'
  const ordered=useMemo(()=>records.filter(x=>x.kind===kind).sort((a,b)=>Date.parse(b.createdAt)-Date.parse(a.createdAt)),[records,kind])
  const filters=useRecordFilters(ordered,initialStatus)
  const rows=filters.matches
  return <PortalPanel className="ca-panel"><header><h2>{kind==='order'?(es?'Órdenes':'Orders'):(es?'Reservaciones':'Bookings')}</h2><p>{kind==='order'?(es?'Ventas online, links de pago y futuras ventas POS aparecerán aquí.':'Online sales, payment links and future POS sales appear here.'):(es?'Administra citas, pagos y cancelaciones por separado.':'Manage appointments, payments and cancellations separately.')}</p></header>
  <RecordFilters filters={filters} es={es} scope={kind}/>
  <div className="wf-record-list"><div className="ca-transactions">{rows.length===0?<p>{filters.active?(es?'Ningún registro coincide con los filtros.':'No records match the filters.'):(es?'No hay registros todavía.':'No records yet.')}</p>:rows.map(record=><article key={record.transactionId} tabIndex={-1} data-notice-id={record.transactionId}><div><small>{kind==='order'?(es?'ORDEN':'ORDER'):(es?'CITA':'BOOKING')}</small><strong>{record.customer?.name||record.customer?.email||record.transactionId}</strong><span>{record.bookingCode||record.transactionId}</span>
  {kind==='order'&&Number.isFinite(Date.parse(record.createdAt))&&<time dateTime={record.createdAt}>{new Date(record.createdAt).toLocaleString(es?'es-PR':'en-US',{timeZone,dateStyle:'medium',timeStyle:'short'})}</time>}</div><div><b>{money(record.amountTotal)}</b><span>{record.paymentProvider==='ath_movil'?'ATH Móvil · ':record.paymentMethod==='manual_ath'?'ATH Móvil (manual) · ':''}{recordLabel(record.paymentStatus,es)} · {recordLabel(record.status,es)}</span>{kind==='order'&&record.paymentStatus==='due'&&record.source!=='in_person_order'&&<small role="status">{es?'Orden anterior sin reserva verificable. Concilia el inventario antes de registrar el pago.':'Older order without a verifiable reservation. Reconcile inventory before recording payment.'}</small>}{record.status==='payment_failed'&&<small role="status">{es?'Pago diferido fallido. Crea una nueva compra para intentar pagar de nuevo.':'Delayed payment failed. Start a new purchase to try payment again.'}</small>}{record.status==='payment_review_required'&&<small role="status">{es?'Stripe reportó un pago después del fallo. Concilia el pago y el inventario antes de entregar.':'Stripe reported payment after failure. Reconcile payment and stock before fulfillment.'}</small>}{(record.inventoryNeedsReview||record.inventoryRestockNeedsReview)&&<small role="status">{es?'Revisar inventario antes de entregar o reponer unidades.':'Review inventory before fulfillment or restocking.'}</small>}{record.commerceEmailNeedsReview&&<small>{es?'Revisar entrega de correos; no se reenviaron durante la recuperación.':'Review email delivery; recovery did not resend messages.'}</small>}{kind==='booking'&&record.confirmationEmailRequested&&['confirmed','completed'].includes(record.status)&&!record.customerEmailSent&&<small role="alert" className="ca-warning">{record.customerEmailDeliveryStatusReason==='gmail_api_disabled'?(es?'Confirmación NO enviada: Gmail API está deshabilitada en el proyecto de Google. El administrador de la integración debe habilitarla. La conexión de Calendar permanece activa.':'Confirmation NOT sent: Gmail API is disabled in the Google project. The integration administrator must enable it. Calendar remains connected.'):record.customerEmailDeliveryStatusReason==='workspace_policy'?(es?'Confirmación NO enviada: una política de Google Workspace bloqueó el envío. Consulta al administrador de tu cuenta de Google.':'Confirmation NOT sent: a Google Workspace policy blocked sending. Contact your Google account administrator.'):record.customerEmailDeliveryStatusReason==='rate_limited'?(es?'Confirmación pendiente: Gmail alcanzó un límite de envío. WebFactory volverá a intentarlo.':'Confirmation pending: Gmail reached a sending limit. WebFactory will retry.'):record.customerEmailDeliveryStatus==='action_required'?(es?'Confirmación del cliente NO enviada. Revisa la conexión/autorización de correo del negocio en Conexiones.':'Customer confirmation NOT sent. Review the business email connection/authorization under Connected apps.'):(es?'Confirmación por email pendiente de entrega. WebFactory intentará reenviarla; verifica tu correo conectado.':'Email confirmation pending delivery. WebFactory will retry; check your connected business mailbox.')}</small>}{record.athReferenceNumber&&<small>{record.athReferenceNumber}</small>}{record.athFulfillmentNeedsReview&&<small>{es?'Pago verificado · Revisar procesamiento':'Payment verified · Review fulfillment'}</small>}{record.paymentProvider==='ath_movil'&&<small>{es?'Gestiona reembolsos en ATH Business.':'Manage refunds in ATH Business.'}</small>}{kind==='booking'&&<BookingBalanceReview record={record} es={es} canManage={canReconcileBalance} busy={busy} onAction={action=>onAction(record,action)}/>}{kind==='booking'&&record.checkedInAt&&<small>{es?'Llegada registrada: ':'Arrival recorded: '}{new Date(record.checkedInAt).toLocaleString(es?'es-PR':'en-US',{timeZone})}</small>}{kind==='booking'&&record.bookingBalance?.known&&<small>{es?'Saldo pendiente: ':'Balance due: '}{money(record.bookingBalance.due||0)}</small>}{kind==='booking'&&['confirmed','completed'].includes(record.status)&&<small>{record.googleEventId?(es?'Google Calendar: sincronizado':'Google Calendar: synced'):!googleConnected?(es?'Google Calendar: conecta tu cuenta en Conexiones':'Google Calendar: connect your account in Connected apps'):!employees.find(e=>e.id===record.employeeId)?.calendarId?(es?'Google Calendar: asigna un calendario al empleado en Conexiones':'Google Calendar: assign a calendar to the employee in Connected apps'):(es?'Google Calendar: pendiente de sincronizar':'Google Calendar: pending sync')}</small>}{kind==='booking'&&record.customerCalendarInviteStatus&&<small>{record.customerCalendarInviteStatus==='sent'?(es?'Invitación enviada al cliente · Puede requerir aceptación':'Customer invitation sent · Acceptance may be required'):(es?'Invitación del cliente pendiente':'Customer invitation pending')}</small>}{record.calendarCancellationPending&&<small>{es?'Cancelación de Google Calendar pendiente':'Google Calendar cancellation pending'}</small>}{record.fulfillment&&<FulfillmentOrderDetails record={record} es={es} busy={busy} onAction={onAction}/>} {record.start&&<time>{new Date(record.start).toLocaleString(es?'es-PR':'en-US',{timeZone})}</time>}</div><nav>{kind==='order'&&record.canCancelStorefrontCheckout&&<button disabled={busy} onClick={()=>onAction(record,'cancel_storefront_checkout')}>{es?'Cancelar pago en línea pendiente':'Cancel pending online payment'}</button>}{kind==='order'&&record.source==='pos'&&(record.status==='processing'||record.posRecoveryNeeded)&&<button disabled={busy} onClick={()=>onAction(record,'recover_pos')}>{es?'Revisar y recuperar venta POS':'Review and recover POS sale'}</button>}{kind==='order'&&record.paymentProvider==='ath_movil'&&record.athFulfillmentNeedsReview&&<button disabled={busy} onClick={()=>onAction(record,'recover_ath')}>{es?'Verificar y recuperar pago ATH':'Verify and recover ATH payment'}</button>}{kind==='booking'&&['confirmed','completed','cancelled'].includes(record.status)&&<button disabled={busy} onClick={()=>onAction(record,'preview_confirmation')}>{es?'Ver confirmación':'Preview confirmation'}</button>}{kind==='booking'&&['confirmed','completed'].includes(record.status)&&record.customerCalendarInviteStatus!=='sent'&&record.customer?.email&&record.start&&Date.parse(record.start)>Date.now()&&googleConnected&&<button disabled={busy} onClick={()=>{if(confirm(es?`¿Enviar invitación de calendario a ${record.customer.email}?`:`Send a calendar invitation to ${record.customer.email}?`))onAction(record,'invite_customer')}}>{es?'Invitar al calendario del cliente':'Invite customer to calendar'}</button>}{kind==='booking'&&['confirmed','completed'].includes(record.status)&&!record.googleEventId&&googleConnected&&employees.find(e=>e.id===record.employeeId)?.calendarId&&<button disabled={busy} onClick={()=>onAction(record,'sync_calendar')}>{es?'Sincronizar Google Calendar':'Sync Google Calendar'}</button>}{'cashCents' in record&&'athCents' in record&&typeof record.cashCents==='number'&&typeof record.athCents==='number'&&<small>{es?'Efectivo':'Cash'} {money(record.cashCents)} · ATH Móvil {money(record.athCents)}</small>}
 {String(record.paymentStatus)==='partial'&&'manualCents' in record&&typeof record.manualCents==='number'&&<button disabled={busy} onClick={()=>onAction(record,'mark_paid')}>
 {es?'Confirmar saldo':'Confirm balance'} · {money(record.manualCents)} · {'splitMethod' in record&&record.splitMethod==='cash'?(es?'Efectivo':'Cash'):'ATH Móvil'}</button>}
 {!record.balanceAttempt&&record.paymentStatus==='due'&&(kind==='booking'||record.source==='in_person_order')&&!['cancelled','failed','refunded'].includes(record.status)&&<button disabled={busy} onClick={()=>onAction(record,'mark_paid')}>{es?'Marcar pagado':'Mark paid'}</button>}{record.source==='in_person_order'&&record.paymentStatus==='paid_in_person'&&record.status==='processing'&&<button disabled={busy} onClick={()=>onAction(record,'mark_paid')}>{es?'Recuperar registros de pago':'Recover payment records'}</button>}{record.source==='in_person_order'&&record.paymentStatus==='due'&&<button disabled={busy} onClick={()=>onAction(record,'cancel_in_person')}>{es?'Cancelar orden sin cobrar':'Cancel unpaid order'}</button>}{!record.inventoryNeedsReview&&record.status!=='processing'&&(['paid','paid_in_person'].includes(record.paymentStatus)||record.balancePaymentStatus==='paid')&&!['completed','refunded'].includes(record.status)&&<button disabled={busy} onClick={()=>onAction(record,'complete')}>{es?'Completar':'Complete'}</button>}{record.paymentProvider!=='ath_movil'&&record.paymentStatus==='paid'&&Number(record.refundedAmount||0)<Number(record.amountTotal||0)&&<button disabled={busy} onClick={()=>onAction(record,'refund')}>{record.refundedAmount?(es?'Reembolsar restante':'Refund remaining'):(es?'Reembolsar':'Refund')}</button>}{kind==='booking'&&record.status!=='cancelled'&&record.status!=='completed'&&<button disabled={busy||Boolean(record.balanceAttempt&&record.balancePaymentStatus!=='paid')} onClick={()=>onAction(record,'cancel')}>{es?'Cancelar':'Cancel'}</button>}</nav></article>)}</div></div></PortalPanel>
}

export function KitchenPanel({config,catalog,saveRouting,records,lang,onStatus,busy,locations=[],timeZone='America/Puerto_Rico',previousShift,onShift}:{config?:KitchenRouting;catalog:KitchenProduct[];saveRouting?:(value:KitchenRouting)=>void;previousShift:boolean;onShift:(previous:boolean)=>void;records:Transaction[];lang:Language;onStatus:(r:Transaction,status:string|KitchenEdit)=>void;busy:boolean;locations?:Array<{id:string;name:string}>;timeZone?:string}){
  const es=lang==='es';const labels:Record<string,string>=es?{received:'Recibida',preparing:'Preparando',ready:'Lista',completed:'Entregada'}:{received:'Received',preparing:'Preparing',ready:'Ready',completed:'Completed'}
  const [locationId,setLocationId]=useState('all')
  const dayFormat=useMemo(()=>new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}),[timeZone])
  const [now,setNow]=useState(Date.now)
  const shiftDay=kitchenDay(dayFormat,now,previousShift)
  // Match the kitchen_status checks in client-commerce-admin. Keep original queue numbers.
  const rows=records.filter(order=>{
    if(order.kind!=='order'||!order.queueNumber||!['paid','paid_in_person'].includes(order.paymentStatus))return false
    if(['cancelled','refunded','failed'].includes(order.status))return false
    const paid=Date.parse(order.paidAt||order.createdAt)
    return Number.isFinite(paid)&&kitchenDay(dayFormat,paid)===shiftDay&&(!previousShift||order.kitchenStatus!=='completed')&&(locationId==='all'||order.locationId===locationId)
  }).sort((a,b)=>Date.parse(a.paidAt||a.createdAt)-Date.parse(b.paidAt||b.createdAt))
  const practice=usePractice()
  const [station,setStation]=useState('all')
  useEffect(()=>{
    const tick=()=>{if(!document.hidden)setNow(Date.now())}
    const timer=setInterval(tick,15000)
    document.addEventListener('visibilitychange',tick)
    return ()=>{clearInterval(timer);document.removeEventListener('visibilitychange',tick)}
  },[])
  const t=(spanish:string,english:string)=>es?spanish:english
  const minutes=config?.minutes??15
  const options=Object.entries(stations).map(([key,label])=><option key={key} value={key}>{config?.labels[key]||label[es?0:1]}</option>)
  const tickets=rows.filter(r=>station==='all'||(station==='dispatch'?r.kitchenStatus==='ready':r.kitchenStatus!=='completed'&&r.kitchenWork?.lines.some(l=>l.station===station)))
  const age=(r:Transaction)=>Math.max(0,Math.floor((now-Date.parse(r.paidAt||r.createdAt))/60000))
  const late=tickets.filter(r=>!['completed','ready'].includes(r.kitchenStatus||'received')&&age(r)>=minutes).length
  return <PortalPanel className="ca-panel wf-kds" data-training="kitchen" solidWhenExpanded>
    <header><h2>{t('Pantalla de cocina','Kitchen display')}</h2><p>{previousShift?t('Órdenes de ayer pendientes de despacho.','Yesterday’s orders awaiting dispatch.'):t('Órdenes pagadas de hoy, por hora de confirmación.','Today’s paid orders, oldest first.')}</p></header>
    {saveRouting&&<KitchenRoutingEditor key={JSON.stringify(config)} es={es} busy={busy} config={config} catalog={catalog} save={saveRouting}/>}
    <div className="kds-filters">
      {!practice&&<label>{t('Día','Day')}<select disabled={busy} value={previousShift?'previous':'today'} onChange={e=>{setStation('all');onShift(e.target.value==='previous')}}>
        <option value="today">{t('Hoy','Today')}</option>
        <option value="previous">{t('Ayer · Pendientes','Yesterday · Open')}</option>
      </select></label>}
      {locations.length>0&&<label>{t('Localidad','Location')}<select value={locationId} onChange={e=>setLocationId(e.target.value)}><option value="all">{t('Todas','All locations')}</option>{locations.map(location=><option value={location.id} key={location.id}>{location.name}</option>)}</select></label>}
      {!practice&&<label>{t('Estación','Station')}<select value={station} onChange={e=>setStation(e.target.value)}>
        <option value="all">{t('Todas las órdenes','All orders')}</option>{options}
        <option value="dispatch">{t('Listas para despacho','Ready for dispatch')}</option>
      </select></label>}
    </div>
    <p role="status">{t('Turnos','Tickets')} · {tickets.length}{late>0&&<strong> · {t('En espera '+minutes+' min o más','Waiting '+minutes+' min or longer')} · {late}</strong>}</p>
    <div className="kds-grid">{tickets.length===0&&<p>{t('No hay órdenes para esta vista.','No orders in this view.')}</p>}
      {tickets.map(r=>{
        const state=r.kitchenStatus||'received',work=r.kitchenWork
        const dispatched=state==='completed',waiting=!dispatched&&state!=='ready'&&age(r)>=minutes
        const edit=(action:KitchenEdit['action'],index?:number,to?:string)=>onStatus(r,{action,index,station:to,version:work?.version??0,expected:state})
        return <article key={r.transactionId} data-state={state}>
          <header><strong>{r.queueNumber} · {r.locationName||t('Local principal','Main location')}</strong>
            {!dispatched&&<span className={waiting?'kds-wait':''}>{age(r)} min</span>}</header>
          <div className="kds-state">{labels[state]||state}{work&&' · '+work.lines.filter(l=>l.state==='ready').length+' / '+r.items.length}</div>
          {r.items.map((item,index)=>{
            const line=work?.lines[index]
            if(line&&station!=='all'&&station!=='dispatch'&&line.station!==station)return null
            return <div className="kds-line" key={index}>
              <strong>{item.quantity!=null?item.quantity+' × ':''}{item.name}</strong>
              {line&&<>
                <span>{config?.labels[line.station]||stations[line.station]?.[es?0:1]} · {labels[line.state]}</span>
                {!dispatched&&station!=='dispatch'&&<>
                  {line.state!=='ready'&&<select aria-label={t('Estación para ','Station for ')+item.name+' · '+(index+1)} value={line.station} disabled={busy} onChange={e=>edit('assign',index,e.target.value)}>{options}</select>}
                  <button type="button" disabled={busy} onClick={()=>edit(line.state==='ready'?'reopen':'advance',index)}>
                    {line.state==='received'?t('Empezar','Start'):line.state==='preparing'?t('Marcar listo','Mark ready'):t('Volver a preparar','Reopen item')}
                  </button>
                </>}
              </>}
            </div>
          })}
          {work?(!dispatched&&(station==='all'||station==='dispatch')&&<button type="button" disabled={busy||state!=='ready'} onClick={()=>onStatus(r,'completed')}>{t('Despachar orden','Dispatch order')}</button>):
            <div className="kds-actions">
              {!practice&&r.items.length>0&&['received','preparing'].includes(state)&&<button type="button" onClick={()=>edit('split')} disabled={busy}>{t('Dividir por estaciones','Split by station')}</button>}
              {(['received','preparing','ready','completed'] as const).map(status=><button key={status} aria-pressed={state===status} disabled={busy||state===status} onClick={()=>onStatus(r,status)}>{labels[status]}</button>)}
            </div>}
        </article>
      })}
    </div>
  </PortalPanel>

}

export function CustomersPanel({siteId,lang,onChat,canExport}:{canExport?:boolean;siteId:string;lang:Language;onChat?:(id:string)=>void}){
  const api=useWorkspaceApi()

  const [opening,setOpening]=useState('')
  const [notice,setNotice]=useState({id:'',text:''})
  const request=useRef<AbortController|null>(null)
  useEffect(()=>()=>{request.current?.abort()},[siteId])
  async function openCustomer(customerId:string){
    if(!onChat||opening)return
    const controller=new AbortController()
    request.current=controller
    setOpening(customerId)
    setNotice({id:'',text:''})
    try{
      const result=await api('/.netlify/functions/marketplace-messages',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({scope:'owner',siteId,action:'open_customer',customerId})})
      if(controller.signal.aborted)return
      if(result.available&&result.id)onChat(result.id)
      else setNotice({id:customerId,text:es?'Chat de Marketplace no disponible para este cliente.':'Marketplace chat is unavailable for this customer.'})
    }catch{
      if(!controller.signal.aborted)setNotice({id:customerId,text:es?'No se pudo abrir el chat. Inténtalo de nuevo.':'Unable to open chat. Please retry.'})
    }finally{if(!controller.signal.aborted)setOpening('')}
  }
  const es=lang==='es',history=useV3Records<Customer>(siteId,'customers')
  const {rows:loadedRows,loading}=history
  const [group,setGroup]=useState('all')
  const [search,setSearch]=useState('')
  const query=search.trim().toLowerCase()
  const rows=loadedRows.filter(c=>
    (!query||[c.name,c.email,c.phone].some(x=>x?.toLowerCase().includes(query)))&&
    (group==='all'||(group==='orders'&&c.orderCount>0)||(group==='bookings'&&c.bookingCount>0)||(group==='repeat'&&c.orderCount+c.bookingCount>1)))
  function exportRows(){
    const cell=(value:string|number)=>{
      const raw=String(value??'')
      return '"'+(/^[\s\p{Cc}\p{Cf}]*[=+@\-＝＋＠－]/u.test(raw)?"'":'')+raw.replaceAll('"','""')+'"'
    }
    const header=es?['Nombre','Correo','Teléfono','Órdenes','Citas','USD']:['Name','Email','Phone','Orders','Bookings','USD']
    const data=[header,...rows.map(c=>[c.name,c.email,c.phone,c.orderCount,c.bookingCount,(c.totalSpent/100).toFixed(2)])]
    const link=document.createElement('a')
    link.href=URL.createObjectURL(new Blob(['\uFEFF'+data.map(row=>row.map(cell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
    link.download=es?'clientes.csv':'customers.csv'
    document.body.append(link);link.click();link.remove();confirmAction('download',es,'portal')
    setTimeout(()=>URL.revokeObjectURL(link.href),30000)
  }
  return <PortalPanel className="ca-panel" data-training="customers"><header><h2>{es?'Clientes':'Customers'}</h2><p>{es?'Los clientes se crean automáticamente desde ventas y reservaciones confirmadas.':'Customer profiles are created automatically from confirmed sales and bookings.'}</p></header><V3RecordsControls {...history} onReload={history.reload} onMore={history.loadMore} lang={lang}/>
  <div className="ca-grid">
    <label>{es?'Buscar en clientes cargados':'Search loaded customers'}<input type="search" value={search} onChange={e=>setSearch(e.target.value)}/></label>
    <label>{es?'Grupo':'Group'}<select value={group} onChange={e=>setGroup(e.target.value)}>
      <option value="all">{es?'Todos':'All'}</option><option value="orders">{es?'Con órdenes':'With orders'}</option>
      <option value="bookings">{es?'Con citas':'With bookings'}</option><option value="repeat">{es?'Dos o más órdenes o citas':'Two or more orders or bookings'}</option>
    </select></label>
  </div>
  {canExport&&<button type="button" disabled={loading||!rows.length||!!history.error} onClick={exportRows}>{es?'Exportar resultados cargados':'Export loaded results'} · CSV ({rows.length})</button>}
  {loading?<p>{es?'Cargando clientes…':'Loading customers…'}</p>:<div className="ca-v3-table">{rows.length===0&&!history.error?<p>{loadedRows.length?(es?'Sin coincidencias.':'No matches.'):(es?'Aún no hay clientes registrados.':'No customers have been recorded yet.')}</p>:rows.map(customer=><article key={customer.customerId}>{onChat&&customer.email&&<div><button type="button" disabled={!!opening} onClick={()=>void openCustomer(customer.customerId)}>{opening===customer.customerId?(es?'Abriendo…':'Opening…'):(es?'Abrir chat':'Open chat')}</button>{notice.id===customer.customerId&&<small role="status">{notice.text}</small>}</div>}<div><strong>{customer.name||customer.email||customer.phone||customer.customerId}</strong><span>{customer.email}{customer.phone&&` · ${customer.phone}`}</span></div><div><b>{money(customer.totalSpent)}</b><span>{es?'Valor total':'Lifetime value'}</span></div><div><b>{customer.orderCount}</b><span>{es?'Órdenes':'Orders'}</span></div><div><b>{customer.bookingCount}</b><span>{es?'Citas':'Bookings'}</span></div></article>)}</div>}</PortalPanel>
}

export function PaymentLinksPanel({siteId,siteSlug,lang}:{siteId:string;siteSlug:string;lang:Language}){
  const api=useWorkspaceApi(),practice=usePractice()

  const es=lang==='es';const history=useV3Records<PaymentLink>(siteId,'payment-links'),rows=history.rows;const [title,setTitle]=useState('');const [amount,setAmount]=useState('');const [busy,setBusy]=useState(false);const [error,setError]=useState('')
  const load=history.reload
  const create=async()=>{const cents=Math.round(Number(amount)*100);if(!title.trim()||!Number.isFinite(cents)||cents<=0)return setError(es?'Escribe un título y una cantidad válida.':'Enter a title and valid amount.');setBusy(true);setError('');try{await api('/.netlify/functions/client-v3-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action:'create_payment_link',value:{title,amount:cents,currency:'usd'}})});setTitle('');setAmount('');await load()}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
  const toggle=async(row:PaymentLink)=>{setBusy(true);try{await api('/.netlify/functions/client-v3-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action:'set_payment_link_active',paymentLinkId:row.paymentLinkId,active:!row.active})});await load()}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
  return <PortalPanel className="ca-panel" data-training="payment-links"><header><h2>{es?'Links de pago':'Payment links'}</h2><p>{es?'Crea un enlace directo de cobro para compartir por WhatsApp, redes, SMS o QR.':'Create direct payment links to share through WhatsApp, social, SMS or QR.'}</p></header><V3RecordsControls {...history} error={error||history.error} onReload={async()=>{setError('');await history.reload()}} onMore={history.loadMore} lang={lang}/><div className="ca-grid"><label>{es?'Título':'Title'}<input value={title} onChange={e=>setTitle(e.target.value)} placeholder={es?'Ej. Depósito de cita':'e.g. Appointment deposit'}/></label><label>{es?'Cantidad USD':'Amount USD'}<input type="number" min="0.01" step="0.01" value={amount} onChange={e=>setAmount(e.target.value)}/></label></div><button className="ca-save" disabled={busy} onClick={create}>{busy?(es?'Creando…':'Creating…'):(es?'Crear link de pago':'Create payment link')}</button><div className="ca-v3-links">{rows.map(row=>{const path=`/pay/${siteSlug}/${row.token}`;return <article key={row.paymentLinkId}><div><strong>{row.title}</strong><span>{money(row.amount)} · {row.active?(es?'Activo':'Active'):(es?'Inactivo':'Inactive')}</span><code>{path}</code></div><nav><CopyButton value={practice?'https://example.invalid/practice-payment':location.origin+path} lang={lang}/><a className="ca-primary-link secondary" href={`/.netlify/functions/client-payment-link-qr?siteId=${encodeURIComponent(siteId)}&paymentLinkId=${encodeURIComponent(row.paymentLinkId)}`} target="_blank">QR</a><button disabled={busy} onClick={()=>toggle(row)}>{row.active?(es?'Desactivar':'Disable'):(es?'Activar':'Enable')}</button></nav></article>})}</div></PortalPanel>
}

export function ReceiptsPanel({siteId,business,lang,colors,timeZone='America/Puerto_Rico'}:{siteId:string;business:{name?:string;nameEs?:string;nameEn?:string;logoAssetKey?:string};lang:Language;timeZone?:string;colors?:ReceiptColors}){
  const api=useWorkspaceApi()

  const es=lang==='es';const history=useV3Records<Receipt>(siteId,'receipts'),rows=history.rows,loading=history.loading;const [busy,setBusy]=useState('');const [error,setError]=useState('');const [selectedId,setSelectedId]=useState('')
  useEffect(()=>{setSelectedId('');setError('')},[siteId])
  const resend=async(receiptId:string)=>{setBusy(receiptId);setError('');try{await api('/.netlify/functions/client-v3-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action:'resend_receipt',receiptId})})}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy('')}}
  const selected=rows.find(r=>r.receiptId===selectedId)
  const logoKey=business.logoAssetKey
  const logoUrl=logoKey?.startsWith(`sites/${siteId}/`) ? `/.netlify/functions/client-asset?siteId=${encodeURIComponent(siteId)}&key=${encodeURIComponent(logoKey)}` : undefined
  const businessName=(es?business.nameEs:business.nameEn)||business.name||business.nameEs||business.nameEn
  return <PortalPanel className="ca-panel ca-receipts-panel"><header><h2>{es?'Recibos':'Receipts'}</h2><p>{es?'Registro normalizado de pagos confirmados.':'Normalized record of confirmed payments.'}</p></header><V3RecordsControls {...history} error={error||history.error} onReload={async()=>{setError('');await history.reload()}} onMore={history.loadMore} lang={lang}/>{loading?<p role="status">{es?'Cargando recibos…':'Loading receipts…'}</p>:<>{selected&&<ReceiptPaper key={selected.receiptId} receipt={{...selected,businessName:businessName||selected.businessName,logoUrl:logoUrl||selected.logoUrl}} lang={lang} timeZone={timeZone} colors={colors}/>}<div className="ca-transactions">{rows.length===0&&!error&&!history.error?<p>{es?'No hay recibos todavía.':'No receipts yet.'}</p>:rows.map(r=><article key={r.receiptId}><div><strong>{r.customer?.name||r.customer?.email||r.receiptId}</strong><span>{r.receiptId}</span></div><div><b>{money(r.total)}</b><span>{r.paymentStatus}</span><time>{new Date(r.createdAt).toLocaleString(es?'es-PR':'en-US',{timeZone})}</time></div><nav><button aria-pressed={selected?.receiptId===r.receiptId} onClick={()=>setSelectedId(selectedId===r.receiptId?'':r.receiptId)}>{selected?.receiptId===r.receiptId?(es?'Ocultar recibo':'Hide receipt'):(es?'Ver recibo':'View receipt')}</button><a className="ca-primary-link secondary" href={`/.netlify/functions/client-receipt-pdf?siteId=${encodeURIComponent(siteId)}&receiptId=${encodeURIComponent(r.receiptId)}`} target="_blank" rel="noreferrer">{es?'Abrir PDF':'Open PDF'}</a>{r.customer?.email&&<button disabled={busy===r.receiptId} onClick={()=>resend(r.receiptId)}>{busy===r.receiptId?(es?'Enviando…':'Sending…'):(es?'Reenviar':'Resend')}</button>}</nav></article>)}</div></>}</PortalPanel>
}

export function AnalyticsPanel({commerce,lang,siteId,stripeConnected}:{commerce:{orders:Transaction[];bookings:Transaction[]};lang:Language;siteId:string;stripeConnected:boolean}){
  const fetch=useWorkspaceFetch()
  const es=lang==='es';const all=[...commerce.orders,...commerce.bookings];const paid=all.filter(x=>['paid','paid_in_person'].includes(x.paymentStatus));const revenue=paid.reduce((s,x)=>s+Number(x.amountTotal||0),0);const average=paid.length?Math.round(revenue/paid.length):0
  const [exporting,setExporting]=useState('');const [exportError,setExportError]=useState('')
  const downloadAccountingReport=async(provider:'stripe'|'ath')=>{setExporting(provider);setExportError('');try{const response=await withAuthRetry(()=>fetch(`/.netlify/functions/client-accounting-export?siteId=${encodeURIComponent(siteId)}&provider=${provider}`,{credentials:'include',cache:'no-store'}));if(!response.ok){const result=await response.json().catch(()=>({}));throw new Error(result.message||(es?'No se pudo descargar el informe.':'The report could not be downloaded.'))}const blob=await response.blob();const objectUrl=URL.createObjectURL(blob);const anchor=document.createElement('a');anchor.href=objectUrl;anchor.download=`${provider==='stripe'?'stripe-balance':'ath-movil-business'}-${new Date().toISOString().slice(0,10)}.csv`;document.body.append(anchor);anchor.click();anchor.remove();confirmAction('download',es,'portal');window.setTimeout(()=>URL.revokeObjectURL(objectUrl),1000)}catch(error){setExportError(error instanceof Error?error.message:(es?'No se pudo descargar el informe.':'The report could not be downloaded.'))}finally{setExporting('')}}
  const orderRevenue=commerce.orders.filter(x=>['paid','paid_in_person'].includes(x.paymentStatus)).reduce((s,x)=>s+Number(x.amountTotal||0),0)
  const bookingRevenue=commerce.bookings.filter(x=>['paid','paid_in_person'].includes(x.paymentStatus)).reduce((s,x)=>s+Number(x.amountTotal||0),0)
  const itemMap=new Map<string,{name:string;quantity:number;revenue:number}>()
  paid.forEach(tx=>tx.items?.forEach(item=>{const key=item.name||'Item';const current=itemMap.get(key)||{name:key,quantity:0,revenue:0};current.quantity+=Number(item.quantity||0);current.revenue+=Number(item.quantity||0)*Number(item.unitAmount||0);itemMap.set(key,current)}))
  const topItems=[...itemMap.values()].sort((a,b)=>b.revenue-a.revenue).slice(0,5)
  const paymentLinks=commerce.orders.filter(x=>x.source==='payment_link').length
  return <><PortalPanel className="ca-panel"><header><h2>{es?'Analítica':'Analytics'}</h2><p>{es?'Vista consolidada de ventas, reservaciones y rendimiento comercial registrado por WebFactory.':'Consolidated view of sales, bookings and business performance recorded by WebFactory.'}</p></header><div className="ca-v3-metrics"><article><small>{es?'INGRESOS REGISTRADOS':'RECORDED REVENUE'}</small><strong>{money(revenue)}</strong></article><article><small>{es?'TRANSACCIONES PAGADAS':'PAID TRANSACTIONS'}</small><strong>{paid.length}</strong></article><article><small>{es?'TICKET PROMEDIO':'AVERAGE TICKET'}</small><strong>{money(average)}</strong></article><article><small>{es?'LINKS DE PAGO':'PAYMENT LINK SALES'}</small><strong>{paymentLinks}</strong></article></div></PortalPanel><PortalPanel className="ca-panel ca-accounting-export"><header><h2>{es?'Informes para contabilidad':'Accounting downloads'}</h2><p>{es?'Descarga el registro en CSV con un toque para abrirlo en Excel o compartirlo con tu preparador de planillas.':'Download a CSV with one tap to open in Excel or share with your tax preparer.'}</p></header><div className="ca-export-actions"><button type="button" disabled={!stripeConnected||Boolean(exporting)} onClick={()=>downloadAccountingReport('stripe')}>{exporting==='stripe'?(es?'Preparando Stripe…':'Preparing Stripe…'):(es?'Descargar informe de Stripe':'Download Stripe report')}</button><button type="button" disabled={Boolean(exporting)} onClick={()=>downloadAccountingReport('ath')}>{exporting==='ath'?(es?'Preparando ATH Móvil…':'Preparing ATH Móvil…'):(es?'Descargar ATH Móvil Business':'Download ATH Móvil Business')}</button></div>{!stripeConnected&&<p className="ca-export-note">{es?'Conecta Stripe para descargar el balance, las tarifas y el neto de Stripe.':'Connect Stripe to download Stripe balance, fees, and net.'}</p>}<p className="ca-export-note">{es?'Stripe refleja los movimientos y cargos que Stripe registra para esta cuenta. ATH Móvil incluye pagos marcados como ATH Móvil en el portal; el CSV no sustituye el estado de cuenta oficial de ATH Móvil Business.':'Stripe reflects transactions and fees Stripe records for this account. ATH Móvil includes payments marked as ATH Móvil in the portal; the CSV does not replace the official ATH Móvil Business statement.'}</p>{exportError&&<div className="ca-error" role="alert">{exportError}</div>}</PortalPanel><PortalPanel className="ca-panel"><header><h2>{es?'Ingresos por canal':'Revenue by channel'}</h2><p>{es?'Separa ventas directas de ingresos por reservaciones.':'Separate direct sales from booking revenue.'}</p></header><div className="ca-v3-metrics"><article><small>{es?'ÓRDENES':'ORDERS'}</small><strong>{money(orderRevenue)}</strong></article><article><small>{es?'RESERVACIONES':'BOOKINGS'}</small><strong>{money(bookingRevenue)}</strong></article></div></PortalPanel><PortalPanel className="ca-panel"><header><h2>{es?'Más vendidos':'Top sellers'}</h2><p>{es?'Productos y servicios con mayor ingreso dentro del historial cargado.':'Products and services with the highest revenue in the loaded history.'}</p></header><div className="ca-v3-table">{topItems.length===0?<p>{es?'Todavía no hay datos suficientes.':'Not enough data yet.'}</p>:topItems.map(item=><article key={item.name}><div><strong>{item.name}</strong></div><div><b>{item.quantity}</b><span>{es?'Unidades':'Units'}</span></div><div><b>{money(item.revenue)}</b><span>{es?'Ingresos':'Revenue'}</span></div></article>)}</div></PortalPanel></>
}

export function MarketingPanel({site,lang}:{site:any;lang:Language}){
  const es=lang==='es'
  return <PortalPanel className="ca-panel"><header><h2>{es?'Marketing':'Marketing'}</h2><p>{es?'Centro de crecimiento y retención del negocio.':'Business growth and retention center.'}</p></header><div className="ca-v3-cards"><article><small>REVIEWS</small><strong>{es?'Solicitudes automáticas de reseñas':'Automated review requests'}</strong><p>{es?'La automatización se habilitará en V3.1 usando órdenes y citas completadas.':'Automation will be enabled in V3.1 using completed orders and bookings.'}</p></article><article><small>SOCIAL</small><strong>{es?'Comparte tu website':'Share your website'}</strong><p>/sites/{site.slug}</p></article><article><small>CUSTOMERS</small><strong>{es?'Retención basada en CRM':'CRM-based retention'}</strong><p>{es?'Los perfiles de clientes ya se están preparando automáticamente con cada pago confirmado.':'Customer profiles are already being prepared automatically with each confirmed payment.'}</p></article></div></PortalPanel>
}

export function WebsitePanel({site,lang,onSave,onReload,busy,canEdit}:{site:any;lang:Language;onSave:(slug:string)=>Promise<{ok:boolean;message:string}>;onReload:()=>Promise<void>;busy:boolean;canEdit:boolean}){
  const es=lang==='es'
  const practice=usePractice()
  const [draft,setDraft]=useState<string>(practice?.ui.websiteDraft||site.slug)
  useEffect(()=>{practice?.setUi('websiteDraft',draft)},[practice,draft])
  const [notice,setNotice]=useState('')
  const [noticeError,setNoticeError]=useState(false)
  const [reloading,setReloading]=useState(false)
  const [copied,setCopied]=useState(false)
  const gate=useRef(false),input=useRef<HTMLInputElement>(null)
  useUnsavedChanges(draft,site.siteId+':'+site.slug,setDraft,lang,site.slug)
  useEffect(()=>{if(!practice)setDraft(site.slug);setCopied(false)},[site.siteId,site.slug])
  const candidate=draft.trim().toLowerCase()
  let valid=false;try{validatePublicSiteSlug(candidate);valid=true}catch{}
  const dirty=candidate!==site.slug
  const fullUrl=practice?`https://example.invalid/practice/${site.slug}`:`https://webfactorypr.com/sites/${site.slug}`
  const saveLink=async(event:import('react').FormEvent<HTMLFormElement>)=>{
    event.preventDefault()
    if(!canEdit||busy||reloading||gate.current||!valid||!dirty)return
    if(!window.confirm(es
      ?'¿Cambiar el enlace público de tu negocio? La dirección anterior seguirá funcionando.'
      :'Change your business public link? The previous address will keep working.'))return
    gate.current=true
    try{const result=await onSave(candidate);setNoticeError(!result.ok);setNotice(result.message)}
    catch{setNoticeError(true);setNotice(publicSiteSlugMessage('',lang))}
    finally{gate.current=false}
  }
  const copyLink=async()=>{
    try{await navigator.clipboard.writeText(fullUrl);setCopied(true)}
    catch{setNoticeError(true);setNotice(es?'No se pudo copiar. Selecciona el enlace para copiarlo.':'Could not copy. Select the address to copy it.')}
  }
  const reload=async()=>{if(busy||reloading)return;setReloading(true);try{await onReload();setNotice('')}catch{setNoticeError(true);setNotice(publicSiteSlugMessage('',lang))}finally{setReloading(false)}}
  return <PortalPanel className="ca-panel ca-website-panel"><header><h2>{es?'Sitio web':'Website'}</h2><p>{es?'Administra la presencia pública de tu negocio y cambia su enlace sin modificar el diseño.':'Manage your business website and update its public link without changing the design.'}</p></header>
    <div className="ca-v3-cards">
      <article className="ca-public-site-editor">
        <small>{es?'ENLACE PÚBLICO':'PUBLIC SITE'}</small>
        <strong className="ca-public-site-current">/sites/{site.slug}</strong>
        <p>{es?'Personaliza la dirección que compartes con tus clientes.':'Customize the website address you share with customers.'}</p>
        {canEdit&&<form onSubmit={saveLink} className="ca-public-site-form">
          <label htmlFor="ca-public-site-slug">{es?'Editar dirección del website':'Edit website address'}</label>
          <div className="ca-public-site-field">
            <span>{practice?'example.invalid/practice/':'webfactorypr.com/sites/'}</span>
            <input data-training="website-link" ref={input} id="ca-public-site-slug" name="publicSlug" autoCapitalize="none" autoComplete="off" spellCheck={false} maxLength={64} value={draft} onChange={event=>{
              const next=event.target.value.normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9-]/g,'-').replace(/-{2,}/g,'-').replace(/^-+/,'').slice(0,64)
              setDraft(next);setNotice('');setCopied(false)
            }} aria-invalid={dirty&&!valid} aria-describedby="ca-public-site-help" disabled={busy||reloading}/>
          </div>
          <p id="ca-public-site-help" className="ca-public-site-help">{es?'De 3 a 64 caracteres: letras, números y guiones simples. Sin palabras reservadas.':'3–64 characters: letters, numbers and single hyphens. No reserved names.'}</p>
          {dirty&&valid&&<p className="ca-public-site-preview">{es?'Nuevo enlace:':'New address:'} <strong>{practice?'example.invalid/practice/':'webfactorypr.com/sites/'}{candidate}</strong></p>}
          {dirty&&!valid&&<p className="ca-public-site-error" role="status">{es?'Escribe un enlace válido para guardar.':'Enter a valid address before saving.'}</p>}
          <div className="ca-public-site-actions"><button data-training="website-save" className="ca-primary-link ca-public-site-save" type="submit" disabled={busy||reloading||!dirty||!valid}>{busy?(es?'Guardando…':'Saving…'):(es?'Guardar enlace':'Save link')}</button>{dirty&&<button className="ca-public-site-copy" type="button" disabled={busy||reloading} onClick={()=>{setDraft(site.slug);setNotice('');input.current?.focus()}}>{es?'Cancelar edición':'Cancel editing'}</button>}</div>
        </form>}
        {!canEdit&&<p className="ca-public-site-help">{es?'Solo el propietario o un administrador puede editar el enlace.':'Only the owner can edit the address.'}</p>}
        <p className="ca-public-site-help">{es?'Los enlaces antiguos y códigos QR compartidos seguirán abriendo este negocio.':'Previously shared links and QR codes will still open this business.'}</p>
        <div className="ca-public-site-actions">
          <a className="ca-primary-link" href={`/sites/${site.slug}`} target="_blank" rel="noreferrer">{es?'Ver website':'View website'}</a>
          <button className="ca-public-site-copy" type="button" onClick={copyLink}>{copied?(es?'Copiado ✓':'Copied ✓'):(es?'Copiar enlace':'Copy link')}</button>
        </div>
        {notice&&<p className={'ca-public-site-notice'+(noticeError?' ca-public-site-error':'')} role={noticeError?'alert':'status'}>{notice}</p>}
        {notice&&noticeError&&canEdit&&<button className="ca-public-site-copy" type="button" disabled={busy||reloading} onClick={()=>void reload()}>{reloading?(es?'Recargando…':'Reloading…'):(es?'Recargar enlace':'Reload address')}</button>}
      </article>
      <article><small>BUILDER</small><strong>{site.design?.mode==='template_base'?(site.design?.templateName||site.design?.templateSlug||'Template'):'Custom'}</strong><a className="ca-primary-link" href={`/builder?edit=${encodeURIComponent(site.siteId)}`}>{es?'Abrir Builder':'Open Builder'}</a></article>
      <article><small>{es?'REVISIÓN':'REVISION'}</small><strong>Rev. {site.revision}</strong><p>{es?'Los cambios administrativos se publican sin crear un nuevo deploy por cliente.':'Administrative changes publish without a separate client deployment.'}</p></article>
    </div>
  </PortalPanel>
}

export function SettingsPanel({site,lang,onSave,busy}:{site:any;lang:Language;onSave:(section:string,value:any)=>void;busy:boolean}){
  const [bookingControls,setBookingControls]=useState({allowCustomerCancellation:site.settings?.allowCustomerCancellation!==false,allowCustomerRescheduling:site.settings?.allowCustomerRescheduling!==false,sendGoogleCalendarInvites:site.settings?.sendGoogleCalendarInvites===true})
  useEffect(()=>setBookingControls({allowCustomerCancellation:site.settings?.allowCustomerCancellation!==false,allowCustomerRescheduling:site.settings?.allowCustomerRescheduling!==false,sendGoogleCalendarInvites:site.settings?.sendGoogleCalendarInvites===true}),[site.siteId,site.revision])
  const [fulfillment,setFulfillment]=useState({pickup:site.settings?.fulfillment?.pickup===true,shipping:site.settings?.fulfillment?.shipping===true,delivery:site.settings?.fulfillment?.delivery===true,onsite:site.settings?.fulfillment?.onsite===true})
  useEffect(()=>setFulfillment({pickup:site.settings?.fulfillment?.pickup===true,shipping:site.settings?.fulfillment?.shipping===true,delivery:site.settings?.fulfillment?.delivery===true,onsite:site.settings?.fulfillment?.onsite===true}),[site.siteId,site.revision])
  const es=lang==='es';const [tax,setTax]=useState<TaxConfig>(()=>({enabled:site.taxConfig?.enabled!==false,stateRate:Number(site.taxConfig?.stateRate??10.5),municipalRate:Number(site.taxConfig?.municipalRate??1),pricesIncludeTax:Boolean(site.taxConfig?.pricesIncludeTax),defaultTaxable:site.taxConfig?.defaultTaxable!==false}))
  useEffect(()=>setTax({enabled:site.taxConfig?.enabled!==false,stateRate:Number(site.taxConfig?.stateRate??10.5),municipalRate:Number(site.taxConfig?.municipalRate??1),pricesIncludeTax:Boolean(site.taxConfig?.pricesIncludeTax),defaultTaxable:site.taxConfig?.defaultTaxable!==false}),[site.siteId,site.revision])
  const total=useMemo(()=>Number(tax.stateRate||0)+Number(tax.municipalRate||0),[tax])
  const taxPreset=!tax.enabled?'exempt':Math.abs(total-11.5)<0.001&&Number(tax.stateRate)===10.5&&Number(tax.municipalRate)===1?'basic':Math.abs(total-4)<0.001&&Number(tax.stateRate)===4&&Number(tax.municipalRate)===0?'special4':total===0?'exempt':'custom'
  const applyTaxPreset=(preset:string)=>{if(preset==='basic')setTax({...tax,enabled:true,stateRate:10.5,municipalRate:1});else if(preset==='special4')setTax({...tax,enabled:true,stateRate:4,municipalRate:0});else if(preset==='exempt')setTax({...tax,enabled:false})}
  useUnsavedChanges({tax,bookingControls,fulfillment},site.revision,original=>{setTax(original.tax);setBookingControls(original.bookingControls);setFulfillment(original.fulfillment)},lang)
  return <PortalPanel className="ca-panel"><header><h2>{es?'Configuración':'Settings'}</h2><p>{es?'Impuestos y comportamiento general de comercio para este negocio.':'Taxes and general commerce behavior for this business.'}</p></header><h3>{es?'Modalidades de entrega':'Fulfillment methods'}</h3><p>{es?'Habilita las modalidades de pedidos de tu página pública. Envío y entrega directa requieren pago en línea y su costo debe estar incluido en tus precios. No se añade una tarifa automáticamente. Los servicios a domicilio conservan las reglas de agenda y deben incluir el traslado en su precio y tiempo de servicio.':'Enable delivery methods for your public storefront. Shipping and direct delivery require online payment; include fulfillment costs in your prices. No automatic fee is added. On-site services keep existing booking rules; include travel in service pricing and duration.'}</p><div className="ca-grid">{(['pickup','shipping','delivery','onsite'] as const).map(method=><label className="check" key={method}><input type="checkbox" checked={fulfillment[method]} disabled={['shipping','delivery'].includes(method)&&site.paymentRules?.productPayment==='in_person'&&!fulfillment[method]} onChange={event=>setFulfillment({...fulfillment,[method]:event.target.checked})}/>{method==='pickup'?(es?'Recogido':'Pickup'):method==='shipping'?(es?'Envío por correo':'Shipping'):method==='onsite'?(es?'Servicio a domicilio':'On-site service'):(es?'Entrega directa':'Direct delivery')}</label>)}</div><button type="button" disabled={busy||(['pickup','shipping','delivery','onsite'] as const).every(method=>fulfillment[method]===(site.settings?.fulfillment?.[method]===true))} onClick={()=>onSave('settings',{...site.settings,fulfillment})}>{es?'Guardar modalidades':'Save fulfillment methods'}</button><h3>{es?'Gestión de citas por el cliente':'Customer booking management'}</h3><div className="ca-grid"><label className="check"><input type="checkbox" checked={bookingControls.allowCustomerCancellation} onChange={e=>setBookingControls({...bookingControls,allowCustomerCancellation:e.target.checked})}/>{es?'Permitir cancelar desde el enlace privado':'Allow cancellation through the private link'}</label><label className="check"><input type="checkbox" checked={bookingControls.allowCustomerRescheduling} onChange={e=>setBookingControls({...bookingControls,allowCustomerRescheduling:e.target.checked})}/>{es?'Permitir reprogramar según la anticipación configurada':'Allow rescheduling with the configured notice period'}</label><label className="check"><input type="checkbox" checked={bookingControls.sendGoogleCalendarInvites} onChange={e=>setBookingControls({...bookingControls,sendGoogleCalendarInvites:e.target.checked})}/>{es?'Enviar también invitación automática de Google Calendar (opcional)':'Also send an automatic Google Calendar invitation (optional)'}</label></div><p role="note">{es?'La confirmación personalizada del negocio es independiente del calendario. Esta opción solo afecta citas nuevas; las invitaciones ya enviadas no cambian.':'The business-branded confirmation is independent of calendar sync. This option only applies to new bookings; invitations already sent are unchanged.'}</p><p>{es?'La cancelación online no emite reembolsos automáticos. La reprogramación conserva el servicio, profesional y localidad.':'Online cancellation does not issue automatic refunds. Rescheduling keeps the service, professional and location.'}</p><button className="ca-save" disabled={busy} onClick={()=>onSave('settings',{...site.settings,...bookingControls})}>{es?'Guardar gestión de citas':'Save booking management'}</button><h3>{es?'IVU de Puerto Rico':'Puerto Rico IVU'}</h3><div className="ca-tax-presets"><button className={taxPreset==='basic'?'active':''} onClick={()=>applyTaxPreset('basic')}><strong>11.5%</strong><span>{es?'IVU básico · 10.5% estatal + 1% municipal':'Basic IVU · 10.5% state + 1% municipal'}</span></button><button className={taxPreset==='special4'?'active':''} onClick={()=>applyTaxPreset('special4')}><strong>4%</strong><span>{es?'IVU especial · ciertos servicios profesionales/B2B':'Special IVU · certain professional/B2B services'}</span></button><button className={taxPreset==='exempt'?'active':''} onClick={()=>applyTaxPreset('exempt')}><strong>0%</strong><span>{es?'Exento / no cobrar IVU':'Exempt / do not collect IVU'}</span></button><button className={taxPreset==='custom'?'active':''} type="button"><strong>{es?'Custom':'Custom'}</strong><span>{es?'Usa las tasas manuales de abajo':'Use the manual rates below'}</span></button></div><p className="ca-note">{es?'La clasificación contributiva depende del negocio y de la transacción. WebFactory no determina automáticamente si un servicio cualifica para 4%, 11.5% o una exención.':'Tax classification depends on the business and transaction. WebFactory does not automatically decide whether a service qualifies for 4%, 11.5%, or an exemption.'}</p><div className="ca-grid"><label className="check"><input type="checkbox" checked={tax.enabled} onChange={e=>setTax({...tax,enabled:e.target.checked,...(e.target.checked&&total===0?{stateRate:10.5,municipalRate:1}:{})})}/>{es?'Calcular IVU':'Calculate IVU'}</label><label>{es?'IVU estatal %':'State rate %'}<input type="number" min="0" step="0.01" value={tax.stateRate} onChange={e=>setTax({...tax,stateRate:Number(e.target.value)})}/></label><label>{es?'IVU municipal %':'Municipal rate %'}<input type="number" min="0" step="0.01" value={tax.municipalRate} onChange={e=>setTax({...tax,municipalRate:Number(e.target.value)})}/></label><label>{es?'Total':'Total'}<input value={`${total.toFixed(2)}%`} disabled/></label><label className="check"><input type="checkbox" checked={tax.pricesIncludeTax} onChange={e=>setTax({...tax,pricesIncludeTax:e.target.checked})}/>{es?'Precios incluyen IVU':'Prices include tax'}</label><label className="check"><input type="checkbox" checked={tax.defaultTaxable} onChange={e=>setTax({...tax,defaultTaxable:e.target.checked})}/>{es?'Artículos son tributables por defecto':'Items taxable by default'}</label></div>{tax.enabled&&(site.catalog||[]).some((item:any)=>item.active!==false&&(item.taxable===false||item.taxRateOverride===0))&&<p className="ca-note ca-tax-exempt-note" role="note">{es?'Hay artículos exentos o con tasa de 0%. Activar el IVU no cambia esas excepciones. Revísalas en Productos y servicios.':'Some items are exempt or have a 0% rate. Enabling tax does not change those exceptions. Review them in Products and services.'}</p>}<button className="ca-save" disabled={busy} onClick={()=>onSave('taxConfig',tax)}>{busy?(es?'Guardando…':'Saving…'):(es?'Guardar configuración':'Save settings')}</button></PortalPanel>
}


export function PayoutsPanel({siteId,lang}:{siteId:string;lang:Language}){
  const api=useWorkspaceApi()

  const es=lang==='es';const [rows,setRows]=useState<Payout[]>([]);const [connected,setConnected]=useState<boolean|null>(null);const [error,setError]=useState('')
  useEffect(()=>{api(`/.netlify/functions/client-stripe-payouts?siteId=${encodeURIComponent(siteId)}`).then(r=>{setConnected(Boolean(r.connected));setRows(r.payouts||[])}).catch(e=>setError(e instanceof Error?e.message:'Error'))},[siteId])
  return <PortalPanel className="ca-panel"><header><h2>{es?'Depósitos de Stripe':'Stripe payouts'}</h2><p>{es?'Consulta los depósitos enviados por Stripe a la cuenta bancaria conectada del negocio.':'View payouts Stripe sends to the connected business bank account.'}</p></header>{error&&<div className="ca-error">{error}</div>}{connected===false?<div className="ca-warning">{es?'Conecta Stripe para ver depósitos y fechas estimadas.':'Connect Stripe to view payouts and estimated arrival dates.'}</div>:rows.length===0?<p>{es?'No hay depósitos recientes para mostrar.':'No recent payouts to display.'}</p>:<div className="ca-transactions">{rows.map(row=><article key={row.id}><div><small>PAYOUT</small><strong>{row.id}</strong><span>{row.method||'standard'} · {row.type||'bank_account'}</span></div><div><b>{money(row.amount)}</b><span>{row.status}</span>{row.arrivalDate&&<time>{es?'Llega aprox. ':'Expected '} {new Date(row.arrivalDate).toLocaleDateString(es?'es-PR':'en-US')}</time>}</div></article>)}</div>}</PortalPanel>
}

export function InventoryStatusPanel({site,lang}:{site:any;lang:Language}){
  const api=useWorkspaceApi()

  const es=lang==='es'
  const reservations=Object.values(site.stockReservations||{}).filter((entry:any)=>entry.state==='held') as Array<{referenceId:string;createdAt:string;provider?:string;lines:Array<{id:string;quantity:number}>}>
  const [checking,setChecking]=useState('')
  const [reservationMessage,setReservationMessage]=useState('')
  const checkReservation=async(referenceId:string)=>{setChecking(referenceId);setReservationMessage('');try{const result=await api('/.netlify/functions/client-stock-reservations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,transactionId:referenceId})});setReservationMessage(result.released?(es?'Reserva liberada. Recarga el portal para actualizar los conteos.':'Reservation released. Reload the portal to update counts.'):(es?'El checkout todavía puede procesar un pago; se conserva la reserva.':'The checkout can still process payment; its stock stays reserved.'))}catch(error){setReservationMessage(error instanceof Error?error.message:'Request failed.')}finally{setChecking('')}}
  const journalCount=Object.keys(site.stockOperations||{}).length+Object.keys(site.stockReservations||{}).length
  const journalBytes=new TextEncoder().encode(JSON.stringify({operations:site.stockOperations||{},reservations:site.stockReservations||{}})).length
  const tracked=(site.catalog||[]).filter((item:any)=>item.type==='product'&&item.trackInventory)
  const low=tracked.filter((item:any)=>Number(item.inventory??0)<=Number(item.lowStockThreshold??0))
  const out=tracked.filter((item:any)=>Number(item.inventory??0)<=0&&!item.allowBackorder)
  return <PortalPanel className="ca-panel"><header data-notice-id="low-stock" tabIndex={-1}><h2>{es?'Inventario':'Inventory'}</h2><p>{es?'Estado del inventario rastreado en todo WebFactory.':'Inventory status tracked across WebFactory.'}</p></header><div className="ca-v3-metrics"><article><small>{es?'RASTREADOS':'TRACKED'}</small><strong>{tracked.length}</strong></article><article><small>{es?'BAJO INVENTARIO':'LOW STOCK'}</small><strong>{low.length}</strong></article><article><small>{es?'AGOTADOS':'SOLD OUT'}</small><strong>{out.length}</strong></article></div>{reservations.length>0&&<div><h3>{es?'Stock reservado en checkout':'Stock held by checkout'}</h3><p>{es?'Las unidades reservadas siguen en el conteo físico, pero no están disponibles para otra venta. Se libera al confirmar expiración o cancelación con Stripe. ATH requiere conciliación en ATH Business.':'Reserved units remain in physical stock but are unavailable for another sale. Stock is released after Stripe confirms expiration or cancellation. ATH requires reconciliation in ATH Business.'}</p>{reservations.slice(0,50).map(reservation=><article key={reservation.referenceId}><code>{reservation.referenceId}</code><span> · {reservation.lines.reduce((n,line)=>n+line.quantity,0)} {es?'unidades':'units'}</span>{reservation.provider==='in_person'?<span> · {es?'Pago al llegar: administra o cancela desde Órdenes':'Pay at business: manage or cancel from Orders'}</span>:reservation.provider==='ath_movil'?<span> · {es?'ATH: requiere conciliación del pago':'ATH: payment reconciliation required'}</span>:<button disabled={Boolean(checking)} onClick={()=>checkReservation(reservation.referenceId)}>{checking===reservation.referenceId?(es?'Verificando…':'Checking…'):(es?'Verificar estado del pago':'Check payment status')}</button>}</article>)}{reservations.length>50&&<p>{es?'Se muestran las primeras 50 reservas.':'Showing the first 50 reservations.'}</p>}</div>}{reservationMessage&&<p role="status">{reservationMessage}</p>}{(journalCount>=4000||journalBytes>=1600000)&&<p role="status">{es?'El registro de inventario se acerca a su capacidad. Coordina su migración antes de nuevas ventas; no borres las operaciones anteriores.':'The inventory journal is approaching capacity. Arrange migration before further sales; retain past operations.'}</p>}{low.length>0&&<div className="ca-v3-table">{low.map((item:any)=><article key={item.id}><div><strong>{item.nameEn||item.name||item.nameEs}</strong><span>SKU {item.sku||'—'}</span></div><div><b>{Number(item.inventory??0)}</b><span>{es?'Disponibles':'On hand'}</span></div><div><b>{Number(item.lowStockThreshold??0)}</b><span>{es?'Alerta desde':'Alert at'}</span></div><div><b>{item.allowBackorder?(es?'Sí':'Yes'):(es?'No':'No')}</b><span>Backorder</span></div></article>)}</div>}<InventoryHealthStatus siteId={site.siteId} lang={lang}/></PortalPanel>
}


export function InventoryMovementsPanel({siteId,lang}:{siteId:string;lang:Language}){
  const api=useWorkspaceApi()

  const es=lang==='es';const [rows,setRows]=useState<any[]>([])
  useEffect(()=>{api(`/.netlify/functions/client-v3-admin?siteId=${encodeURIComponent(siteId)}&collection=inventory-movements&limit=100`).then(r=>setRows(r.records||[])).catch(()=>setRows([]))},[siteId])
  return <PortalPanel className="ca-panel"><header><h2>{es?'Movimientos de inventario':'Inventory movements'}</h2><p>{es?'Historial reciente de ventas, reembolsos y ajustes que cambiaron existencias.':'Recent sales, refunds and adjustments that changed stock.'}</p></header><div className="ca-transactions">{rows.length===0?<p>{es?'No hay movimientos todavía.':'No inventory movements yet.'}</p>:rows.map(row=><article key={row.movementId}><div><small>{String(row.reason||'adjustment').toUpperCase()}</small><strong>{row.itemId}</strong><span>{row.referenceId||row.movementId}</span></div><div><b>{Number(row.quantityDelta)>0?'+':''}{row.quantityDelta}</b><time>{new Date(row.createdAt).toLocaleString(es?'es-PR':'en-US')}</time></div></article>)}</div></PortalPanel>
}

export {default as MemberRolesPanel} from './CommercialAccessPanel'

export function ReviewAutomationPanel({site,lang,onSave,busy}:{site:any;lang:Language;onSave:(section:string,value:any)=>void;busy:boolean}){
  const es=lang==='es';const [value,setValue]=useState<any>(()=>({enabled:Boolean(site.reviewSettings?.enabled),delayHours:Number(site.reviewSettings?.delayHours??2),reviewUrl:site.reviewSettings?.reviewUrl||'',postalAddress:site.reviewSettings?.postalAddress||'',includeOrders:site.reviewSettings?.includeOrders!==false,includeBookings:site.reviewSettings?.includeBookings!==false}))
  useEffect(()=>setValue({enabled:Boolean(site.reviewSettings?.enabled),delayHours:Number(site.reviewSettings?.delayHours??2),reviewUrl:site.reviewSettings?.reviewUrl||'',postalAddress:site.reviewSettings?.postalAddress||'',includeOrders:site.reviewSettings?.includeOrders!==false,includeBookings:site.reviewSettings?.includeBookings!==false}),[site.siteId,site.revision])
  useUnsavedChanges(value,site.revision,setValue,lang)
  return <PortalPanel className="ca-panel"><header><h2>{es?'Solicitudes de reseñas':'Review requests'}</h2><p>{es?'Configura cuándo WebFactory debe preparar una solicitud de reseña después de completar una venta o cita.':'Configure when WebFactory should prepare a review request after a completed sale or booking.'}</p></header><div className="ca-grid"><label className="check"><input type="checkbox" checked={value.enabled} onChange={e=>setValue({...value,enabled:e.target.checked})}/>{es?'Activar automatización':'Enable automation'}</label><label>{es?'Enviar después de (horas)':'Send after (hours)'}<input type="number" min="0" max="720" value={value.delayHours} onChange={e=>setValue({...value,delayHours:Number(e.target.value)})}/></label><label className="wide">{es?'Dirección postal válida del negocio (para emails)':'Business valid postal address (for emails)'}<input maxLength={500} value={value.postalAddress} onChange={e=>setValue({...value,postalAddress:e.target.value})}/></label><p className="wide">{es?'Solo se envía a clientes que aceptaron emails de reseñas. Cada email incluye la dirección postal y una opción para darse de baja.':'Only customers who opted into review emails are contacted. Each email includes the postal address and an unsubscribe option.'}</p><label className="check"><input type="checkbox" checked={value.includeOrders} onChange={e=>setValue({...value,includeOrders:e.target.checked})}/>{es?'Incluir órdenes':'Include orders'}</label><label className="check"><input type="checkbox" checked={value.includeBookings} onChange={e=>setValue({...value,includeBookings:e.target.checked})}/>{es?'Incluir citas':'Include bookings'}</label></div><button className="ca-save" disabled={busy} onClick={()=>onSave('reviewSettings',value)}>{busy?(es?'Guardando…':'Saving…'):(es?'Guardar automatización':'Save automation')}</button><ReviewDeliveryStatus siteId={site.siteId} lang={lang}/></PortalPanel>
}


export { default as PosPanel } from './PosWorkspace'

export function InventoryAdjustmentPanel({site,setSite,lang}:{site:any;setSite:(site:any)=>void;lang:Language}){
  const api=useWorkspaceApi()

  const es=lang==='es'
  const reservations=Object.values(site.stockReservations||{}).filter((entry:any)=>entry.state==='held') as Array<{referenceId:string;createdAt:string;provider?:string;lines:Array<{id:string;quantity:number}>}>
  const [checking,setChecking]=useState('')
  const [reservationMessage,setReservationMessage]=useState('')
  const checkReservation=async(referenceId:string)=>{setChecking(referenceId);setReservationMessage('');try{const result=await api('/.netlify/functions/client-stock-reservations',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,transactionId:referenceId})});setReservationMessage(result.released?(es?'Reserva liberada. Recarga el portal para actualizar los conteos.':'Reservation released. Reload the portal to update counts.'):(es?'El checkout todavía puede procesar un pago; se conserva la reserva.':'The checkout can still process payment; its stock stays reserved.'))}catch(error){setReservationMessage(error instanceof Error?error.message:'Request failed.')}finally{setChecking('')}}
  const journalCount=Object.keys(site.stockOperations||{}).length+Object.keys(site.stockReservations||{}).length
  const journalBytes=new TextEncoder().encode(JSON.stringify({operations:site.stockOperations||{},reservations:site.stockReservations||{}})).length
  const tracked=(site.catalog||[]).filter((item:any)=>item.type==='product'&&item.trackInventory)
  const [itemId,setItemId]=useState(tracked[0]?.id||'')
  const [quantity,setQuantity]=useState('')
  const [reason,setReason]=useState('manual_adjustment')
  const [attempt,setAttempt]=useState<{fingerprint:string;id:string}|null>(null)
  const [busy,setBusy]=useState(false)
  const [error,setError]=useState('')
  useEffect(()=>{if(!tracked.some((item:any)=>item.id===itemId))setItemId(tracked[0]?.id||'')},[site.revision])

  const adjust=async()=>{
    const delta=Number(quantity)
    if(!itemId||!Number.isInteger(delta)||delta===0)return setError(es?'Selecciona un producto y usa una cantidad entera distinta de 0.':'Choose a product and use a non-zero whole number.')
    const fingerprint=JSON.stringify({siteId:site.siteId,itemId,delta,reason})
    const adjustmentId=attempt?.fingerprint===fingerprint?attempt.id:crypto.randomUUID()
    setAttempt({fingerprint,id:adjustmentId})
    setBusy(true);setError('')
    try{
      const result=await api('/.netlify/functions/client-v3-admin',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,action:'adjust_inventory',itemId,quantityDelta:delta,reason,adjustmentId})})
      if(result.site)setSite(result.site)
      confirmAction('inventory',es,'portal')
      setQuantity('');setAttempt(null)
    }catch(e){setError(e instanceof Error?e.message:'Inventory adjustment failed.')}finally{setBusy(false)}
  }

  return <PortalPanel className="ca-panel" data-training="inventory-adjustment"><header><h2>{es?'Ajuste de inventario':'Inventory adjustment'}</h2><p>{es?'Suma o resta existencias manualmente. Cada cambio queda guardado en el historial.':'Add or subtract stock manually. Every change is saved in the movement history.'}</p></header>{error&&<div className="ca-error">{error}</div>}{tracked.length===0?<p>{es?'Activa Track inventory en un producto para usar esta herramienta.':'Enable Track inventory on a product to use this tool.'}</p>:<div className="ca-grid"><label>{es?'Producto':'Product'}<select value={itemId} onChange={e=>setItemId(e.target.value)}>{tracked.map((item:any)=><option key={item.id} value={item.id}>{item.nameEn||item.name||item.nameEs} · {Number(item.inventory??0)}</option>)}</select></label><label>{es?'Cambio de unidades':'Quantity change'}<input type="number" step="1" value={quantity} onChange={e=>setQuantity(e.target.value)} placeholder="+5 / -2"/></label><label>{es?'Motivo':'Reason'}<select value={reason} onChange={e=>setReason(e.target.value)}><option value="manual_adjustment">{es?'Ajuste manual':'Manual adjustment'}</option><option value="restock">{es?'Reposición':'Restock'}</option><option value="damage">{es?'Daño/pérdida':'Damage/loss'}</option><option value="correction">{es?'Corrección':'Correction'}</option></select></label></div>} {tracked.length>0&&<button className="ca-save" disabled={busy} onClick={adjust}>{busy?(es?'Guardando…':'Saving…'):(es?'Aplicar ajuste':'Apply adjustment')}</button>}</PortalPanel>
}


export function IntegrationManagementPanel({site,setSite,lang,membership}:{site:any;setSite:(site:any)=>void;lang:Language;membership:any}){
  const api=useWorkspaceApi()

  const es=lang==='es'
  const [busy,setBusy]=useState('')
  const [message,setMessage]=useState('')
  const [error,setError]=useState('')
  const owner=(membership?.role||'owner')==='owner'||membership?.role==='admin'
  const disconnect=async(action:string,label:string)=>{
    if(!confirm(es?`¿Desconectar ${label} de este negocio?`:`Disconnect ${label} from this business?`))return
    setBusy(action);setMessage('');setError('')
    try{
      const result=await api('/.netlify/functions/client-integration-management',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,action})})
      if(result.site)setSite(result.site)
      setMessage(es?`${label} fue desconectado.`:`${label} was disconnected.`)
    }catch(e){setError(e instanceof Error?e.message:'Integration could not be disconnected.')}finally{setBusy('')}
  }
  const stripeConnected=Boolean(site.paymentRules?.stripeConnectedAccountId)
  const athPath=String(site.paymentRules?.ath?.publicPath||'').trim()
  const athConfigured=Boolean(site.paymentRules?.ath?.credentialsConfigured||athPath)
  const googleConnected=Boolean(site.googleCalendar?.connected)
  const businessEmailConnected=Boolean(site.businessEmail?.connected&&site.businessEmail?.provider==='google'&&site.businessEmail?.connectedEmail)
  const businessEmailAddress=String(site.businessEmail?.connectedEmail||'')
  return <PortalPanel className="ca-panel"><header><h2>{es?'Servicios conectados':'Connected services'}</h2><p>{es?'Administra cada servicio por separado.':'Manage each service separately.'}</p></header>{message&&<div className="ca-success">{message}</div>}{error&&<div className="ca-error">{error}</div>}<div className="ca-v3-table">
    <article><div><strong>{es?'Email del negocio':'Business email'}</strong><span>{businessEmailConnected?(es?`Conectado · ${businessEmailAddress}`:`Connected · ${businessEmailAddress}`):(es?'No conectado · correos operacionales pausados':'Not connected · operational emails paused')}</span><small>{es?'Confirmaciones, recordatorios, órdenes, formularios y reseñas salen desde la cuenta del negocio. Los emails de cuenta y seguridad de WebFactory permanecen separados.':'Confirmations, reminders, orders, forms, and review requests are sent from the business account. WebFactory account and security emails remain separate.'}</small><small>{es?'Google Calendar y el email del negocio requieren autorizaciones separadas. Una invitación de calendario no confirma el envío del correo con el código y PIN.':'Google Calendar and business email require separate authorizations. A calendar invitation does not confirm delivery of the email containing the code and PIN.'}</small></div><div>{owner&&<><p className="ca-note">{es?'Al conectar Gmail autorizas únicamente el envío de correos transaccionales desde la cuenta del negocio (gmail.send), no la lectura de tu bandeja. No usamos estos datos para entrenar modelos generales de IA. Consulta nuestra ':'Connecting Gmail authorizes sending transactional emails from the business account (gmail.send), not reading your inbox. We do not use this data to train generalized AI models. See our '}<a href="/privacy" target="_blank" rel="noreferrer">{es?'Política de Privacidad':'Privacy Policy'}</a>.</p><a className="ca-primary-link" href={`/.netlify/functions/business-email-google-start?siteId=${encodeURIComponent(site.siteId)}`}>{businessEmailConnected?(es?'Renovar autorización de Gmail':'Renew Gmail authorization'):(es?'Conectar Gmail / Google Workspace':'Connect Gmail / Google Workspace')}</a></>}{owner&&businessEmailConnected&&<button disabled={Boolean(busy)} onClick={()=>disconnect('disconnect_business_email',es?'Email del negocio':'Business email')}>{busy==='disconnect_business_email'?(es?'Desconectando…':'Disconnecting…'):(es?'Desconectar email':'Disconnect email')}</button>}</div></article>
    <article><div><strong>Google Calendar</strong><span>{googleConnected?(es?'Conectado':'Connected'):(es?'No conectado':'Not connected')}</span></div><div>{googleConnected&&<button disabled={Boolean(busy)} onClick={()=>disconnect('disconnect_google','Google Calendar')}>{busy==='disconnect_google'?(es?'Desconectando…':'Disconnecting…'):(es?'Desconectar':'Disconnect')}</button>}</div></article>
    <article className="ca-integration-stripe"><StripeConnection site={site} setSite={setSite} lang={lang} canConnect={owner}/>{stripeConnected&&owner&&<button disabled={Boolean(busy)} onClick={()=>disconnect('disconnect_stripe','Stripe')}>{busy==='disconnect_stripe'?(es?'Desconectando…':'Disconnecting…'):(es?'Desconectar Stripe':'Disconnect Stripe')}</button>}</article>
    <article><div><strong>ATH Móvil</strong><span>{site.paymentRules?.ath?.status==='connected'&&site.paymentRules?.methods?.ath?(es?'ATH Móvil conectado':'ATH Móvil connected'):site.paymentRules?.ath?.credentialsConfigured?(es?'Credenciales guardadas · Verificación pendiente':'Credentials saved · Verification pending'):athPath?(es?'Registro manual · API no conectada':'Manual recording · API not connected'):(es?'No conectado':'Not connected')}</span></div><div>{athConfigured&&owner&&<button disabled={Boolean(busy)} onClick={()=>disconnect('disconnect_ath','ATH Móvil')}>{busy==='disconnect_ath'?(es?'Desconectando…':'Disconnecting…'):(es?'Desconectar ATH Móvil':'Disconnect ATH Móvil')}</button>}</div></article>
  </div><AthConnection site={site} setSite={setSite} lang={lang} canConnect={owner}/><p className="ca-note">{es?'Desconectar un servicio elimina su vínculo con esta página. No elimina la cuenta que tengas directamente con el proveedor.':'Disconnecting removes the service link from this page. It does not delete your account with the external provider.'}</p></PortalPanel>
}

export function AccountLifecyclePanel({site,lang,membership,onPageDeleted,onAccountDeleted}:{site:any;lang:Language;membership:any;onPageDeleted:()=>Promise<void>|void;onAccountDeleted:()=>Promise<void>|void}){
  const api=useWorkspaceApi()

  const es=lang==='es'
  const owner=(membership?.role||'owner')==='owner'||membership?.role==='admin'
  const [busy,setBusy]=useState('')
  const [error,setError]=useState('')
  const dialog=useRef<HTMLDialogElement>(null)
  const [target,setTarget]=useState<'page'|'account'>('page')
  const [phrase,setPhrase]=useState('')
  const requiredPhrase=target==='page'?'DELETE PAGE':'DELETE ACCOUNT'
  const ask=(value:'page'|'account')=>{setTarget(value);setPhrase('');dialog.current?.showModal()}
  if(!owner)return null

  const deletePage=async()=>{
    const confirmation=phrase
    if(confirmation!=='DELETE PAGE')return
    setBusy('page');setError('')
    try{
      await api('/.netlify/functions/client-delete-account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete_site',siteId:site.siteId,confirmation})})
      await onPageDeleted()
    }catch(e){setError(e instanceof Error?e.message:'Page could not be deleted.');setBusy('')}
  }

  const deleteAccount=async()=>{
    const confirmation=phrase
    if(confirmation!=='DELETE ACCOUNT')return
    setBusy('account');setError('')
    try{
      await api('/.netlify/functions/client-delete-account',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({action:'delete_account',confirmation})})
      await onAccountDeleted()
    }catch(e){setError(e instanceof Error?e.message:'Account could not be deleted.');setBusy('')}
  }

  return <PortalPanel className="ca-panel ca-danger-zone"><header><h2>{es?'Zona de peligro':'Danger zone'}</h2><p>{es?'Estas acciones son permanentes. WebFactory cancela la suscripción del site antes de eliminarlo cuando corresponde.':'These actions are permanent. WebFactory cancels the site subscription before deletion when applicable.'}</p></header>{error&&<div className="ca-error">{error}</div>}<div className="ca-danger-actions"><article><div><strong>{es?'Eliminar esta página':'Delete this page'}</strong><span>{es?'Borra este website, comercio, citas, clientes, recibos, assets e integraciones. Tu login permanece si tienes otras páginas.':'Deletes this website, commerce data, bookings, customers, receipts, assets, and integrations. Your login remains if you have other pages.'}</span></div><button disabled={Boolean(busy)} onClick={()=>ask('page')}>{busy==='page'?(es?'Eliminando…':'Deleting…'):(es?'Eliminar página':'Delete page')}</button></article><article><div><strong>{es?'Eliminar mi cuenta WebFactory':'Delete my WebFactory account'}</strong><span>{es?'Elimina todas las páginas que posees, remueve tus accesos a otros negocios y elimina tu login de WebFactory.':'Deletes every page you own, removes your access to other businesses, and deletes your WebFactory login.'}</span></div><button disabled={Boolean(busy)} onClick={()=>ask('account')}>{busy==='account'?(es?'Eliminando…':'Deleting…'):(es?'Eliminar cuenta':'Delete account')}</button></article></div><dialog ref={dialog} className="wf-danger-dialog" aria-labelledby="wf-delete-title"><form onSubmit={event=>{event.preventDefault();if(phrase!==requiredPhrase)return;dialog.current?.close();void (target==='page'?deletePage():deleteAccount())}}>
    <span aria-hidden="true" className="wf-danger-mark"><svg aria-hidden="true" stroke="currentColor" strokeWidth="1.5" viewBox="0 0 24 24" fill="none">
                <path d="M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126zM12 15.75h.007v.008H12v-.008z" strokeLinejoin="round" strokeLinecap="round"></path>
              </svg></span><h2 id="wf-delete-title">{target==='page'?(es?'Eliminar esta página':'Delete this page'):(es?'Eliminar mi cuenta':'Delete my account')}</h2>
    <p>{target==='page'?(es?'Se eliminarán esta página y sus datos comerciales.':'This page and its business data will be deleted.'):(es?'Se eliminarán todas tus páginas y tu acceso a WebFactory.':'All pages you own and your WebFactory login will be deleted.')}</p>
    <label>{es?'Para confirmar, escribe ':'To confirm, type '}{requiredPhrase}<input value={phrase} onChange={e=>setPhrase(e.target.value)} autoComplete="off"/></label>
    <button disabled={phrase!==requiredPhrase||Boolean(busy)}>{target==='page'?(es?'Eliminar página':'Delete page'):(es?'Eliminar cuenta':'Delete account')}</button><button type="button" onClick={()=>dialog.current?.close()}>{es?'Cancelar':'Cancel'}</button>
  </form></dialog></PortalPanel>
}

