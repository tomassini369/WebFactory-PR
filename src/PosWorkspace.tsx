import {tableCount,tableName} from '../shared/tables.mjs'
import {VariantSheet} from './VariantPicker'
import {catalogProducts,priceRange,productKey,productName} from '../shared/variants.mjs'
import {couponDiscount,type CouponTerms} from '../shared/coupons.mjs'
import PosPoints,{usePosPoints} from './PosPoints'
import './coupons.css'
import {formatPhone} from './phone-format'
import {startVisiblePolling} from './visible-polling'
import {useWorkspaceFetch,useWorkspacePaused} from './training/workspace-services'
import {usePractice} from './training/practice-context'
import { useEffect,useLayoutEffect,useRef, useState, type CSSProperties, type ReactNode } from 'react'
import { Search, ShoppingBag, Scissors, CalendarPlus, LayoutGrid, Plus, Minus, Trash2, CreditCard, Receipt, ArrowLeft, ArrowRight, ShieldCheck, Settings2, Wallet, X } from 'lucide-react'
import { Input } from './components/ui/input'
import { PortalPanel } from './PortalPanel'
import PagedList from './PagedList'
import FullscreenAction from './FullscreenAction'
import CopyButton from './CopyButton'
import KioskCheckoutQR from './KioskCheckoutQR'
import {hasModifiers,lineKey,lineUnitCents,unitsOf} from '../shared/modifiers.mjs'
import {posLineLimit,posLineName,posSoldOut, estimatePosTotals, posBrandPair, posItemName, posQuantityLimit, type PosItem, type PosLine } from './pos-domain'
import {useOptionalDashboardAppearance} from './glassy-dashboard/Appearance'
import './pos-workspace.css'
import './glassy-dashboard/sales-material.css'
import './customer-display.css'
import './pos-screen.css'
import PosCustomerDisplay from './PosCustomerDisplay'
import {posCapabilities,posOperations,type PosOperations} from '../netlify/lib/pos-capabilities.mjs'
import {posProfileCopy} from './pos-profile'

