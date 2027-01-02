import {catalogProducts,productKey} from '../shared/variants.mjs'
import {type BookingView} from './KioskBookingPanel'
import {useEffect,useRef,useState,type FormEvent} from 'react'
import {posCapabilities,posOperations,type PosProfile} from '../netlify/lib/pos-capabilities.mjs'
import {posProfileCopy} from './pos-profile'
import {lineKey} from '../shared/modifiers.mjs'
import {estimatePosTotals,posItemName,posLineLimit,type PosItem,type PosLine,type PosTax} from './pos-domain'
import {couponDiscount,type CouponTerms} from '../shared/coupons.mjs'
import {useKioskRequest} from './kiosk-api'
import {usePointsCode} from './usePointsCode'
import {type KioskAppearance} from '../netlify/lib/kiosk-skins.mjs'
import {startVisiblePolling} from './visible-polling'
type Language='es'|'en'
type Sale={buyerPaying?:boolean;manualCents?:number;splitMethod?:string;checkoutMode?:'screen'|'qr';confirmationEmailStatus?:'sent'|'pending'|'action_required';bookingReference?:{code:string;pin:string};kind?:'order'|'booking';status:'partial'|'review'|'pending'|'paid'|'due'|'cancelled';saleId:string;canResume?:boolean;canReset:boolean;checkoutUrl?:string;transactionId?:string;total?:number;subtotal?:number;discounts?:number;couponCode?:string;pointsUsed?:number;tax?:number;taxIncluded?:boolean;queueNumber?:string;tableNumber?:number;receipt?:{id:string;createdAt:string}|null;items?:Array<{name:string;quantity:number;unitAmount:number}>}
type View=BookingView & {business:{siteId:string;nameEn:string;nameEs:string;logoAssetKey:string;primary:string;secondary:string;locationName:string;bookingUrl:string};presentation?:{touchKeyboard?:boolean;profile:PosProfile;appearance?:KioskAppearance};saleId:string;tables?:number;catalog:PosItem[];providers:string[];orderQr?:boolean;splitOptions?:string[];hasAppointments:boolean;taxConfig:PosTax;sale:Sale|null}
const emptyCustomer={name:'',email:'',phone:''}
export function useKioskCore({lang,setLang,pairing}:{lang:Language;setLang:(lang:Language)=>void;pairing:string}) {
 const kioskRequest=useKioskRequest()
 const t=(a:string,b:string)=>lang==='es'?a:b, token=useRef(pairing), [ready,setReady]=useState(!pairing),[view,setView]=useState<View|null>(null),[cart,setCart]=useState<PosLine[]>([]),[search,setSearch]=useState(''),[category,setCategory]=useState('all'),[customer,setCustomer]=useState(emptyCustomer),[provider,setProvider]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState(''),[offline,setOffline]=useState(false),[submitted,setSubmitted]=useState(false),[bookingMode,setBookingMode]=useState<'new'|'existing'|null>(null),lastActivity=useRef(Date.now()),loading=useRef(false),busyRef=useRef(false),currentSale=useRef('')
 busyRef.current=busy
 const chooseLanguage=(next:Language)=>{try{localStorage.setItem('wf-kiosk-language',next)}catch{}setLang(next)}
 useEffect(()=>{try{const saved=localStorage.getItem('wf-kiosk-language');if(saved==='es'||saved==='en')setLang(saved)}catch{}},[setLang])
 const touch=()=>{lastActivity.current=Date.now()}
 const [portion,setPortion]=useState('')
 const [typing,setTyping]=useState(false)
 const [table,setTable]=useState(0)
 const [splitMethod,setSplitMethod]=useState('')
 const [coupon,setCoupon]=useState<CouponTerms|null>(null),[couponText,setCouponText]=useState(''),[couponError,setCouponError]=useState(''),[couponsOn,setCouponsOn]=useState(false)
 const waitingCode=useRef(false)
 const clearOrder=()=>{setTable(0);clearCoupon()}
 const clearCoupon=()=>{setCoupon(null);setCouponText('');setCouponError('')}
 const manualCents = /^\d+(?:\.\d{0,2})?$/.test(portion) ? Math.round(Number(portion)*100) : 0
 useEffect(()=>{
  if(splitMethod&&((view?.splitOptions&&!view.splitOptions.includes(splitMethod))||provider!==(splitMethod==='cash_ath'?'in_person':'stripe'))){
   setPortion('');setSplitMethod('')
  }
 },[view?.splitOptions,provider,splitMethod])
 const receive=(next:View)=>{if(currentSale.current&&currentSale.current!==next.saleId){setPortion('');setSplitMethod('');setTyping(false);clearOrder();setCart([]);setCustomer(emptyCustomer);setSearch('');setCategory('all');setSubmitted(false);setBookingMode(null);setProvider(next.providers[0]||'');lastActivity.current=Date.now()}currentSale.current=next.saleId;setView(next);setOffline(false);if(next.sale){setSubmitted(true);setCustomer(emptyCustomer)}else if(!busyRef.current)setSubmitted(false);setProvider(current=>next.providers.includes(current)?current:next.providers[0]||'')}
 useEffect(()=>{document.title=t('Kiosco de autoservicio','Self-service kiosk')},[lang])
 useEffect(()=>{if(!ready)return;let stopped=false;const load=async()=>{if(loading.current||stopped)return;loading.current=true;try{const next=await kioskRequest();if(!stopped){receive(next);setError('')}}catch(e){if(!stopped){setOffline(true);setView(null);setCustomer(emptyCustomer);setError(e instanceof Error?e.message:'Error')}}finally{loading.current=false}};const polling=startVisiblePolling(load,5000);return()=>{stopped=true;polling.stop()}},[ready])
 useEffect(()=>{const timer=setInterval(()=>{if(!submitted&&!busyRef.current&&Date.now()-lastActivity.current>(waitingCode.current?240000:60000)){clearOrder();setCart([]);setCustomer(emptyCustomer);setSearch('');setError('')}},1000);return()=>clearInterval(timer)},[submitted])
 const pair=async()=>{if(busy)return;setBusy(true);setError('');try{const [id,secret]=token.current.split('.');const data=await kioskRequest({action:'pair',id,token:secret});token.current='';receive(data);setReady(true)}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
 // Asked once per sale; the field stays away while no coupon works here.
 useEffect(()=>{if(!ready||!view?.saleId||view.sale)return;let current=true;kioskRequest({action:'coupons'}).then(result=>{if(current)setCouponsOn(result?.available===true)}).catch(()=>{});return()=>{current=false}},[ready,view?.saleId,Boolean(view?.sale)])
 const cartSubtotal=estimatePosTotals(view?.catalog||[],cart,0,0,view?.taxConfig||{}).subtotal,couponCents=couponDiscount(coupon,cartSubtotal)
 const points=usePointsCode({ask:input=>kioskRequest({...input,action:'points'}),email:customer.email,subtotalCents:cartSubtotal,lang,scope:ready&&view?.saleId&&!view.sale&&cart.length?view.saleId:''})
 // The code arrives on the customer phone; the order waits for it a little longer.
 waitingCode.current=points.sent
 const onPhone=Boolean(view?.orderQr)&&provider==='stripe'&&!typing
 const total=estimatePosTotals(view?.catalog||[],cart,coupon?couponCents:points.cents,0,view?.taxConfig||{}),locked=busy||submitted||offline
 const change=(item:PosItem,delta:number,modifiers:string[]=[])=>{if(locked)return;touch();const line:PosLine={id:item.id,quantity:0,...(modifiers.length?{modifiers}:{})},key=lineKey(line);setCart(current=>{const found=current.find(x=>lineKey(x)===key),qty=(found?.quantity||0)+delta;if(delta>0&&qty>posLineLimit(item,current,line)||qty>0&&!found&&current.length>=20)return current;return qty<=0?current.filter(x=>x!==found):found?current.map(x=>x===found?{...x,quantity:qty}:x):[...current,{...line,quantity:qty}]})}
 const applyCoupon=async()=>{if(locked||!couponText.trim())return;touch();setBusy(true);setCouponError('');try{const result=await kioskRequest({action:'coupon',code:couponText});setCoupon(result.coupon);setCouponText('')}catch(e){const parts=(e instanceof Error?e.message:'').split(' / ');setCouponError((lang==='es'?parts[1]||parts[0]:parts[0])||t('No se pudo revisar el cupón.','The coupon could not be checked.'))}finally{setBusy(false)}}
 const submit=async(event:FormEvent)=>{event.preventDefault();if(!view||locked||total.invalid||!cart.length||!view.providers.includes(provider))return;setBusy(true);setSubmitted(true);setError('');try{const data=await kioskRequest({action:'checkout',saleId:view.saleId,items:cart,customer:onPhone?emptyCustomer:customer,paymentProvider:provider,lang,...(table&&table<=(view.tables||0)?{tableNumber:table}:{}),...(coupon&&couponCents>0?{couponCode:coupon.code,couponCents}:coupon?{}:points.payload),...(provider==="in_person"&&splitMethod==="cash_ath"?{paymentMethod:"cash_ath",cashCents:manualCents,athCents:total.total-manualCents}:{}),...(provider==="stripe"&&splitMethod?{splitMethod,manualCents,stripeCents:total.total-manualCents}:{})});receive(data);setCustomer(emptyCustomer)}catch(e){setCustomer(emptyCustomer);setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
 const resume=async()=>{if(!view||busy||offline)return;setBusy(true);setError('');try{receive(await kioskRequest({action:'resume',saleId:view.saleId}))}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
 const cancelCheckout=async()=>{if(!view||busy||offline||!confirm(t('¿Cancelar la transacción pendiente?','Cancel the pending transaction?')))return;setBusy(true);setError('');try{const next=await kioskRequest({action:'cancel_checkout',saleId:view.saleId});setView(next)}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
 const reset=async()=>{if(!view||busy||offline||!view.sale?.canReset)return;setBusy(true);setError('');try{const next=await kioskRequest({action:'reset',saleId:view.saleId});clearOrder();setCart([]);setCustomer(emptyCustomer);setSubmitted(false);receive(next);touch()}catch(e){setError(e instanceof Error?e.message:'Error')}finally{setBusy(false)}}
 useEffect(()=>{if(!view?.sale?.canReset)return;const timer=setTimeout(()=>void reset(),45000);return()=>clearTimeout(timer)},[view?.saleId,view?.sale?.canReset,offline])
 const primary=/^#[a-f0-9]{6}$/i.test(view?.business.primary||'')?view!.business.primary:'#0b1529'
 const matching=(view?.catalog||[]).filter(item=>(category==='all'||item.type===category)&&posItemName(item,lang).toLocaleLowerCase().includes(search.toLocaleLowerCase()))
 const shownKeys=new Set(matching.map(productKey)),visible=catalogProducts(view?.catalog||[]).filter(group=>shownKeys.has(group.key))
 const capabilities=posCapabilities({catalog:view?.catalog||[]},{...posOperations(),profile:view?.presentation?.profile||'general'}),profileCopy=posProfileCopy(capabilities,lang)
 const categories=[{id:'all',label:t('Todo','All')},...(capabilities.serviceFirst?[{id:'service',label:profileCopy.services},{id:'product',label:profileCopy.products}]:[{id:'product',label:profileCopy.products},{id:'service',label:profileCopy.services}])].filter(group=>group.id==='all'||view?.catalog.some(item=>item.type===group.id))
 const sale=view?.sale
 const backFromBooking=()=>{setBookingMode(null);void kioskRequest({action:'clear_booking'}).then(receive).catch(()=>{})}
 return {table,setTable,onPhone,setTyping,points,coupon,couponCents,couponsOn,couponText,setCouponText,couponError,applyCoupon,clearCoupon,portion,setPortion,splitMethod,setSplitMethod,manualCents,cancelCheckout,t,touch,profileCopy,chooseLanguage,ready,view,cart,search,setSearch,category,setCategory,customer,setCustomer,provider,setProvider,busy,error,offline,bookingMode,setBookingMode,total,locked,change,submit,resume,reset,visible,categories,sale,primary,pair,receive,backFromBooking}
}