type Language='es'|'en'
type Destination='orders'|'payments'|'catalog'|'bookings'|'kitchen'|'team'|'settings'|'appearance'
type Attempt={id:string;kind:'direct'|'card';transactionId?:string}
type Remote={transactionId:string;checkoutUrl:string}
type Status={buyerPaying?:boolean;manualCents?:number;splitMethod?:string;paymentStatus:string;status:string;receiptId:string;amountTotal:number}
type Props={site:any;lang:Language;operations?:PosOperations;operator:{id:string;email:string;name:string;role:string;permissions?:Record<string,boolean>};onSaleComplete?:()=>void;onNavigate?:(tab:Destination)=>void;canNavigate?:(tab:Destination)=>boolean;register?:ReactNode;onExit?:()=>void;onHelp?:()=>void;notice?:ReactNode}
class PosError extends Error { constructor(message:string,public status:number){super(message)} }
async function posRequest(fetch:ReturnType<typeof useWorkspaceFetch>,url:string,options?:RequestInit){
 const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),15000)
 try{
 const response=await fetch(url,{credentials:'include',cache:'no-store',...options,signal:options?.signal||controller.signal})
 const result=await response.json()
 if(!response.ok||result.ok===false)throw new PosError(result.message||'Request failed.',response.status)
 return result
 }finally{clearTimeout(timer)}
}
const money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
const cents=(value:string)=>value.trim()===''?0:/^\d+(?:\.\d{0,2})?$/.test(value)?Math.round(Number(value)*100):NaN
export default function PosWorkspace({site,lang,operator,operations=posOperations(),onSaleComplete,onNavigate,canNavigate,register,onExit,onHelp,notice}:Props){
 const appearance=useOptionalDashboardAppearance();
 const workspaceFetch=useWorkspaceFetch(),practice=usePractice(),workspacePaused=useWorkspacePaused()
 const request=(url:string,options?:RequestInit)=>posRequest(workspaceFetch,url,options)
 const es=lang==='es',t=(a:string,b:string)=>es?a:b
 const available:PosItem[]=(site.catalog||[]).filter((item:PosItem)=>item.active!==false)
 const [cart,setCart]=useState<PosLine[]>(()=>practice?.ui.pos?.cart||[]),[search,setSearch]=useState(practice?.ui.pos?.search||''),[category,setCategory]=useState('all')
 const [customer,setCustomer]=useState({name:'',email:'',phone:''}),[discount,setDiscount]=useState(''),[tip,setTip]=useState('')
 const [cashPart,setCashPart]=useState('')
 const stripeAvailable=Boolean(site.paymentRules?.methods?.stripe&&(site.paymentRules?.stripeConnectedAccountId||site.paymentRules?.stripeReady))
 const [method,setMethod]=useState(practice||!stripeAvailable?'cash':'stripe_qr'),[busy,setBusy]=useState(false),[error,setError]=useState(''),[receiptId,setReceiptId]=useState<string>(practice?.ui.pos?.receiptId||'')
 const [showQr,setShowQr]=useState(false),[displayPaired,setDisplayPaired]=useState(false)
 // Narrow screens show one part at a time; wide ones show them side by side.
 const [view,setView]=useState<'catalog'|'sale'|'details'>('catalog'),[drawer,setDrawer]=useState<''|'cash'|'tools'>('')
 const layout=useRef<HTMLDivElement>(null),opener=useRef<HTMLElement|null>(null),closer=useRef<HTMLButtonElement>(null)
 useLayoutEffect(()=>{
  // The portal frame is isolated from our styles; tell it this screen takes all the room, like the chat.
  const portal=layout.current?.closest<HTMLElement>('.wf-original-workspace')
  if(!portal)return
  portal.dataset.wfChat='list'
  return()=>{delete portal.dataset.wfChat}
 },[])
 useEffect(()=>{
  // The guide asks for a control that is in a part not on screen.
  const screen=layout.current?.parentElement
  const reveal=(event:Event)=>{const part=(event.target as Element).closest<HTMLElement>('[data-pos-part]')?.dataset.posPart;if(part==='tools'||part==='cash')setDrawer(part);else if(part){setDrawer('');setView(part as 'catalog')}}
  screen?.addEventListener('wf-reveal',reveal);return()=>screen?.removeEventListener('wf-reveal',reveal)
 },[])
 const openDrawer=(next:'cash'|'tools',button:HTMLElement)=>{opener.current=button;setDrawer(current=>current===next?'':next)}
 const closeDrawer=()=>{setDrawer('');requestAnimationFrame(()=>opener.current?.focus())}
 useEffect(()=>{if(drawer)closer.current?.focus({preventScroll:true})},[drawer])
 const [remote,setRemote]=useState<Remote|null>(null),[status,setStatus]=useState<Status|null>(null)
 // The code opens in the center, with nothing else to touch until it is paid or cancelled.
 // With a customer screen paired the code is already there: the cashier keeps the sale and a small status.
 const paying=useRef<HTMLDivElement>(null)
 useEffect(()=>{if(remote){setDrawer('');setView('sale');}},[remote])
 useEffect(()=>{if(remote&&showQr)requestAnimationFrame(()=>paying.current?.focus({preventScroll:true}))},[remote,showQr])
 const storageKey=`wf-pos-active:${site.siteId}:${operator.id}`
 const [attempt,setAttempt]=useState<Attempt|null>(()=>{try{const value=JSON.parse(sessionStorage.getItem(storageKey)||'null');return value&&/^[a-zA-Z0-9_-]{8,120}$/.test(value.id)&&['direct','card'].includes(value.kind)?value:null}catch{return null}})
 const [displayAttempt,setDisplayAttempt]=useState('')
 useEffect(()=>{practice?.setUi('pos',{cart,search,receiptId})},[practice,cart,search,receiptId])
 const tables=tableCount(site),[table,setTable]=useState(0)
 const gate=useRef(false),snapshot=useRef<Record<string,unknown>|null>(null),cartRef=useRef<HTMLElement>(null)
 const [locationId,setLocationId]=useState(site.business?.locations?.[0]?.id||'')
 // Whoever collects payments may name anyone on their list. It starts on their own profile, or on nobody.
 const people:{id:string;name?:string;active?:boolean}[]=(site.employees||[]).filter((person:any)=>person.active!==false)
 const manages=['owner','admin'].includes(operator.role),team:typeof people=manages?people:site.posTeam||people
 const own=manages?'':people[0]?.id||''
 const [attended,setAttended]=useState(own)
 const [coupon,setCoupon]=useState<CouponTerms&{oncePerCustomer:boolean}|null>(null),[couponText,setCouponText]=useState('')
 const canCollect=['owner','admin'].includes(operator.role)||operator.permissions?.collect===true
 const canAdjust=['owner','admin'].includes(operator.role)
 const [restoringDisplay,setRestoringDisplay]=useState(false)
 const locked=restoringDisplay||busy||Boolean(attempt)||Boolean(remote)||!operations.cashierEnabled
 const capabilities=posCapabilities(site,operations),profileCopy=posProfileCopy(capabilities,lang)
 const cartSubtotal=estimatePosTotals(available,cart,0,0,site.taxConfig).subtotal,couponCents=couponDiscount(coupon,cartSubtotal)
 const points=usePosPoints({siteId:site.siteId,customer,subtotal:cartSubtotal,request,active:!practice,refresh:error})
 const totals=estimatePosTotals(available,cart,coupon?couponCents:points.using?points.cents:canAdjust?cents(discount):0,canAdjust?cents(tip):0,site.taxConfig)
 const applyCoupon=async()=>{
  if(gate.current||locked||!couponText.trim())return
  gate.current=true;setBusy(true);setError('')
  try{const result=await request('/.netlify/functions/client-coupons',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,action:'check',code:couponText})});setCoupon(result.coupon);setCouponText('');setDiscount('')}
  catch(e){setError(e instanceof Error?e.message:t('No se pudo revisar el cupón.','The coupon could not be checked.'))}
  finally{gate.current=false;setBusy(false)}
 }
 const itemName=(item:PosItem)=>posItemName(item,lang)
 const normalized=search.trim().normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
 const filtered=available.filter(item=>(category==='all'||item.type===category)&&`${itemName(item)} ${es?item.descriptionEs||item.descriptionEn||item.description||'':item.descriptionEn||item.description||item.descriptionEs||''}`.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().includes(normalized))
 const lines=cart.map(line=>({line,item:available.find(item=>item.id===line.id)}))
 const brand=posBrandPair(site.design?.secondary||'')
 const businessName=es?site.business?.nameEs||site.business?.nameEn||site.business?.name:site.business?.nameEn||site.business?.name||site.business?.nameEs
 const asset=(key:string)=>`/.netlify/functions/client-asset?siteId=${encodeURIComponent(site.siteId)}&key=${encodeURIComponent(key)}`
 const saveAttempt=(value:Attempt|null)=>{try{if(value)sessionStorage.setItem(storageKey,JSON.stringify(value));else sessionStorage.removeItem(storageKey)}catch{if(value)throw new Error(t('No se pudo proteger el intento de venta. Habilita almacenamiento de sesión antes de cobrar.','The sale attempt could not be protected. Enable session storage before charging.'))}setAttempt(value)}
 const change=(line:PosLine,quantity:number)=>{if(locked)return;const item=available.find(x=>x.id===line.id),key=lineKey(line);if(!item)return;setError('');setReceiptId('');setDisplayAttempt('');setCart(current=>quantity<=0?current.filter(x=>lineKey(x)!==key):current.map(x=>lineKey(x)===key?{...x,quantity:Math.min(posLineLimit(item,current,x),Math.max(1,Math.floor(quantity)))}:x))}
 const [choosing,setChoosing]=useState('')
 // Sizes and colors of one product share a card; the search may match only some of them.
 const products=catalogProducts(available),shownKeys=new Set(filtered.map(productKey)),shownProducts=products.filter(group=>shownKeys.has(group.key)),choice=products.find(group=>group.key===choosing&&(group.hasVariants||hasModifiers(group.item)))
 const soldOut=(item:PosItem)=>posSoldOut(item,cart)
 const add=(item:PosItem,modifiers:string[]=[])=>{if(locked||posQuantityLimit(item)===0)return;setError('');setReceiptId('');setDisplayAttempt('');const line:PosLine={id:item.id,quantity:1,...(modifiers.length?{modifiers}:{})},key=lineKey(line);setCart(current=>{const found=current.find(x=>lineKey(x)===key),limit=posLineLimit(item,current,line);return found?current.map(x=>x===found?{...x,quantity:Math.min(limit,x.quantity+1)}:x):current.length<50&&limit>0?[...current,line]:current})}
 const clearAttempt=()=>{saveAttempt(null);snapshot.current=null;setRemote(null);setStatus(null);setShowQr(false);setDisplayAttempt('')}
 const finish=(id:string)=>{clearAttempt();setCashPart('');setCart([]);setCustomer({name:'',email:'',phone:''});setDiscount('');setTip('');setTable(0);setAttended(own);setCoupon(null);setCouponText('');setReceiptId(id);setView('catalog');onSaleComplete?.()}
 useEffect(()=>{
  if (!cart.length) setCashPart('')
 },[cart.length])
 const mixedQr = method==='cash_qr'||method==='ath_qr'
 const usesQr = mixedQr||method==='stripe_qr'
 const submit=async(kind:'direct'|'card')=>{
  if(!operations.cashierEnabled)return setError(t('El POS está deshabilitado. Verifica los pagos pendientes desde el historial.','POS is disabled. Review pending payments in History.'))
  if(gate.current||remote)return
  if(attempt&&(attempt.kind!==kind||!snapshot.current))return
  if(!attempt&&(!cart.length||totals.invalid))return setError(t('Revisa artículos, existencias y cantidades antes de cobrar.','Check items, stock and amounts before charging.'))
  if(kind==='card'&&!attempt&&(customer.name.trim()||customer.email.trim())&&(!customer.name.trim()||! /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(customer.email)))return setError(t('Escribe nombre y email válido, o deja los dos vacíos y el cliente los pondrá en su celular.','Enter a name and a valid email, or leave both empty and the customer adds them on their phone.'))
  const split = method === 'cash_ath' && kind === 'direct'
  const cash = cents(cashPart)
  if (mixedQr && !attempt && (!Number.isSafeInteger(cash)||cash<=0||totals.total-cash<50)) return setError(t('Revisa el importe. El mínimo por QR es $0.50.','Check the amount. QR minimum is $0.50.'))
  if (split && !attempt && (!Number.isSafeInteger(cash) || cash <= 0 || cash >= totals.total)) {
   return setError(t('El efectivo debe ser mayor que cero y menor que el total.', 'Cash must be greater than zero and less than the total.'))
  }
  if(kind==='direct'&&!attempt&&!confirm(practice?t('¿Completar el cobro de ejemplo? No se recibe dinero ni se registra una venta real.','Complete the sample payment? No money is received and no real sale is recorded.'):split?t(`¿Recibiste ${money(cash)} en efectivo y verificaste ${money(totals.total-cash)} en ATH Móvil?`,`Did you receive ${money(cash)} in cash and verify ${money(totals.total-cash)} in ATH Móvil?`):t('¿Confirmas que recibiste el pago presencial? ATH Móvil manual no se verifica automáticamente.','Confirm you received the in-person payment. Manual ATH Móvil is not verified automatically.')))return
  gate.current=true;setBusy(true);setError('')
  try{
   const current=attempt||{id:crypto.randomUUID(),kind}
   setDisplayAttempt(current.id)
   if(kind==='direct'&&!canCollect){setError(t('El Dueño debe autorizar el cobro presencial.','The Owner must authorize in-person collection.'));return}
   if(!attempt){snapshot.current={siteId:site.siteId,locationId,items:cart,customer,discountCents:coupon||points.using?0:totals.discount,...(points.using?{points:points.points,pointsCents:points.cents}:{}),...(couponCents>0?{couponCode:coupon!.code,couponCents}:{}),tipCents:totals.tip,...(kind==='direct'?{paymentMethod:method,...(split?{cashCents:cash,athCents:totals.total-cash}:{})}:{}),...(attended&&!practice?{employeeId:attended}:{}),...(table&&table<=tables?{tableNumber:table}:{}),...(mixedQr?{manualCents:cash,stripeCents:totals.total-cash,splitMethod:method==='cash_qr'?'cash':'manual_ath'}:{}),saleAttemptId:current.id};saveAttempt(current)}
   const result=await request(kind==='card'?'/.netlify/functions/client-pos-checkout':'/.netlify/functions/client-pos-sale-idempotent',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(snapshot.current)})
   if(kind==='card'){saveAttempt({...current,transactionId:result.transactionId});setRemote({transactionId:result.transactionId,checkoutUrl:result.checkoutUrl});setStatus(null);setShowQr(!displayPaired)}else finish(result.receiptId||'')
  }catch(e){setError(e instanceof Error?e.message:t('No se pudo confirmar la venta.','The sale could not be confirmed.'));if(!attempt&&e instanceof PosError&&[400,401,403].includes(e.status)){clearAttempt()}}
  finally{gate.current=false;setBusy(false)}
 }
 const cancelPending=async()=>{
  if(gate.current||!attempt||attempt.kind!=='card'||!confirm(t('¿Cancelar este pago pendiente? Se verificará antes de liberar la venta.','Cancel this pending payment? Its status will be verified first.')))return;
  gate.current=true;setBusy(true);setError('');
  try{await request('/.netlify/functions/client-pos-cancel',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,transactionId:attempt.transactionId||`txn_pos_${attempt.id}`})});clearAttempt();onSaleComplete?.()}catch(e){setError(e instanceof Error?e.message:'Error')}finally{gate.current=false;setBusy(false)}
 }
 const verify=async()=>{
  if(gate.current||!attempt)return
  gate.current=true;setBusy(true);setError('')
  try{
   if(attempt.kind==='direct'){
    const result=await request(`/.netlify/functions/client-pos-attempt-status?siteId=${encodeURIComponent(site.siteId)}&saleAttemptId=${encodeURIComponent(attempt.id)}`)
    if(result.status==='completed')finish(result.receiptId||'')
    else setError(t('El servidor todavía no confirma la venta. Reintenta el mismo intento o revisa Órdenes antes de iniciar otra.','The server has not confirmed this sale. Retry the same attempt or review Orders before starting another.'))
   }else{
    const transactionId=attempt.transactionId||`txn_pos_${attempt.id}`
    const result=await request(`/.netlify/functions/client-pos-status?siteId=${encodeURIComponent(site.siteId)}&transactionId=${encodeURIComponent(transactionId)}`)
    setStatus(result.transaction)
    if(result.transaction.paymentStatus==='paid')finish(result.transaction.receiptId||'')
    else if(['expired','cancelled','payment_failed'].includes(result.transaction.status)){clearAttempt();onSaleComplete?.()}
   }
  }catch(e){setError(e instanceof Error?e.message:t('No se pudo verificar el pago.','Payment could not be verified.'))}
  finally{gate.current=false;setBusy(false)}
 }
 useEffect(()=>{
  if(practice||workspacePaused||!operations.cashierEnabled)return
  const polling=startVisiblePolling(signal=>request('/.netlify/functions/client-customer-display',{method:'POST',signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,action:'keepalive'})}),300000,{timeoutMs:15000,wakeIntervalMs:5000})
  return()=>polling.stop()
 },[site.siteId,practice,workspacePaused,operations.cashierEnabled])
 useEffect(()=>{
  if(!attempt||attempt.kind!=='card'||workspacePaused)return
  const polling=startVisiblePolling(verify,5000)
  return()=>polling.stop()
 },[attempt?.id,attempt?.transactionId,workspacePaused])
 return <PortalPanel id="pos-screen" className="ca-panel pos-workspace gd-sales" data-card-depth={appearance?.prefs.cardDepth||'soft'} data-button-depth={appearance?.prefs.buttonDepth||'soft'} data-motion={appearance?.prefs.motion===0?'none':'subtle'} style={{'--glass-opacity':`${Math.round((appearance?.prefs.alpha||.76)*100)}%`,'--pos-primary':/^#[a-f\d]{6}$/i.test(site.design?.primary||'')?site.design!.primary:'#0b1529','--pos-brand':brand.background,'--pos-brand-ink':brand.foreground} as CSSProperties}>
  <header className="pos-heading">{onExit&&<button type="button" className="pos-exit" aria-label={t('Salir del POS','Leave the POS')} onClick={onExit}><ArrowLeft aria-hidden="true"/></button>}<div className="pos-identity">{site.business?.logoAssetKey&&<img src={asset(site.business.logoAssetKey)} alt=""/>}<div><small>WEBFACTORY POS 2.0 · {profileCopy.name}</small><h2>{businessName||site.slug}</h2><p>{profileCopy.hint}</p></div></div>
   <nav className="pos-heading-actions" aria-label={t('Herramientas del POS','POS tools')}>{register&&<button type="button" aria-expanded={drawer==='cash'} aria-controls="pos-cash" onClick={event=>openDrawer('cash',event.currentTarget)}><Wallet aria-hidden="true"/><span>{t('Caja','Cash register')}</span></button>}<button type="button" className="pos-workspace-options" aria-expanded={drawer==='tools'} aria-controls="pos-tools" onClick={event=>openDrawer('tools',event.currentTarget)}><Settings2 aria-hidden="true"/><span>{t('Herramientas','Tools')}</span></button>{!practice&&<FullscreenAction lang={lang} compact/>}</nav></header>
  <div className="pos-alerts" inert={Boolean(remote&&showQr)}>{notice}
  {!operations.cashierEnabled&&<div className="pos-pending" role="status"><strong>{t('POS del cajero deshabilitado','Cashier POS disabled')}</strong><p>{t('El historial y la verificación de pagos pendientes siguen disponibles. Un administrador puede habilitar nuevas ventas desde Ajustes del negocio.','History and pending-payment verification remain available. The Owner can enable new sales in Business settings.')}</p>{canNavigate?.('settings')&&onNavigate&&<button onClick={()=>onNavigate('settings')}>{t('Abrir ajustes del POS','Open POS settings')}</button>}</div>}
  {!remote&&error&&<div className="ca-error" role="alert">{error}</div>}
  {receiptId&&<div className="ca-success" role="status">{practice?t('Práctica completada. Recibo de ejemplo: ','Practice completed. Sample receipt: '):t('Venta confirmada por el servidor. Recibo: ','Sale confirmed by the server. Receipt: ')}{receiptId}</div>}
  {!remote&&attempt?.kind==='card'&&<button disabled={busy} onClick={cancelPending}>{t('Cancelar pago pendiente','Cancel pending payment')}</button>}{attempt&&<div className="pos-pending" role="status"><strong>{t('Venta protegida · no inicies otro cobro','Protected sale · do not start another charge')}</strong><p>{t('Se conserva el mismo identificador durante reintentos y al regresar a esta pestaña. Verifica el resultado antes de cambiar la venta.','The same identifier is kept for retries and when returning to this tab. Verify the result before changing this sale.')}</p>{!remote&&<button disabled={busy} onClick={verify}>{t('Verificar resultado en servidor','Check server result')}</button>}{snapshot.current&&!remote&&<button disabled={busy} onClick={()=>submit(attempt.kind)}>{t('Reintentar el mismo intento','Retry same attempt')}</button>}</div>}
  </div>
  <div className="pos-sale-layout" ref={layout} data-view={view} inert={Boolean(drawer||remote&&showQr)}><section className="pos-catalog" data-pos-part="catalog"><div className="pos-catalog-heading"><h3>{profileCopy.catalog}</h3><span>{shownProducts.length} {t('disponibles','available')}</span></div><label className="pos-search"><Search aria-hidden="true"/><span className="pos-sr-only">{t('Buscar productos y servicios','Search products and services')}</span><Input type="search" value={search} onChange={e=>setSearch(e.target.value)} placeholder={profileCopy.search}/></label><div className="pos-categories" role="group" aria-label={t('Filtrar catálogo','Filter catalog')}>{[{id:'all',name:t('Todo','All'),Icon:LayoutGrid},...(capabilities.serviceFirst?[{id:'service',name:profileCopy.services,Icon:Scissors},{id:'product',name:profileCopy.products,Icon:ShoppingBag}]:[{id:'product',name:profileCopy.products,Icon:ShoppingBag},{id:'service',name:profileCopy.services,Icon:Scissors}])].filter(group=>group.id==='all'||available.some(item=>item.type===group.id)).map(({id,name,Icon})=><button key={id} aria-pressed={category===id} onClick={()=>setCategory(id)}><Icon aria-hidden="true"/>{name}</button>)}</div>
   {filtered.length===0?<div className="pos-empty" role="status"><ShoppingBag aria-hidden="true"/><h3>{available.length?t('No hay coincidencias','No matches'):t('Tu catálogo está vacío','Your catalog is empty')}</h3><p>{available.length?t('Cambia la búsqueda o selecciona otra categoría.','Change the search or choose another category.'):t('Guarda productos o servicios activos desde Catálogo para vender aquí.','Save active products or services in Catalog to sell here.')}</p>{available.length>0&&<button onClick={()=>{setSearch('');setCategory('all')}}>{t('Limpiar filtros','Clear filters')}</button>}</div>:<PagedList className="pos-product-grid" lang={lang} count={shownProducts.length} label={t('Páginas del catálogo','Catalog pages')}>{shownProducts.map(({key,item,rows,hasVariants})=>{const quantity=rows.reduce((sum,row)=>sum+unitsOf(cart,row.id),0);const limit=rows.reduce((sum,row)=>sum+posQuantityLimit(row),0),name=hasVariants?productName(item,lang):itemName(item),{min,max}=priceRange(rows),choose=hasVariants||hasModifiers(item),price=(min!==max?t('Desde ','From '):'')+money(Math.round(min*100));return <button className="pos-product" key={key} data-variants={choose||undefined} aria-haspopup={choose?'dialog':undefined} disabled={locked||rows.every(soldOut)||cart.length>=50&&!quantity} onClick={()=>choose?setChoosing(key):add(item)} aria-label={`${choose?t('Elegir','Choose'):t('Añadir','Add')} ${name} · ${price}`}><div className="pos-product-photo">{item.imageAssetKey?<img src={asset(item.imageAssetKey)} alt="" loading="lazy" onError={e=>{e.currentTarget.style.visibility='hidden'}}/>:item.type==='service'?<Scissors aria-hidden="true"/>:<ShoppingBag aria-hidden="true"/>}{quantity>0&&<span className="pos-product-count">{quantity}</span>}</div><div className="pos-product-info"><small>{item.type==='service'?t('Servicio','Service'):t('Producto','Product')}</small><strong>{name}</strong><div><b>{price}</b><Plus aria-hidden="true"/></div><span>{limit===0?t('Agotado','Sold out'):hasVariants?`${rows.length} ${t('opciones','options')}`:item.type==='product'&&item.trackInventory&&item.inventory!=null?`${item.inventory} ${t('en stock','in stock')}`:item.requiresAppointment?t('Citas en Reservaciones','Appointments in Bookings'):choose?t('Elegir extras','Choose extras'):t('Añadir a la venta','Add to sale')}</span></div></button>})}</PagedList>}
  </section>
  <nav className="pos-views" aria-label={t('Partes de la venta','Parts of the sale')}>{([['catalog',t('Catálogo','Catalog')],['sale',t('Venta','Sale')],['details',t('Cliente','Customer')]] as const).map(([id,name])=><button key={id} type="button" data-view={id} aria-pressed={view===id} onClick={()=>setView(id)}>{name}{id==='sale'&&cart.length>0&&<b>{cart.reduce((sum,line)=>sum+line.quantity,0)} · {totals.invalid?'—':money(totals.total)}</b>}</button>)}</nav>
  <section className="pos-details" data-pos-part="details" aria-label={t('Cliente y descuentos','Customer and discounts')}>{site.business?.locations?.length>0&&<label>{t('Sucursal de venta','Sale branch')}<select value={locationId} disabled={locked} onChange={event=>setLocationId(event.target.value)}>{site.business.locations.map((location:any)=><option key={location.id} value={location.id}>{location.name}</option>)}</select></label>}<fieldset disabled={locked} className="pos-fields"><legend>{t('Detalles de la venta','Sale details')}</legend>{!practice&&team.length>0&&<label>{t('¿Quién atendió?','Who attended?')}<select value={attended} onChange={event=>setAttended(event.target.value)}><option value="">{t('Sin asignar','Not assigned')}</option>{team.map(person=><option key={person.id} value={person.id}>{person.name||person.id}</option>)}</select></label>}{!practice&&<div className="pos-coupon">{coupon?<><div><strong>{t('Cupón','Coupon')} {coupon.code} · {coupon.kind==='percent'?`${coupon.value}%`:money(coupon.value)}</strong><button type="button" onClick={()=>{setCoupon(null);setError('')}}>{t('Quitar cupón','Remove coupon')}</button></div>
   {cart.length>0&&totals.subtotal<coupon.minimumCents&&<p className="pos-note" role="status">{t(`Faltan ${money(coupon.minimumCents-totals.subtotal)} para usarlo. Todavía no descuenta.`,`${money(coupon.minimumCents-totals.subtotal)} more to use it. No discount yet.`)}</p>}
   {coupon.oncePerCustomer&&!customer.email.trim()&&!customer.phone.trim()&&<p className="pos-note">{t('Escribe el email o teléfono del cliente: es una vez por cliente.','Enter the customer email or phone: it is once per customer.')}</p>}</>
   :<><label htmlFor="pos-coupon-code">{t('Cupón','Coupon')}</label><div><Input id="pos-coupon-code" disabled={points.using} autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={30} value={couponText} onChange={e=>setCouponText(e.target.value)} onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();void applyCoupon()}}}/><button type="button" disabled={!couponText.trim()} onClick={()=>void applyCoupon()}>{t('Aplicar','Apply')}</button></div></>}</div>}{canAdjust?<div className="pos-adjustments"><label>{t('Descuento $','Discount $')}<Input type="text" inputMode="decimal" disabled={Boolean(coupon)||points.using} placeholder="0.00" value={discount} onChange={e=>setDiscount(e.target.value)}/></label><label>{t('Propina $','Tip $')}<Input type="text" inputMode="decimal" placeholder="0.00" value={tip} onChange={e=>setTip(e.target.value)}/></label></div>:<p className="pos-note">{t('Descuentos y propinas requieren el Dueño.','Discounts and tips require the Owner.')}</p>}<section className="pos-customer-info" aria-label={t('Información del cliente','Customer Info')}><h3>{t('Información del cliente','Customer Info')}</h3>{usesQr&&!practice&&<p className="pos-note">{t('Opcional con QR: el cliente pone sus datos en su celular.','Optional with QR: customers add their details on their phone.')}</p>}<label>{t('Nombre','Name')}<Input autoComplete="off" value={customer.name} onChange={e=>setCustomer({...customer,name:e.target.value})}/></label><label>Email<Input type="email" autoComplete="off" value={customer.email} onChange={e=>setCustomer({...customer,email:e.target.value})}/></label><label>{t('Teléfono','Phone')}<Input type="tel" autoComplete="off" value={customer.phone} onChange={e=>setCustomer({...customer,phone:formatPhone(e.target.value)})}/></label><PosPoints state={points} lang={lang} blocked={Boolean(coupon)||totals.discount>0}/></section></fieldset></section>
  <aside data-pos-part="sale" className="pos-order" ref={cartRef} tabIndex={-1} aria-label={t('Venta actual','Current sale')}><div className="pos-order-heading"><div><small>{t('CHECKOUT','CHECKOUT')}</small><h3>{t('Venta actual','Current sale')}</h3></div>{tables>0?<select name="table" className="pos-table" aria-label={t('Mesa','Table')} disabled={locked} data-chosen={table>0||undefined} value={table<=tables?table:0} onChange={event=>setTable(Number(event.target.value))}><option value={0}>{t('Sin mesa','No table')}</option>{Array.from({length:tables},(_,index)=><option key={index} value={index+1}>{tableName(index+1,lang)}</option>)}</select>:<ShoppingBag aria-hidden="true"/>}</div>{lines.length===0?<p className="pos-order-empty">{t('Selecciona productos o servicios del catálogo para empezar.','Select catalog products or services to begin.')}</p>:<PagedList className="pos-order-lines" lang={lang} count={lines.length} label={t('Páginas de la venta','Sale pages')}>{lines.map(({line,item})=>{const name=item?posLineName(item,line,lang):line.id;return <article key={lineKey(line)}><div><strong>{item?name:t('Artículo no disponible','Unavailable item')}</strong><span>{item?money(lineUnitCents(item,line)*line.quantity):'—'}</span></div><div className="pos-quantity" role="group" aria-label={name}><button disabled={locked} aria-label={t('Restar','Decrease')+' '+name} onClick={()=>change(line,line.quantity-1)}><Minus aria-hidden="true"/></button><output aria-label={t('Cantidad','Quantity')}>{line.quantity}</output><button disabled={locked||!item||line.quantity>=posLineLimit(item,cart,line)} aria-label={t('Sumar','Increase')+' '+name} onClick={()=>change(line,line.quantity+1)}><Plus aria-hidden="true"/></button><button disabled={locked} aria-label={t('Quitar','Remove')+' '+name} onClick={()=>{if(!locked)setCart(current=>current.filter(x=>lineKey(x)!==lineKey(line)))}}><Trash2 aria-hidden="true"/></button></div></article>})}</PagedList>}
   <fieldset disabled={locked} className="pos-fields pos-payment"><legend>{t('Pago','Payment')}</legend><label>{t('Método de pago','Payment method')}<select value={method} onChange={e=>{setMethod(e.target.value);setCashPart('');setError('')}}><option value="cash">Cash</option><option value="manual_ath">ATH Móvil Manual</option>{!practice&&canCollect&&<option value="cash_ath">{t('Efectivo + ATH Móvil','Cash + ATH Móvil')}</option>}{!practice&&stripeAvailable&&canCollect&&<><option value="cash_qr">{t('Efectivo + QR','Cash + QR')}</option><option value="ath_qr">ATH Móvil + QR</option></>}<option value="stripe_qr" disabled={!stripeAvailable}>{t('Pago con QR','QR payment')}</option></select></label>
   {(mixedQr||method==='cash_ath')&&<label>{method==='ath_qr'?'ATH Móvil':t('Parte en efectivo','Cash portion')}
    <input inputMode="decimal" value={cashPart} onChange={e=>setCashPart(e.target.value)} />
    <span aria-live="polite">{mixedQr?'QR':'ATH Móvil'} · {cents(cashPart)>0&&cents(cashPart)<totals.total?money(totals.total-cents(cashPart)):'—'}</span>
   </label>}</fieldset>
   <dl className="pos-totals" aria-live="polite"><div><dt>Subtotal</dt><dd>{money(totals.subtotal)}</dd></div><div><dt>{t('Descuento','Discount')}</dt><dd>−{money(totals.discount)}</dd></div><div><dt>{site.taxConfig?.pricesIncludeTax?t('IVU incluido · estimado','Included tax · estimated'):t('IVU estimado','Estimated tax')}</dt><dd>{money(totals.tax)}</dd></div><div><dt>{t('Propina','Tip')}</dt><dd>{money(totals.tip)}</dd></div><div className="pos-grand-total"><dt>{t('Total estimado','Estimated total')}</dt><dd>{totals.invalid?'—':money(totals.total)}</dd></div></dl>
   {totals.invalid&&<p className="ca-error" role="alert">{t('Revisa las existencias, cantidades y opciones. Usa importes positivos con hasta dos decimales.','Check stock, quantities and choices. Use positive amounts with up to two decimal places.')}</p>}
   {!canCollect&&<p className="pos-note" role="note">{t('El Dueño debe autorizar por separado el registro de cobros presenciales. Puedes preparar la venta.','The Owner must separately authorize recording in-person payments. You can prepare the sale.')}</p>}
   <div className="pos-checkout-actions"><button data-training="pos-pay" className="pos-primary" disabled={locked||!cart.length||totals.invalid||(usesQr?!stripeAvailable:!canCollect)} aria-busy={busy} onClick={()=>submit(usesQr?'card':'direct')}>{busy?t('Procesando…','Processing…'):usesQr?t('Pagar con QR','Pay by QR'):practice?t('Completar cobro de práctica','Complete practice payment'):t('Registrar pago recibido','Record received payment')}<ArrowRight aria-hidden="true"/></button>{stripeAvailable?!usesQr&&method!=='cash_ath'&&<button disabled={locked||!cart.length||totals.invalid} onClick={()=>submit('card')}><CreditCard aria-hidden="true"/>{t('Pagar con QR','Pay by QR')}</button>:<p className="pos-note">{t('Conecta Stripe en Pagos para crear un checkout de tarjeta.','Connect Stripe in Payments to create a card checkout.')}</p>}</div>
   
  </aside></div>
  {choice&&!locked&&<VariantSheet key={choice.key} rows={choice.rows} lang={lang} initial={choice.rows.filter(row=>filtered.includes(row)).length===1?choice.rows.find(row=>filtered.includes(row)):null} soldOut={soldOut} photo={row=>row.imageAssetKey?asset(row.imageAssetKey):''} price={money} left={row=>row.trackInventory&&row.inventory!=null?`${row.inventory} ${t('en stock','in stock')}`:''} onClose={()=>setChoosing('')} onAdd={(row,modifiers)=>{add(row,modifiers);setChoosing('')}}/>}
  {remote&&<div className="pos-remote" ref={paying} tabIndex={-1} data-open={showQr} role={showQr?'dialog':'region'} aria-label={t('Pago con QR','QR payment')}>{error&&<div className="ca-error" role="alert">{error}</div>}{!showQr&&displayPaired&&<p>{t('El QR está en la pantalla del cliente. Paga desde su celular y aquí verás la confirmación.','The QR is on the customer display. They pay on their phone and the confirmation appears here.')}</p>}<button disabled={busy} onClick={verify}>{t('Verificar resultado en servidor','Check server result')}</button><strong>{status?.paymentStatus==='paid'?t('Pago confirmado','Payment confirmed'):status?.buyerPaying?t('El cliente está pagando en su celular','The customer is paying on their phone'):t('Esperando verificación del servidor','Awaiting server verification')}</strong>{status&&<p>{status.paymentStatus==='paid'?t('Pagado','Paid'):t('Pendiente de verificación','Pending verification')} · {money(status.amountTotal)}</p>}{status?.paymentStatus==='partial'?<p>{t('QR recibido. Confirma en Órdenes','QR received. Confirm in Orders')} · {money(status.manualCents||0)} · {status.splitMethod==='cash'?t('Efectivo','Cash'):'ATH Móvil'}</p>:status?.paymentStatus!=='paid'&&<><a href={remote.checkoutUrl} target="_blank" rel="noopener noreferrer">{t('Abrir checkout','Open checkout')}</a><CopyButton value={remote.checkoutUrl} lang={lang}/><button onClick={()=>setShowQr(value=>!value)} aria-expanded={showQr}>{showQr?t('Ocultar QR','Hide QR'):t('Mostrar QR','Show QR')}</button>{showQr&&!status?.buyerPaying&&<KioskCheckoutQR url={remote.checkoutUrl} lang={lang}/>}</>}{status?.paymentStatus!=='paid'&&attempt?.kind==='card'&&<button disabled={busy} onClick={cancelPending}>{t('Cancelar pago pendiente','Cancel pending payment')}</button>}{status?.paymentStatus==='paid'&&<button onClick={()=>{setRemote(null);setStatus(null);setReceiptId('');setShowQr(false)}}>{t('Nueva venta','New sale')}</button>}</div>}
  {register&&<section id="pos-cash" className="pos-drawer" data-pos-part="cash" hidden={drawer!=='cash'} aria-label={t('Caja','Cash register')} onKeyDown={event=>{if(event.key==='Escape')closeDrawer()}}><button type="button" ref={drawer==='cash'?closer:undefined} className="pos-drawer-close" onClick={closeDrawer}><X aria-hidden="true"/>{t('Volver a la venta','Back to the sale')}</button>{register}</section>}
  <section id="pos-tools" className="pos-drawer" data-pos-part="tools" hidden={drawer!=='tools'} aria-label={t('Historial y herramientas','History and tools')} onKeyDown={event=>{if(event.key==='Escape')closeDrawer()}}><button type="button" ref={drawer==='tools'?closer:undefined} className="pos-drawer-close" onClick={closeDrawer}><X aria-hidden="true"/>{t('Volver a la venta','Back to the sale')}</button>
   <div className="pos-operator"><ShieldCheck aria-hidden="true"/><div><small>{t('Sesión activa','Active session')}</small><strong>{operator.name||operator.email}</strong><span>{practice?t('Identidad de práctica · sin sesión de empleado real','Practice identity · no real employee session'):t('Identidad del portal verificada en servidor','Portal identity verified on server')}</span></div></div>
  <nav className="pos-shortcuts" aria-label={t('Operaciones del POS','POS operations')}>{(['orders','payments','catalog','bookings'] as Array<'orders'|'payments'|'catalog'|'bookings'>).filter(id=>onNavigate&&canNavigate?.(id)).map(id=><button key={id} data-module={id} onClick={()=>onNavigate?.(id)}><Receipt aria-hidden="true"/>{({orders:t('Historial','History'),payments:t('Recibos y pagos','Receipts and payments'),catalog:t('Editar catálogo','Edit catalog'),bookings:t('Reservaciones','Bookings')})[id]}<ArrowRight aria-hidden="true"/></button>)}</nav>
  {(capabilities.kitchen||capabilities.professionals)&&<nav className="pos-context-actions" aria-label={t('Operación del negocio','Business operations')}>{capabilities.kitchen&&canNavigate?.('kitchen')&&onNavigate&&<button onClick={()=>onNavigate('kitchen')}><Receipt aria-hidden="true"/>{t('Preparar órdenes en Cocina','Prepare orders in Kitchen')}</button>}{capabilities.professionals&&canNavigate?.('team')&&onNavigate&&<button onClick={()=>onNavigate('team')}><Scissors aria-hidden="true"/>{t('Ver profesionales','View professionals')}</button>}</nav>}
  {!practice&&site.slug&&site.features?.bookings&&canNavigate?.('bookings')&&<nav className="pos-context-actions" aria-label={t('Nueva cita','New appointment')}><a className="pos-action-link" href={`/sites/${encodeURIComponent(site.slug)}?booking=1`} target="_blank" rel="noopener noreferrer"><CalendarPlus aria-hidden="true"/>{t('Agendar una cita','Book an appointment')}</a></nav>}
  {appearance&&onNavigate&&canNavigate?.('appearance')&&<div className="pos-appearance-options"><button type="button" onClick={()=>onNavigate('appearance')}>{t('Personalizar apariencia del POS','Customize POS appearance')} <ArrowRight aria-hidden="true"/></button></div>}
   {onHelp&&<button type="button" className="wf-training-help" onClick={onHelp}>{t('Enséñame','Show me how')}</button>}
   {operations.displayEnabled&&<PosCustomerDisplay onPaired={setDisplayPaired} key={site.siteId+':'+operator.id} operatorId={operator.id} canShareStorefront={['owner','admin'].includes(operator.role)} onRestoring={setRestoringDisplay} onRestoreAttempt={value=>{if(!value||attempt&&attempt.id!==value.id)return;saveAttempt({id:value.id,kind:value.kind,transactionId:value.transactionId});setDisplayAttempt(value.id);if(value.checkoutUrl)setRemote({transactionId:value.transactionId,checkoutUrl:value.checkoutUrl})}} siteId={site.siteId} lang={lang} items={cart} customer={customer} discountCents={totals.discount} tipCents={totals.tip} attemptId={attempt?.id||displayAttempt} invalid={totals.invalid}/>}
   <p className="pos-note">{t('IVU y total definitivo calculados en servidor. Solo el proveedor y el backend confirman pagos con tarjeta.','Final tax and total are calculated on the server. Card payments are confirmed only by the provider and backend.')}</p><details className="pos-device-note"><summary>Tap to Pay / Stripe Terminal</summary><p>{t('Safari no puede cobrar NFC. Tap to Pay requiere dispositivo, SDK y aplicación nativa compatibles; no está disponible en este POS web. ATH Móvil manual registra un pago que el cajero ya verificó, no consulta ATH Business.','Safari cannot collect NFC payments. Tap to Pay requires a supported device, SDK and native app; it is unavailable in this web POS. Manual ATH Móvil records a payment already verified by the cashier; it does not query ATH Business.')}</p></details>
  </section>
 </PortalPanel>
}
