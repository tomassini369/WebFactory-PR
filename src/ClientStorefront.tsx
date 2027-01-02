import {tableCount,tableName} from '../shared/tables.mjs'
import {useTableVisit} from './useTableVisit'
import {VariantPicker} from './VariantPicker'
import {catalogProducts,priceRange,productKey,productName} from '../shared/variants.mjs'
import StorefrontCoupon,{useStorefrontCoupon} from './StorefrontCoupon'
import {bookingCharge} from '../shared/booking-charge.mjs'
import PointsCode from './PointsCode'
import {usePointsCode} from './usePointsCode'
import {requestJson} from '../shared/http-client.mjs'
import LocationConfirmation,{type ConfirmedLocation} from './LocationConfirmation'
import DirectionsSheet from './DirectionsSheet'
import {placePoint,pointMapsUrl} from '../shared/public-business-point.mjs'
import {availableOrderMethods} from '../shared/storefront-fulfillment.mjs'
import {municipalities} from '../shared/pr-municipalities.mjs'
import {confirmAction} from './confirmation'
import {orderedRows} from '../shared/page-carousels.mjs'
import {pageGallery} from '../shared/page-gallery.mjs'
import {currentVisit,trackBookingStart,useMarketplaceAudience} from './marketplace-audience'
import {useConsumerNavigation} from './ConsumerReturn'
import {marketplaceRequest} from './marketplace-api'
import BuyerReceipt, { demoReceipt } from './BuyerReceipt'
import type { ReceiptRecord } from './ReceiptPaper'
import AnimatedOverlay from './AnimatedOverlay'
import { useFlyToCart } from './useFlyToCart'
import { BusinessPolicies, CustomerDataNotice } from './BusinessPolicies'
import {templateAppearance} from './template-appearance'
import {usePageMode,usePageRoot} from './page-mode'
import {templateButtonInk} from './templateVisual'
import {CheckoutFrame,CheckoutSection,CheckoutPaymentChoices} from './CheckoutPresentation'
import {CalendarDays,ClipboardList,CreditCard,MapPin,ShoppingCart,UserRound,Utensils} from 'lucide-react'
import {TemplateMusic, TemplateSocialLinks, type PublicMusic} from './TemplateMedia'
import {businessSocialLinks} from '../shared/social-links.mjs'
import {siteCanPublishMusic} from '../shared/site-music.mjs'
import {ModifierPicker} from './ModifierPicker'
import {hasModifiers,lineKey,lineUnitCents,missingGroup,modifierName,modifierText,modifiersValid,withModifiers} from '../shared/modifiers.mjs'
import {localizeTemplate} from './templateI18n'
import CatalogCard from './TemplateCatalogCard'
import {teamBookingId} from '../shared/team-booking.mjs'
import TemplateLayout from './TemplateLayout'
import type {PageText} from '../shared/page-custom.mjs'
import './page-custom.css'
import {pageStyle,tradeBody} from '../shared/page-styles.mjs'
import TemplateMap from './TemplateMap'
import { templateUi } from './templateI18n'
import type { TemplateConfig, TemplateItem } from './templateData'
import { lazy, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent } from 'react'
import { templateBySlug } from './templateData'
import MonthCalendar from './MonthCalendar'
import './template-preview.css'
import './client-storefront.css'

// Only a site that cannot be shown needs it.
const NotFoundPage = lazy(() => import('./NotFoundPage'))

type Item={id:string;modifiers?:import('../shared/modifiers.mjs').ModifierGroup[];variant?:import('../shared/variants.mjs').Variant;type:'product'|'service';name:string;nameEn?:string;nameEs?:string;description:string;descriptionEn?:string;descriptionEs?:string;price:number;inventory:number|null;requiresAppointment:boolean;duration:number;imageUrl:string}
type Employee={id:string;name:string;role:string;roleEn?:string;roleEs?:string;serviceIds:string[];locationIds?:string[];photoUrl?:string;active?:boolean}
type Location={id:string;name:string;address:string;phone:string;mapsUrl:string;point?:{lat:number;lng:number};hours:any}
export type StorefrontSite={siteId:string;slug:string;business:any;design:any;features:Record<string,boolean>;catalog:Item[];employees:Employee[];hours:any;paymentRules:any;settings:any;music?:PublicMusic}
type CartLine={id:string;quantity:number;modifiers?:string[]}
const money=(value:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(value)
const currentMonth=(timeZone='America/Puerto_Rico')=>{
  const parts=new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit'}).formatToParts(new Date()).reduce((acc,part)=>({...acc,[part.type]:part.value}),{} as Record<string,string>)
  return `${parts.year}-${parts.month}`
}
const currentDate=(timeZone='America/Puerto_Rico')=>new Intl.DateTimeFormat('en-CA',{timeZone,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date())
const formatHours=(hours:any,lang:'es'|'en')=>{
  const active=Object.entries(hours||{}).filter(([,value]:any)=>value?.enabled)
  if(!active.length)return ''
  const names:Record<string,{en:string;es:string}>={monday:{en:'Monday',es:'Lunes'},lunes:{en:'Monday',es:'Lunes'},tuesday:{en:'Tuesday',es:'Martes'},martes:{en:'Tuesday',es:'Martes'},wednesday:{en:'Wednesday',es:'Miércoles'},miercoles:{en:'Wednesday',es:'Miércoles'},'miércoles':{en:'Wednesday',es:'Miércoles'},thursday:{en:'Thursday',es:'Jueves'},jueves:{en:'Thursday',es:'Jueves'},friday:{en:'Friday',es:'Viernes'},viernes:{en:'Friday',es:'Viernes'},saturday:{en:'Saturday',es:'Sábado'},sabado:{en:'Saturday',es:'Sábado'},'sábado':{en:'Saturday',es:'Sábado'},sunday:{en:'Sunday',es:'Domingo'},domingo:{en:'Sunday',es:'Domingo'}}
  const label=(day:string)=>names[day.toLowerCase()]?.[lang]||day
  const first=active[0] as [string,any]
  const last=active[active.length-1] as [string,any]
  return `${label(first[0])}–${label(last[0])} · ${first[1].open}–${first[1].close}`
}

const unfinishedCheckout=(key:string)=>{try{return sessionStorage.getItem(key)||''}catch{return ''}}

// Only pages that wear a music style download it.
const StyleCover=lazy(()=>import('./trade-styles/StyleCover'))

export default function ClientStorefront({slug,previewSite,previewLanguage='en',onPageEdit}:{onPageEdit?:import('./TemplateLayout').PageEdit;slug:string;previewSite?:StorefrontSite;previewLanguage?:'es'|'en'}){
  const flyToCart = useFlyToCart()
  useMarketplaceAudience(previewSite?undefined:slug)
  const [site,setSite]=useState<StorefrontSite|null>(previewSite||null)
  const [error,setError]=useState(''),[pageMode,setPageMode]=usePageMode(Boolean(previewSite)),pageRoot=usePageRoot()
  const [lang,setLang]=useState<'es'|'en'>(previewLanguage),[missing,setMissing]=useState(false)
  const [catalog,setCatalog]=useState(false)
  const [selectedItem,setSelectedItem]=useState<Item|null>(null)
  const [variantChoice,setVariantChoice]=useState<Item|null>(null)
  const [cart,setCart]=useState<CartLine[]>([])
  const [extras,setExtras]=useState<string[]>([])
  const [removed,setRemoved]=useState<{line:CartLine;index:number;name:string}|null>(null)
  const [copyStatus,setCopyStatus]=useState('')
  useEffect(()=>{if(!removed)return;const timer=window.setTimeout(()=>setRemoved(null),8000);return()=>window.clearTimeout(timer)},[removed])
  const [selectedLocationId,setSelectedLocationId]=useState('')
  const [tableVisit,setTableVisit]=useTableVisit(previewSite?'':slug)
  const [booking,setBooking]=useState<{serviceId:string;employeeId:string;date:string;start:string;locationId:string}|null>(null)
  const [dailyAvailability,setDailyAvailability]=useState<{query:string;slots:Array<{start:string;end:string}>}|null>(null)
  const [bookingMonth,setBookingMonth]=useState(()=>currentMonth())
  const [availableDates,setAvailableDates]=useState<Record<string,number>>({})
  const [calendarLoading,setCalendarLoading]=useState(false)
  const [calendarView,setCalendarView]=useState(true)
  const [customer,setCustomer]=useState({name:'',email:'',phone:'',reviewOptIn:false})
  const [busy,setBusy]=useState(false)
  const [checkoutOpen,setCheckoutOpen]=useState(false)
  const [deliveryMethod,setDeliveryMethod]=useState('')
  const [locationConfirmation,setLocationConfirmation]=useState<{key:string;value:ConfirmedLocation}|null>(null)
  const [deliveryAddress,setDeliveryAddress]=useState({street:'',unit:'',urbanization:'',municipality:'',postalCode:'',country:'PR'})
  const [paymentProvider,setPaymentProvider]=useState<'stripe'|'ath_movil'>('stripe')
  useEffect(()=>{setPaymentProvider(site?.paymentRules?.methods?.stripe&&site?.paymentRules?.stripeAvailable?'stripe':site?.paymentRules?.athReady?'ath_movil':'stripe')},[site?.siteId,site?.paymentRules?.athReady,site?.paymentRules?.stripeAvailable])
  const [contact,setContact]=useState({name:'',email:'',phone:'',message:'',website:''})
  const [contactStatus,setContactStatus]=useState('')
  const {returnLink,user:consumerUser}=useConsumerNavigation(lang,false,!previewSite)
  const [profileImport,setProfileImport]=useState<'idle'|'loading'|'done'|'error'>('idle')
  const profileRequest=useRef<AbortController|null>(null)
  const importedIdentity=useRef<string|null>(null)
  const sessionIdentity=useRef(consumerUser?.id)
  sessionIdentity.current=consumerUser?.id
  useEffect(()=>{
    profileRequest.current?.abort()
    setProfileImport('idle')
    if(importedIdentity.current&&consumerUser?.id!==importedIdentity.current){
      importedIdentity.current=null
      setCustomer({name:'',email:'',phone:'',reviewOptIn:false})
      setDeliveryAddress({street:'',unit:'',urbanization:'',municipality:'',postalCode:'',country:'PR'})
    }
    return()=>profileRequest.current?.abort()
  },[checkoutOpen,consumerUser?.id])
  async function importMarketplaceContact(){
    const identity=consumerUser?.id,email=consumerUser?.email
    if(!identity||!email||previewSite||profileRequest.current&&!profileRequest.current.signal.aborted&&profileImport==='loading')return
    profileRequest.current?.abort()
    const controller=new AbortController();profileRequest.current=controller;setProfileImport('loading')
    try{
      const {profile}=await marketplaceRequest('profile',undefined,controller.signal)
      if(controller.signal.aborted||sessionIdentity.current!==identity)return
      if(!profile||profile.needsAcceptance||profile.restricted||typeof profile.name!=='string'||!profile.name.trim())throw Error('Profile unavailable')
      importedIdentity.current=identity
      setCustomer(current=>({...current,name:current.name||profile.name.trim().slice(0,180),email:current.email||email,phone:current.phone||(typeof profile.phone==='string'?profile.phone.slice(0,80):'')}))
      if(typeof profile.municipality==='string'&&municipalities.some(town=>town===profile.municipality))setDeliveryAddress(current=>current.municipality?current:{...current,municipality:profile.municipality})
      setProfileImport('done')
    }catch{if(!controller.signal.aborted)setProfileImport('error')}
  }
  const [buyerReceiptToken]=useState(()=>previewSite?'':new URL(location.href).searchParams.get('receipt')||'')
  const [receiptStatus,setReceiptStatus]=useState('')
  const [returnedFromCheckout]=useState(()=>!previewSite&&new URLSearchParams(location.search).get('checkout')==='cancelled')
  const [receiptTimeZone,setReceiptTimeZone]=useState<string|undefined>()
  const [buyerReceipt,setBuyerReceipt]=useState<ReceiptRecord|null>(null)
  const [trackingUrl,setTrackingUrl]=useState('')
  const [manageUrl,setManageUrl]=useState('')
  const [calendarUrl,setCalendarUrl]=useState('')
  const [calendarInvitationStatus,setCalendarInvitationStatus]=useState('')

  useEffect(()=>{
    if(previewSite){setSite(previewSite);setLang(previewLanguage);return}
    let active=true
    let initial=true
    let loadedAt=0
    let loading=false
    const controller=new AbortController()
    const load=()=>{
      if(loading)return
      loading=true
      return fetch(`/.netlify/functions/public-client-site?slug=${encodeURIComponent(slug)}`,{signal:controller.signal}).then(async r=>{
        const x=await r.json()
        if(r.status===404&&active)setMissing(true)
        if(!r.ok)throw new Error(x.message)
        if(!active)return
        setMissing(false)
        loadedAt=Date.now()
        setError('')
        setSite(x.site)
        if(initial){setLang(x.site.settings?.locale==='es'?'es':'en');initial=false}
        document.title=x.site.business.nameEn||x.site.business.name||x.site.business.nameEs||'WebFactory'
      }).catch(e=>{if(active)setError(e instanceof Error?e.message:'No se pudo actualizar la página.')}).finally(()=>{loading=false})
    }
    const refresh=()=>{if(document.visibilityState==='visible'&&Date.now()-loadedAt>60000)void load()}
    void load()
    window.addEventListener('focus',refresh)
    document.addEventListener('visibilitychange',refresh)
    return()=>{active=false;controller.abort();window.removeEventListener('focus',refresh);document.removeEventListener('visibilitychange',refresh)}
  },[slug,previewSite,previewLanguage])
  useEffect(()=>{if(previewSite)return;const token=new URLSearchParams(location.search).get('tracking');if(token){const tracking=`${location.origin}/track/${encodeURIComponent(token)}`;setTrackingUrl(tracking);const url=new URL(location.href);url.searchParams.delete('tracking');history.replaceState({},'',url.pathname+url.search+url.hash)}},[previewSite])

  useEffect(()=>{
    if(previewSite)return
    const url=new URL(location.href)
    const token=buyerReceiptToken
    if(!token)return
    url.searchParams.delete('receipt');url.searchParams.delete('session_id');url.searchParams.delete('checkout')
    history.replaceState({},'',url.pathname+url.search+url.hash)
    let active=true, timer=0, attempts=0
    const poll=async()=>{
      setReceiptStatus(lang==='es'?'Verificando pago…':'Verifying payment…')
      try{
        const response=await fetch('/.netlify/functions/public-buyer-receipt',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({token,slug})})
        const result=await response.json()
        if(!active)return
        if(!response.ok)throw new Error('receipt-unavailable')
        if(result.status==='ready'){setCart([]);setRemoved(null);setBuyerReceipt(result.receipt);setReceiptTimeZone(result.timeZone);setReceiptStatus('');return}
        if(result.status==='failed'){setReceiptStatus(lang==='es'?'Pago no confirmado. Consulta al negocio antes de intentar otro cobro.':'Payment not confirmed. Contact the business before trying another payment.');return}
        if(++attempts<30){timer=window.setTimeout(poll,2000);return}
        setReceiptStatus(lang==='es'?'El pago sigue en verificación. Consulta tu correo o contacta al negocio.':'Payment is still being verified. Check your email or contact the business.')
      }catch{if(active)setReceiptStatus(lang==='es'?'No pudimos cargar el recibo. Consulta tu correo o contacta al negocio; no repitas el pago.':'Could not load receipt. Check your email or contact the business; do not repeat payment.')}
    }
    void poll()
    return()=>{active=false;clearTimeout(timer)}
  },[slug,previewSite,buyerReceiptToken])

  const visibleCatalog=useMemo(()=>site?.catalog.filter(item=>item.type==='product'?site.features.products!==false:site.features.services!==false)||[],[site])
  const products=useMemo(()=>catalogProducts(visibleCatalog),[visibleCatalog])
  const cartItems=useMemo(()=>cart.map(line=>({line,item:visibleCatalog.find(x=>x.id===line.id)})).filter(x=>x.item),[cart,visibleCatalog])
  const tables=previewSite?0:tableCount(site),atTable=!booking&&tables>0&&tableVisit!==null,table=atTable&&tableVisit!.table<=tables?tableVisit!.table:0
  const fulfillmentMethods: string[]=table?[]:booking?(site?.settings?.fulfillment?.onsite?['business','onsite']:[]):site?availableOrderMethods(site,{productsOnly:cartItems.every(({item})=>item?.type==='product')}):[]
  const selectedFulfillment=fulfillmentMethods.includes(deliveryMethod)?deliveryMethod:booking&&fulfillmentMethods.includes('business')?'business':fulfillmentMethods.length===1&&fulfillmentMethods[0]==='pickup'?'pickup':''
  useEffect(()=>{if(!checkoutOpen)setLocationConfirmation(null)},[checkoutOpen])
  const locationKey=JSON.stringify(deliveryAddress),confirmedLocation=locationConfirmation?.key===locationKey?locationConfirmation.value:null
  // The QR of a table also says which branch it belongs to.
  useEffect(()=>{const branch=tableVisit?.locationId;if(branch&&site?.business.locations?.some((row:{id:string})=>row.id===branch))setSelectedLocationId(current=>current||branch)},[site?.siteId,tableVisit?.locationId])
  const fulfillmentNeedsAddress=selectedFulfillment==='shipping'||selectedFulfillment==='delivery'||selectedFulfillment==='onsite'
  useEffect(()=>{setLocationConfirmation(null);setDeliveryMethod('');setDeliveryAddress({street:'',unit:'',urbanization:'',municipality:'',postalCode:'',country:'PR'})},[site?.siteId])
  const total=cartItems.reduce((sum,x)=>sum+lineUnitCents(x.item,x.line)/100*x.line.quantity,0)
  const subtotalCents=cartItems.reduce((sum,x)=>sum+lineUnitCents(x.item,x.line)*x.line.quantity,0)
  const bookingCents=Math.round((site?.catalog.find(item=>item.id===booking?.serviceId)?.price||0)*100)
  const storeCoupon=useStorefrontCoupon(previewSite||site?.paymentRules?.bookingWithoutPayment?undefined:site?.siteId,checkoutOpen,booking?bookingCents:subtotalCents,booking?'booking':'online')
  const unfinishedKey='wf-coupon-checkout:'+slug
  const storePoints=usePointsCode({signedIn:true,email:customer.email,subtotalCents,lang,scope:!previewSite&&site&&checkoutOpen&&!booking&&cartItems.length?site.siteId:'',
    ask:input=>requestJson('/.netlify/functions/storefront-points',{method:'POST',credentials:'include',headers:{'Content-Type':'application/json'},body:JSON.stringify({...input,siteId:site?.siteId,previousTransactionId:unfinishedCheckout(unfinishedKey)||undefined})},{retry:false})})
  const add=(item:Item,source?:HTMLElement,modifiers:string[]=[])=>{
    if(site?.features.cart===false)return
    flyToCart(source)
    setBooking(null);setSelectedItem(null);setCheckoutOpen(true)
    const line:CartLine={id:item.id,quantity:1,...(modifiers.length?{modifiers}:{})},key=lineKey(line)
    setCart(current=>{const found=current.find(x=>lineKey(x)===key);return found?current.map(x=>x===found?{...x,quantity:Math.min(20,x.quantity+1)}:x):[...current,line]})
  }
  const lineTitle=(item:Item,line:CartLine)=>withModifiers(itemName(item),modifierText(item,line.modifiers,lang))
  const openItem=(item:Item)=>{setVariantChoice(null);setExtras([]);setSelectedItem(item)}
  const removeFromCart=(key:string)=>{
    if(busy)return
    const index=cart.findIndex(line=>lineKey(line)===key)
    if(index<0)return
    const item=visibleCatalog.find(item=>item.id===cart[index].id)
    setRemoved({line:cart[index],index,name:item?lineTitle(item,cart[index]):''})
    setCart(current=>current.filter(line=>lineKey(line)!==key))
    setError('')
  }
  const undoRemove=()=>{
    if(!removed||busy)return
    const {line,index}=removed
    setCart(current=>{const found=current.find(row=>lineKey(row)===lineKey(line));if(found)return current.map(row=>row===found?{...row,quantity:Math.min(20,row.quantity+line.quantity)}:row);const next=[...current];next.splice(Math.min(index,next.length),0,line);return next})
    setRemoved(null)
  }
  const copyTracking=async()=>{try{await navigator.clipboard.writeText(trackingUrl);setCopyStatus('');confirmAction('link',lang==='es','storefront')}catch{setCopyStatus(lang==='es'?'No se pudo copiar. Mantén pulsado el enlace para copiarlo.':'Could not copy. Press and hold the link to copy it.')}}
  const teamBooking=site?.settings?.teamBookingEnabled===true
  const beginBooking=(item:Item,employeeId='')=>{
    if(site?.features.bookings===false)return
    setSelectedItem(null)
    const employee=teamBooking?undefined:site?.employees.find(entry=>entry.id===employeeId && entry.serviceIds.includes(item.id))
    const locationId=employee&&!employee.locationIds?.includes(selectedLocationId)?(employee.locationIds?.length===1?employee.locationIds[0]:''):selectedLocationId
    if(!previewSite)trackBookingStart(slug)
    setBooking({serviceId:item.id,employeeId:teamBooking?teamBookingId:employee?.id||'any',date:'',start:'',locationId});setAvailableDates({});setBookingMonth(currentMonth(site?.settings?.timezone));setCalendarView(true);setCatalog(false)
  }
  const openedCatalogLink = useRef('')
  useEffect(() => {
    if (previewSite || !site || site.slug !== slug) return
    const params = new URLSearchParams(location.search)
    const itemId = params.get('item')
    const genericBooking = params.get('booking') === '1'
    if (!itemId && !genericBooking) return
    const key = JSON.stringify([slug, itemId, genericBooking])
    if (openedCatalogLink.current === key) return
    // A link to a size that was removed still opens its product.
    const item = itemId
      ? visibleCatalog.find(entry => entry.id === itemId) || visibleCatalog.find(entry => entry.variant?.of === itemId)
      : visibleCatalog.find(entry => entry.requiresAppointment)
    openedCatalogLink.current = key
    if (!item) {
      setError(lang === 'es' ? 'Este artículo ya no está disponible.' : 'This item is no longer available.')
      return
    }
    if (item.requiresAppointment && site.features.bookings !== false) beginBooking(item)
    else if (itemId) {setExtras([]);setSelectedItem(item);setVariantChoice(item.variant && item.id === itemId && products.every(group=>group.item.id!==item.id) ? item : null)}
  }, [previewSite, site, slug, visibleCatalog, products, lang])
  const locations=(site?.business.locations||[]) as Location[]
  const employees=site?.employees.filter(x=>x.serviceIds.includes(booking?.serviceId||'')&&(!locations.length||(booking?.locationId&&x.locationIds?.includes(booking.locationId))))||[]
  const {serviceId,employeeId,date,locationId:bookingLocationId}=booking||{}
  const bookingAgendaReady=Boolean(booking?.employeeId&&(!locations.length||booking.locationId)&&(teamBooking||employees.some(employee=>booking.employeeId==='any'||employee.id===booking.employeeId)))
  const dailyQuery=!previewSite&&site?.siteId&&bookingAgendaReady&&date
    ? JSON.stringify({siteId:site.siteId,serviceId,employeeId,date,locationId:bookingLocationId})
    : ''
  const slots=dailyAvailability?.query===dailyQuery?dailyAvailability.slots:[]
  const slotsLoading=Boolean(dailyQuery&&dailyAvailability?.query!==dailyQuery)
  useEffect(()=>{
    setDailyAvailability(null)
    if(!dailyQuery)return
    const controller=new AbortController()
    fetch('/.netlify/functions/booking-availability',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},body:dailyQuery})
      .then(async response=>{
        const result=await response.json()
        if(!response.ok)throw new Error(result.message)
        return result.slots as Array<{start:string;end:string}>
      })
      .then(slots=>{if(!controller.signal.aborted)setDailyAvailability({query:dailyQuery,slots})})
      .catch(error=>{
        if(controller.signal.aborted)return
        setDailyAvailability({query:dailyQuery,slots:[]})
        setError(error instanceof Error?error.message:'No se pudo consultar disponibilidad.')
      })
    return()=>controller.abort()
  },[dailyQuery])
  useEffect(()=>{
    if(previewSite||!booking||!site||!bookingAgendaReady){setCalendarLoading(false);return}
    const controller=new AbortController()
    setCalendarLoading(true)
    fetch('/.netlify/functions/booking-month-availability',{method:'POST',signal:controller.signal,headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId:site.siteId,serviceId:booking.serviceId,employeeId:booking.employeeId,month:bookingMonth,locationId:booking.locationId})})
      .then(async response=>{const result=await response.json();if(!response.ok)throw new Error(result.message);return result.available as Record<string,number>})
      .then(available=>{if(!controller.signal.aborted){setAvailableDates(available);setError('')}})
      .catch(e=>{if(!controller.signal.aborted){setAvailableDates({});setError(e instanceof Error?e.message:'No se pudo consultar el calendario.')}})
      .finally(()=>{if(!controller.signal.aborted)setCalendarLoading(false)})
    return()=>controller.abort()
  },[booking?.serviceId,booking?.employeeId,booking?.locationId,bookingMonth,site,bookingAgendaReady])
  const checkout=async(event:FormEvent)=>{
    event.preventDefault()
    if(previewSite){
      const selected=booking?site?.catalog.find(item=>item.id===booking.serviceId):null
      const items=selected?[{name:itemName(selected),quantity:1,unitAmount:Math.round(selected.price*100),amount:Math.round(selected.price*100)}]:cartItems.map(({line,item})=>({name:lineTitle(item!,line),quantity:line.quantity,unitAmount:lineUnitCents(item,line),amount:lineUnitCents(item,line)*line.quantity}))
      if(!site||!items.length)return
      setBuyerReceipt(demoReceipt(businessName,items,paymentProvider,customer,site.business.logoUrl));if(!booking){setCart([]);setRemoved(null)}setCheckoutOpen(false);setBooking(null);setError('');return
    }
    if(!site||busy||(!booking&&cartItems.length===0))return
    setRemoved(null)
    setBusy(true);setError('')
    try{
      const couponUse=storeCoupon.coupon&&storeCoupon.cents>0?{couponCode:storeCoupon.coupon.code,couponCents:storeCoupon.cents}:{},unfinished=unfinishedCheckout(unfinishedKey)?{previousTransactionId:unfinishedCheckout(unfinishedKey)}:{}
      const body=booking?{siteId:site.siteId,customer,booking,locationId:booking.locationId,lang,...couponUse,...unfinished}:{siteId:site.siteId,customer,items:cart,locationId:selectedLocationId,...(table?{tableNumber:table}:{}),lang,...(storeCoupon.coupon?couponUse:storePoints.payload),...unfinished}
      const r=await fetch('/.netlify/functions/create-client-checkout',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({...body,...(fulfillmentMethods.length?{fulfillment:{method:selectedFulfillment,...(fulfillmentNeedsAddress?{address:deliveryAddress,...((selectedFulfillment==="delivery"||selectedFulfillment==="onsite")&&confirmedLocation?{location:confirmedLocation}:{})}:{})}}:{}),paymentProvider,marketplaceVisit:currentVisit(slug)?.id})})
      const x=await r.json()
      if(!r.ok)throw new Error(x.message)
      // Coming back without paying lets the same customer use that discount again.
      if(storeCoupon.cents>0||!booking&&storePoints.cents>0)try{sessionStorage.setItem(unfinishedKey,String(x.transactionId||''))}catch{/* storage may be blocked */}
      storeCoupon.setCoupon(null)
      if(x.checkoutUrl)location.assign(x.checkoutUrl)
      else{setManageUrl(x.manageUrl||'');setCalendarUrl(x.calendarUrl||'');setCalendarInvitationStatus(x.calendarInvitationStatus||'');setCheckoutOpen(false);setBooking(null);setCart([]);if(x.trackingUrl){setTrackingUrl(x.trackingUrl);alert(lang==='es'?'Pedido recibido. El enlace para seguirlo aparece en la página.':'Order received. The tracking link is shown on the page.')}else alert(x.status==='pending_approval'?(lang==='es'?'Solicitud pendiente de aprobación. No es una cita confirmada.':'Request awaiting approval. This is not a confirmed appointment.'):(lang==='es'?'Confirmación recibida.':'Confirmation received.'))}
    }catch(e){if(e instanceof Error&&e.message.startsWith('Confirm your email again'))storePoints.clear();setError(e instanceof Error?e.message:'No se pudo iniciar el pago.')}finally{setBusy(false)}
  }
  useEffect(()=>{if(site&&!previewSite){const name=lang==='es'?(site.business.nameEs||site.business.nameEn||site.business.name):(site.business.nameEn||site.business.name||site.business.nameEs||'WebFactory');document.title=name||'WebFactory';document.documentElement.lang=lang}},[lang,site])

  const submitContact=async(event:FormEvent)=>{
    event.preventDefault()
    if(previewSite){setContactStatus(lang==='es'?'Vista previa: mensaje no enviado.':'Preview: message not sent.');return}
    setContactStatus(lang==='es'?'Enviando…':'Sending…')
    try{
      const r=await fetch('/.netlify/functions/client-contact',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({slug,...contact})})
      const x=await r.json()
      if(!r.ok)throw new Error(x.message)
      setContact({name:'',email:'',phone:'',message:'',website:''})
      setContactStatus('');confirmAction('contact',lang==='es','storefront')
    }catch(e){setContactStatus(e instanceof Error?e.message:(lang==='es'?'No se pudo enviar.':'Could not send.'))}
  }

  if(error&&!site)return <Suspense fallback={null}><NotFoundPage site failed={!missing} back={returnLink}/></Suspense>
  if(!site)return <main className="cs-state">{returnLink}{lang==='es'?'Cargando website…':'Loading website…'}</main>

  const inPersonCheckout=(booking?site.paymentRules?.bookingPayment:site.paymentRules?.productPayment)==='in_person'
  const t=lang==='es'
    ?{catalog:'Catálogo',book:'Reservar',shop:'Comprar',cart:'Carrito',contact:'Contacto',available:'Productos y servicios',empty:'Todavía no hay artículos publicados.',team:'Selecciona un profesional',date:'Selecciona una fecha',times:'Horas disponibles',continue:'Continuar',customer:'Tus datos',pay:booking&&site.paymentRules?.bookingWithoutPayment?'Confirmar reserva':inPersonCheckout?(booking?'Confirmar reserva · pagar presencialmente':'Confirmar pedido · pagar presencialmente'):'Continuar al pago seguro',about:'Sobre nosotros',services:'Servicios',send:'Enviar mensaje',calendarView:'Calendario mensual',quickDate:'Fecha rápida'}
    :{catalog:'Catalog',book:'Book',shop:'Add to cart',cart:'Cart',contact:'Contact',available:'Products and services',empty:'No items have been published yet.',team:'Choose a professional',date:'Choose a date',times:'Available times',continue:'Continue',customer:'Your details',pay:booking&&site.paymentRules?.bookingWithoutPayment?'Confirm booking':inPersonCheckout?(booking?'Confirm booking · pay in person':'Confirm order · pay in person'):'Continue to secure payment',about:'About',services:'Services',send:'Send message',calendarView:'Month calendar',quickDate:'Quick date'}

  const businessName=lang==='es'?(site.business.nameEs||site.business.nameEn||site.business.name):(site.business.nameEn||site.business.name||site.business.nameEs||'')
  const categoryMap:Record<string,string>={Restaurant:'Restaurante','Food Truck':'Food truck',Tattoo:'Tatuajes',Gym:'Gimnasio','Pet Care':'Mascotas',Photography:'Fotografía','Weddings & Events':'Bodas y eventos',Bakery:'Panadería',Tutoring:'Tutorías',Catering:'Catering',Bartending:'Bartending',Barber:'Barbería',Beauty:'Belleza',Cosmetology:'Cosmetología',Wellness:'Bienestar',Retail:'Comercio',Landscaping:'Paisajismo','Car Wash':'Lavado de autos','Auto Repair':'Mecánica automotriz','Auto Body':'Hojalatería y pintura',Construction:'Construcción','House Cleaning':'Limpieza residencial','Roof Sealing':'Sellado de techos',Plumbing:'Plomería',Electrician:'Electricista','Music Artist':'Artista musical','DJ Services':'Servicios de DJ','Professional Services':'Servicios profesionales','Real Estate':'Bienes raíces','Care Services':'Servicios de cuido',Other:'Otros'}
  const businessCategory=lang==='es'?(categoryMap[site.business.category]||site.business.category):site.business.category
  const businessDescription=lang==='es'?(site.business.descriptionEs||site.business.descriptionEn||site.business.description):(site.business.descriptionEn||site.business.description||site.business.descriptionEs||'')
  const itemName=(item:Item)=>lang==='es'?(item.nameEs||item.nameEn||item.name):(item.nameEn||item.name||item.nameEs||'')
  const itemDescription=(item:Item)=>lang==='es'?(item.descriptionEs||item.descriptionEn||item.description):(item.descriptionEn||item.description||item.descriptionEs||'')
  const employeeRole=(employee:Employee)=>lang==='es'?(employee.roleEs||employee.roleEn||employee.role):(employee.roleEn||employee.role||employee.roleEs||'')
  const template=templateBySlug(site.design?.templateSlug||'')
  const socialLinks=businessSocialLinks(site.business,site.features)
  const musicEligible=siteCanPublishMusic(site)
  const templateCopy=template?localizeTemplate(template,lang):undefined
  const heroImage=site.business.heroUrl||pageStyle(site.design?.pageStyle,template?.slug)?.cover||template?.heroImage||visibleCatalog.find(item=>item.imageUrl)?.imageUrl||''
  const hidden:string[]=site.business.hiddenSections||[]
  const galleryImages=hidden.includes('gallery')?[]:pageGallery<string>(site.business.galleryUrls||[],template?.gallery||[],site.business.galleryLayout,site.design?.templateSlug)
  const hours=formatHours(site.hours,lang)
  const initials=(name:string)=>name.split(/\s+/).slice(0,2).map((part:string)=>part[0]||'').join('').toUpperCase()
  const {styles,visualStyle,primary,accent,accent2,cream,look,custom,attributes,theme}=templateAppearance(template,site.design,pageMode)
  const word=(key:PageText)=>custom.texts?.[key]?.[lang]

  const selectedVariants=selectedItem?.variant?products.find(group=>group.key===productKey(selectedItem))?.rows:undefined,shownItem=(selectedVariants&&variantChoice)||selectedItem
  const linkEditor=(field:string)=>previewSite&&onPageEdit?{'data-page-edit':field,onClick:(event:React.MouseEvent)=>{event.preventDefault();onPageEdit(field)}}:undefined
  const layoutConfig: TemplateConfig = {
    slug: template?.slug || 'custom', category: businessCategory || '', name: businessName, shortName: businessName,
    kicker: site.business.kicker || businessCategory || '', headline: word('headline') || site.business.headline || businessName, browseLabel: word('browse'), reserveLabel: word('book'), plainCover: custom.cover==='photo',
    motionUrls:site.business.motionUrls,
    description: businessDescription || '', heroImage, gallery: galleryImages, location: site.business.address || '', phone: site.features.calls ? site.business.phone || '' : '', hours,
    accent, accent2, dark:primary, cream,
    features: [], items: products.map(({item,rows,hasVariants})=>({...(hasVariants&&priceRange(rows).min!==priceRange(rows).max?{displayPrice:(lang==='es'?'Desde ':'From ')+money(priceRange(rows).min)}:{}),id:item.id,type:item.type,name:hasVariants?productName(item,lang):itemName(item),description:itemDescription(item),price:priceRange(rows).min,image:item.imageUrl,appointment:item.requiresAppointment,employeeIds:site.employees.filter(employee=>employee.serviceIds.includes(item.id)).map(employee=>employee.id)})),
    employees: hidden.includes("team")?[]:orderedRows(site.employees.filter(employee=>employee.active!==false&&employee.name.trim()),site.business.carousels?.team,100).map(employee=>({photoUrl:employee.photoUrl,id:employee.id,name:employee.name,role:employeeRole(employee),initials:initials(employee.name),services:employee.serviceIds.map(id=>site.catalog.find(item=>item.id===id)).filter((item):item is Item=>Boolean(item)).map(itemName)})),
    bookingLabel: word('book')||templateCopy?.bookingLabel||t.book, bookingEnabled: Boolean(site.features.bookings && visibleCatalog.some(item=>item.requiresAppointment)), cartEnabled: site.features.cart!==false,
    aboutTitle: word('about') || site.business.aboutTitle || businessName, aboutText: site.business.aboutText || businessDescription || '', trust: [],
  }
  const layoutUi = {...templateUi[lang], catalogIntro:businessDescription, teamIntro:lang==='es'?'Conoce a nuestro equipo y sus servicios.':'Meet our team and explore their services.', aboutTemplate: t.about, livePreview: lang==='es'?'RESERVACIONES Y COMPRAS':'BOOKINGS AND SHOPPING', templateMode: businessName, bookingPreview:lang==='es'?'Reserva tu próxima visita':'Book your next visit', commercePreview: t.catalog, interactHint:businessDescription, availabilityReady:lang==='es'?'Consulta los horarios disponibles':'Explore available times', commerceReady:t.catalog}
  const services=word('services'),crew=word('team')
  if(services)Object.assign(layoutUi,{commerceHeading:services,servicesHeading:services})
  if(crew)Object.assign(layoutUi,{teamHeading:crew})
  if(custom.texts?.browse)Object.assign(layoutUi,{exploreCatalog:word('browse'),viewServices:word('browse')})
  const coverMap=site.features.maps?site.business.mapsUrl||pointMapsUrl(placePoint(site.business))||undefined:undefined,coverPhone=site.features.calls&&site.business.phone?`tel:${site.business.phone}`:undefined
  const startLayoutBooking=(item?:TemplateItem,employeeId?:string)=>{const service=item?visibleCatalog.find(entry=>entry.id===item.id):visibleCatalog.find(entry=>entry.requiresAppointment);if(service)beginBooking(service,employeeId)}

  const viewLayoutItem=(item:TemplateItem)=>{const entry=visibleCatalog.find(row=>row.id===item.id);if(entry)openItem(entry);else setCatalog(true)}

  return <div ref={pageRoot} {...attributes} data-wf-editing={previewSite && onPageEdit ? true : undefined} className={`template-site client-template template-${site.design?.templateSlug||'custom'} visual-${visualStyle}${look?` ag ag-${look}`:''}`} style={styles}>
    {!catalog&&!selectedItem&&!booking&&!checkoutOpen&&returnLink}
    {(receiptStatus||returnedFromCheckout)&&<div className="cs-tracking-banner" role="status">{receiptStatus||(lang==='es'?'Volviste de Stripe. Si sales antes de completar el pago, la orden puede seguir pendiente hasta que venza el enlace.':'You returned from Stripe. If you leave before completing payment, the order may stay pending until the link expires.')}</div>}
    {table>0&&!trackingUrl&&<div className="cs-tracking-banner cs-table-banner" role="status"><Utensils size={18} aria-hidden="true"/><span>{tableName(table,lang)} · {lang==='es'?'Pide aquí y te lo llevamos.':'Order here and we bring it to you.'}</span></div>}
    {trackingUrl&&<div className="cs-tracking-banner"><span>{lang==='es'?'Sigue el progreso de tu orden.':'Follow the progress of your order.'}</span><a href={trackingUrl}>{lang==='es'?'Ver estado':'View status'} ↗</a><button onClick={copyTracking}>{lang==='es'?'Copiar':'Copy'}</button><span role="status">{copyStatus}</span></div>}
    {buyerReceipt&&<BuyerReceipt receipt={buyerReceipt} trackingUrl={buyerReceipt.demo?undefined:trackingUrl} lang={lang} colors={{primary,secondary:accent}} timeZone={receiptTimeZone||site.settings?.timezone} onClose={()=>setBuyerReceipt(null)}/>}
    <Suspense fallback={null}><TemplateLayout appearance={theme&&custom.mode==='auto'?{theme:theme.mode,setTheme:setPageMode}:undefined} trade={look?tradeBody(look):undefined} cleanHighlights={Boolean(look)} viewItem={viewLayoutItem} cover={look&&<StyleCover key={look+site.music?.welcomeId} look={look} config={layoutConfig} es={lang==='es'} artist={businessName} music={!hidden.includes('music')&&musicEligible&&site.music?.tracks.length?site.music:undefined} autoplay={!previewSite} social={!hidden.includes('social')&&<TemplateSocialLinks links={socialLinks} lang={lang}/>} book={item=>startLayoutBooking(item)} view={viewLayoutItem} table={tableName(table,lang)} catalog={site.features.products!==false||site.features.services!==false?()=>setCatalog(true):undefined} locationHref={coverMap} phoneHref={coverPhone} edit={previewSite?onPageEdit:undefined}/>} allowFullscreen={!previewSite} compositionManifest={previewSite&&Object.hasOwn(site.design||{},'composition')?site.design.composition:site.design?.publishedComposition} storefront={previewSite?undefined:{siteId:site.siteId,slug:site.slug}} featured={site.business.carousels?.featured} musicAvailable={musicEligible} aboutUrls={site.business.aboutUrls} onPageEdit={previewSite?onPageEdit:undefined} hideAbout={hidden.includes('about')} config={layoutConfig} ui={layoutUi} language={lang} setLanguage={setLang} startBooking={startLayoutBooking} teamBooking={teamBooking} setCatalogOpen={setCatalog} setCartOpen={open=>{setBooking(null);setCheckoutOpen(open)}} cart={cart} logoUrl={site.business.logoUrl} locationHref={coverMap} phoneHref={coverPhone} catalogEnabled={site.features.products!==false||site.features.services!==false}
      social={!hidden.includes('social')&&<TemplateSocialLinks links={socialLinks} lang={lang}/>}
      music={!look&&!hidden.includes('music')&&musicEligible&&site.music?.tracks.length?<TemplateMusic key={site.siteId+':'+site.music.welcomeId} music={site.music} artist={businessName} lang={lang} allowAutoplay={!previewSite}/>:undefined}
      map={site.features.maps && (site.business.address || site.business.mapsUrl || site.business.point) ? <TemplateMap location={site.business.address||''} mapsUrl={site.business.mapsUrl} point={site.business.point} language={lang}/> : undefined}
      extraSections={locations.length>0&&<section className="template-section cs-locations" id="locations"><div className="template-section-heading"><div><small>{lang==='es'?'VISÍTANOS':'VISIT US'}</small><h2>{lang==='es'?'Nuestras localidades':'Our locations'}</h2></div></div><div className="cs-location-grid">{locations.map(location=><article data-audience-location={location.id} key={location.id}><h3>{location.name}</h3>{location.address&&<p>{location.address}</p>}{location.phone&&<a href={`tel:${location.phone}`}>{location.phone}</a>}{site.features.maps&&<DirectionsSheet lang={lang} name={location.name} address={location.address} mapsUrl={location.mapsUrl} point={placePoint(location)}/>}</article>)}</div></section>}
      contact={<div className="cs-contact-grid">
          <div className="cs-contact-links">
            {site.features.calls&&site.business.phone&&<a {...linkEditor('phone')} href={`tel:${site.business.phone}`}>☎ {site.business.phone}</a>}
            {site.business.email&&<a {...linkEditor('email')} href={`mailto:${site.business.email}`}>✉ {site.business.email}</a>}
            {site.features.maps&&(site.business.mapsUrl||site.business.point)&&(previewSite?<a {...linkEditor('mapsUrl')} href={site.business.mapsUrl||pointMapsUrl(placePoint(site.business))} target="_blank" rel="noreferrer">Google Maps ↗</a>:<DirectionsSheet lang={lang} name={businessName} address={site.business.address} mapsUrl={site.business.mapsUrl} point={placePoint(site.business)}/>)}
          </div>
          {site.features.form&&<form className="cs-contact-form" onSubmit={submitContact}>
            <input aria-label={lang==='es'?'Nombre':'Name'} autoComplete="name" maxLength={180} placeholder={lang==='es'?'Nombre':'Name'} value={contact.name} onChange={e=>setContact({...contact,name:e.target.value})} required/>
            <input aria-label="Email" autoComplete="email" maxLength={320} type="email" placeholder="Email" value={contact.email} onChange={e=>setContact({...contact,email:e.target.value})} required/>
            <input aria-label={lang==='es'?'Teléfono':'Phone'} autoComplete="tel" type="tel" maxLength={80} placeholder={lang==='es'?'Teléfono':'Phone'} value={contact.phone} onChange={e=>setContact({...contact,phone:e.target.value})}/>
            <textarea aria-label={lang==='es'?'Mensaje':'Message'} maxLength={5000} placeholder={lang==='es'?'Mensaje':'Message'} value={contact.message} onChange={e=>setContact({...contact,message:e.target.value})} required/>
            <div hidden aria-hidden="true"><label>Website<input name="website" tabIndex={-1} autoComplete="off" value={contact.website} onChange={e=>setContact({...contact,website:e.target.value})}/></label></div>
            <CustomerDataNotice lang={lang} businessName={businessName}/>
            <BusinessPolicies policies={site.business.policies} lang={lang} businessName={businessName}/>
            <button className="template-solid">{t.send}</button>
            {contactStatus&&<small role="status">{contactStatus}</small>}
          </form>}
        </div>}
      footer={<footer className="template-footer"><div><strong>{businessName}</strong><span>{businessCategory}</span></div><nav><a href="#template-top">{lang==='es'?'Inicio':'Home'}</a><a href="#contact">{t.contact}</a><BusinessPolicies policies={site.business.policies} lang={lang} businessName={businessName}/></nav></footer>}
    /></Suspense>

    <AnimatedOverlay open={Boolean(catalog)}>{catalog&&<div className="template-modal-backdrop" style={{visibility:selectedItem || booking || checkoutOpen ? 'hidden' : undefined}} aria-hidden={Boolean(selectedItem || booking || checkoutOpen)} onMouseDown={()=>setCatalog(false)}><section className="template-catalog-modal" role="dialog" aria-modal="true" onMouseDown={e=>e.stopPropagation()}>{!selectedItem&&!booking&&!checkoutOpen&&returnLink}<header><div><small>CATALOG</small><h2>{t.available}</h2></div><button className="template-modal-close catalog-close" onClick={()=>setCatalog(false)}>×</button></header>{visibleCatalog.length===0?<p>{t.empty}</p>:<div className="template-catalog-modal-grid">{products.map(({key,item,rows,hasVariants})=><CatalogCard key={key} choose={hasVariants||hasModifiers(item)} item={layoutConfig.items.find(entry=>entry.id===item.id)!} accent={layoutConfig.accent} language={lang} ui={templateUi[lang]} disabled={rows.every(row=>row.inventory===0)} bookEnabled={site.features.bookings} cartEnabled={site.features.cart!==false} onView={()=>previewSite&&onPageEdit?onPageEdit('catalog',item.id):openItem(item)} onBook={()=>beginBooking(item)} onAdd={source=>hasVariants||hasModifiers(item)?openItem(item):add(item,source)}/>)}</div>}</section></div>}</AnimatedOverlay>

    <AnimatedOverlay open={Boolean(selectedItem)}>{selectedItem&&shownItem&&<div className="template-modal-backdrop" onMouseDown={()=>setSelectedItem(null)}><article className="template-detail-modal" role="dialog" aria-modal="true" onMouseDown={event=>event.stopPropagation()}>{returnLink}<button className="template-modal-close" onClick={()=>setSelectedItem(null)}>×</button><div className="template-detail-image">{shownItem.imageUrl&&<img src={shownItem.imageUrl} alt=""/>}</div><div className="template-detail-copy"><small>{selectedItem.type==='service'?templateUi[lang].serviceType:templateUi[lang].product}</small><h2>{selectedVariants?productName(selectedItem,lang):itemName(selectedItem)}</h2><strong aria-live="polite">{selectedVariants&&!variantChoice&&priceRange(selectedVariants).min!==priceRange(selectedVariants).max?(lang==='es'?'Desde ':'From ')+money(priceRange(selectedVariants).min):money(lineUnitCents(shownItem,{modifiers:extras})/100)}</strong><p>{itemDescription(shownItem)}</p>{selectedVariants&&<VariantPicker key={productKey(selectedItem)} rows={selectedVariants} lang={lang} initial={variantChoice} soldOut={row=>row.inventory===0} onPick={setVariantChoice}/>}{site.features.cart!==false&&hasModifiers(shownItem)&&<ModifierPicker item={shownItem} lang={lang} picked={extras} onPick={setExtras} price={value=>money(value/100)}/>}{selectedItem.requiresAppointment&&<span>{selectedItem.duration} min</span>}<div className="template-detail-actions">{(selectedVariants?selectedVariants.every(row=>row.inventory===0):selectedItem.inventory===0)?<span>{lang==='es'?'Agotado':'Sold out'}</span>:selectedItem.requiresAppointment&&site.features.bookings?<button className="template-solid" onClick={()=>beginBooking(selectedItem)}>{t.book}</button>:!selectedItem.requiresAppointment&&site.features.cart!==false?<button className="template-solid" disabled={Boolean(selectedVariants)&&(!variantChoice||variantChoice.inventory===0)||!modifiersValid(shownItem,extras)} onClick={event=>{add(shownItem,event.currentTarget,extras);setSelectedItem(null);setCheckoutOpen(true)}}>{selectedVariants&&!variantChoice?(lang==='es'?'Elige una opción':'Choose an option'):missingGroup(shownItem,extras)?(lang==='es'?'Elige: ':'Choose: ')+modifierName(missingGroup(shownItem,extras)!,lang):t.shop}</button>:null}<button className="template-outline" onClick={()=>setSelectedItem(null)}>{templateUi[lang].close}</button></div></div></article></div>}</AnimatedOverlay>

    <AnimatedOverlay open={Boolean(booking)}>{booking&&<div className="cs-modal"><section>{!checkoutOpen&&returnLink}<header><div><small>BOOKING</small><h2>{(()=>{const service=site.catalog.find(x=>x.id===booking.serviceId);return service?itemName(service):''})()}</h2></div><button onClick={()=>setBooking(null)}>×</button></header><div className="cs-booking"><label>{lang==='es'?'Selecciona un servicio':'Choose a service'}<select value={booking.serviceId} onChange={event=>{const service=visibleCatalog.find(item=>item.id===event.target.value&&item.requiresAppointment);if(service){setAvailableDates({});setBooking({...booking,serviceId:service.id,employeeId:teamBooking?teamBookingId:'any',date:'',start:''})}}}>{visibleCatalog.filter(item=>item.requiresAppointment).map(item=><option key={item.id} value={item.id}>{itemName(item)}</option>)}</select></label>{locations.length>0&&<label>{lang==='es'?'Localidad':'Location'}<select value={booking.locationId} onChange={e=>{const locationId=e.target.value;setAvailableDates({});setBooking({...booking,locationId,employeeId:teamBooking?teamBookingId:site.employees.some(employee=>employee.id===booking.employeeId&&employee.locationIds?.includes(locationId))?booking.employeeId:'any',date:'',start:''})}}><option value="">—</option>{locations.map(location=><option value={location.id} key={location.id}>{location.name}</option>)}</select></label>}{teamBooking?<p>{lang==='es'?'Agenda del equipo':'Team calendar'}</p>:<label>{t.team}<select value={booking.employeeId} disabled={locations.length>0&&!booking.locationId} onChange={e=>{setAvailableDates({});setBooking({...booking,employeeId:e.target.value,date:'',start:''})}}><option value="any">{lang==='es'?'Cualquier profesional disponible':'Any available professional'}</option>{employees.map(x=><option key={x.id} value={x.id}>{x.name} · {employeeRole(x)}</option>)}</select></label>}{!teamBooking&&employees.length===0&&<p role="status">{locations.length>0&&!booking.locationId?(lang==='es'?'Selecciona una localidad para ver los profesionales.':'Select a location to see professionals.'):(lang==='es'?'Este servicio no tiene profesionales disponibles. Contacta al negocio para coordinar.':'No professionals are available for this service. Contact the business to arrange it.')}</p>}<section className="cs-booking-date"><div className="cs-booking-date-heading"><strong>{t.date}</strong><div role="group" aria-label={lang==='es'?'Vista de fechas':'Date view'}><button type="button" className={calendarView?'active':''} aria-pressed={calendarView} onClick={()=>setCalendarView(true)}>{t.calendarView}</button><button type="button" className={!calendarView?'active':''} aria-pressed={!calendarView} onClick={()=>setCalendarView(false)}>{t.quickDate}</button></div></div>{calendarView?<MonthCalendar month={bookingMonth} locale={lang} timeZone={site.settings?.timezone||'America/Puerto_Rico'} selectedDate={booking.date} availability={availableDates} loading={calendarLoading} onMonthChange={setBookingMonth} onSelectDate={date=>setBooking({...booking,date,start:''})}/>:<label className="cs-quick-date"><span>{t.date}</span><input type="date" min={currentDate(site.settings?.timezone)} value={booking.date} onChange={e=>{const date=e.target.value;if(date)setBookingMonth(date.slice(0,7));setBooking({...booking,date,start:''})}}/></label>}</section><fieldset><legend>{t.times}</legend>{!bookingAgendaReady&&locations.length>0&&!booking.locationId?<p>{lang==='es'?'Selecciona una sucursal para ver horarios.':'Choose a location to view times.'}</p>:!bookingAgendaReady?null:slotsLoading?<p role="status">{lang==='es'?'Consultando…':'Checking…'}</p>:!booking.date?<p>{lang==='es'?'Selecciona un día disponible.':'Choose an available day.'}</p>:slots.length===0?<p>{lang==='es'?'No quedan horarios para este día.':'No times remain for this day.'}</p>:slots.map(slot=><button type="button" className={booking.start===slot.start?'active':''} key={slot.start} onClick={()=>setBooking({...booking,start:slot.start})}>{new Date(slot.start).toLocaleTimeString(lang==='es'?'es-PR':'en-US',{hour:'numeric',minute:'2-digit',timeZone:site.settings?.timezone||'America/Puerto_Rico'})}</button>)}</fieldset>{previewSite&&<button type="button" className="cs-primary" onClick={()=>{const item=site.catalog.find(item=>item.id===booking.serviceId);if(item){setBuyerReceipt(demoReceipt(businessName,[{name:itemName(item),quantity:1,unitAmount:Math.round(item.price*100),amount:Math.round(item.price*100)}],'demo',undefined,site.business.logoUrl));setBooking(null)}}}>{lang==='es'?'Ver recibo de demostración · sin reservar':'View demo receipt · no booking'}</button>}{!previewSite&&site.settings?.waitlistEnabled===true&&<WaitlistRequest key={[booking.serviceId,booking.employeeId,booking.locationId].join(':')} siteId={site.siteId} serviceId={booking.serviceId} employeeId={teamBooking||booking.employeeId==='any'?'':booking.employeeId} locationId={booking.locationId} date={booking.date} lang={lang}/>}<button className="cs-primary" disabled={!booking.start} onClick={()=>setCheckoutOpen(true)}>{t.continue}</button></div></section></div>}</AnimatedOverlay>

    {(calendarUrl||calendarInvitationStatus&&calendarInvitationStatus!=='none')&&<div className="cs-tracking-banner" role="status"><span>{calendarInvitationStatus==='sent'?(lang==='es'?'WebFactory solicitó tu invitación de Google Calendar. Cuando la recibas, acéptala para sincronizar cambios o cancelaciones. No crees una copia manual.':'Your Google Calendar invitation was requested. Accept it to get updates or cancellations. Do not create a manual copy.'):calendarInvitationStatus==='pending'?(lang==='es'?'La invitación de Google Calendar está pendiente. Consulta tu correo antes de añadir otra copia.':'Your Google Calendar invitation is pending. Check your email before adding another copy.'):(lang==='es'?'Cita confirmada. Guarda tu reservación en tu calendario.':'Appointment confirmed. Save your booking to your calendar.')}</span>{calendarUrl&&<a href={calendarUrl} target="_blank" rel="noreferrer">{lang==='es'?'Añadir al calendario':'Add to calendar'} ↗</a>}{manageUrl&&<a href={manageUrl} target="_blank" rel="noreferrer">{lang==='es'?'Administrar reserva':'Manage booking'} ↗</a>}</div>}
    <AnimatedOverlay open={Boolean(checkoutOpen)}>{checkoutOpen&&<div className="cs-modal cs-checkout-overlay">
      <CheckoutFrame brand={{name:businessName,logo:site.business.logoUrl}} lang={lang} booking={Boolean(booking)} busy={busy} onClose={()=>setCheckoutOpen(false)} dark={templateButtonInk(cream)==='#fff'}>
        {returnLink}
        <form onSubmit={checkout}>
          {locations.length>0&&!booking&&<CheckoutSection title={lang==='es'?'Sucursal':'Location'} icon={MapPin}>
            <label className="cs-location-select"><span className="wf-checkout-sr-only">{lang==='es'?'Selecciona una sucursal':'Choose a location'}</span><select name="location" value={selectedLocationId} onChange={event=>setSelectedLocationId(event.target.value)} required><option value="">—</option>{locations.map(location=><option key={location.id} value={location.id}>{location.name}</option>)}</select></label>
          </CheckoutSection>}
          {atTable&&<CheckoutSection title={lang==='es'?'Tu mesa':'Your table'} icon={Utensils}>
            <label className="cs-location-select"><span>{table?(lang==='es'?'Te llevamos el pedido aquí':'We bring your order here'):(lang==='es'?'Escoge tu mesa si quieres que te lo lleven':'Choose your table to have it brought to you')}</span><select name="table" value={table} onChange={event=>setTableVisit({...tableVisit!,table:Number(event.target.value)})}><option value={0}>{lang==='es'?'No estoy en una mesa':'I am not at a table'}</option>{Array.from({length:tables},(_,index)=><option key={index} value={index+1}>{tableName(index+1,lang)}</option>)}</select></label>
          </CheckoutSection>}
          {fulfillmentMethods.length>0&&<CheckoutSection title={booking?(lang==='es'?'Lugar del servicio':'Service location'):(lang==='es'?'Modalidad de entrega':'Fulfillment method')} icon={MapPin}>
            <label>{booking?(lang==='es'?'Dónde recibir el servicio':'Where to receive service'):(lang==='es'?'Cómo recibir el pedido':'How to receive your order')}<select required name="fulfillmentMethod" value={selectedFulfillment} onChange={event=>setDeliveryMethod(event.target.value)}><option value="">{lang==='es'?'Selecciona':'Choose'}</option>{fulfillmentMethods.map(method=><option key={method} value={method}>{method==='business'?(lang==='es'?'En el comercio':'At business'):method==='onsite'?(lang==='es'?'Servicio a domicilio':'On-site service'):method==='pickup'?(lang==='es'?'Recogido en el comercio':'Store pickup'):method==='shipping'?(lang==='es'?'Envío por correo':'Shipping'):(lang==='es'?'Entrega directa':'Direct delivery')}</option>)}</select></label>
            {selectedFulfillment==='pickup'&&<div className="wf-checkout-appointment"><strong>{locations.find(location=>location.id===selectedLocationId)?.name||businessName}</strong><span>{locations.length?locations.find(location=>location.id===selectedLocationId)?.address||'' : site.business.address}</span><span>{lang==='es'?'Recoge el pedido cuando el negocio confirme que está listo.':'Collect your order when the business confirms it is ready.'}</span>{!previewSite&&site.features.maps&&<DirectionsSheet lang={lang} name={locations.find(location=>location.id===selectedLocationId)?.name||businessName} address={locations.length?locations.find(location=>location.id===selectedLocationId)?.address:site.business.address} mapsUrl={locations.length?locations.find(location=>location.id===selectedLocationId)?.mapsUrl:site.business.mapsUrl} point={placePoint(locations.length?locations.find(location=>location.id===selectedLocationId):site.business)}/>}</div>}
            {fulfillmentNeedsAddress&&<><p className="wf-checkout-note">{booking?(lang==='es'?'El servicio incluye el traslado según la configuración del negocio. Solo Puerto Rico.':'Travel is included in the configured service price. Puerto Rico only.'):(lang==='es'?'Entrega incluida en los precios del comercio. Solo Puerto Rico.':'Fulfillment included in merchant prices. Puerto Rico only.')}</p><div className="wf-checkout-fields">
              <label>{lang==='es'?'Dirección':'Address'}<input required autoComplete="address-line1" maxLength={180} value={deliveryAddress.street} onChange={event=>setDeliveryAddress({...deliveryAddress,street:event.target.value})}/></label>
              <label>{lang==='es'?'Apartamento / unidad (opcional)':'Apartment / unit (optional)'}<input autoComplete="address-line2" maxLength={80} value={deliveryAddress.unit} onChange={event=>setDeliveryAddress({...deliveryAddress,unit:event.target.value})}/></label>
              <label>{lang==='es'?'Urbanización (opcional)':'Urbanization (optional)'}<input maxLength={120} value={deliveryAddress.urbanization} onChange={event=>setDeliveryAddress({...deliveryAddress,urbanization:event.target.value})}/></label>
              <label>{lang==='es'?'Municipio':'Municipality'}<select required autoComplete="address-level2" value={deliveryAddress.municipality} onChange={event=>setDeliveryAddress({...deliveryAddress,municipality:event.target.value})}><option value="">—</option>{municipalities.map(town=><option key={town}>{town}</option>)}</select></label>
              <label>{lang==='es'?'Código postal':'ZIP code'}<input required autoComplete="postal-code" inputMode="numeric" pattern="00[679][0-9]{2}(-[0-9]{4})?" maxLength={10} value={deliveryAddress.postalCode} onChange={event=>setDeliveryAddress({...deliveryAddress,postalCode:event.target.value})}/></label>
              <label>{lang==='es'?'País':'Country'}<input value="Puerto Rico" readOnly/></label>
            </div>{!previewSite&&(selectedFulfillment==='delivery'||selectedFulfillment==='onsite')&&<LocationConfirmation lang={lang} address={[deliveryAddress.street,deliveryAddress.unit,deliveryAddress.urbanization,deliveryAddress.municipality,deliveryAddress.postalCode].filter(Boolean).join(', ')} value={confirmedLocation} onConfirm={value=>setLocationConfirmation(value?{key:locationKey,value}:null)}/>}</>}
          </CheckoutSection>}
          {booking&&<CheckoutSection title={lang==='es'?'Detalles de la cita':'Appointment details'} icon={CalendarDays}>
            <div className="wf-checkout-appointment">
              <strong>{site.catalog.find(item=>item.id===booking.serviceId)?itemName(site.catalog.find(item=>item.id===booking.serviceId)!):''}</strong>
              <span>{booking.employeeId===teamBookingId?(lang==='es'?'Agenda del equipo':'Team calendar'):booking.employeeId==='any'?(lang==='es'?'Cualquier profesional disponible':'Any available professional'):site.employees.find(employee=>employee.id===booking.employeeId)?.name}</span>
              {booking.start&&<span>{new Date(booking.start).toLocaleString(lang==='es'?'es-PR':'en-US',{dateStyle:'medium',timeStyle:'short',timeZone:site.settings?.timezone||'America/Puerto_Rico'})}</span>}
              {locations.find(location=>location.id===booking.locationId)&&<span>{locations.find(location=>location.id===booking.locationId)?.name}</span>}
            </div>
          </CheckoutSection>}
          <CheckoutSection title={t.customer} icon={UserRound}>
            {!previewSite&&consumerUser?.email&&<div className="wf-checkout-import"><button type="button" disabled={busy||profileImport==='loading'} onClick={()=>void importMarketplaceContact()}>{profileImport==='loading'?(lang==='es'?'Cargando datos…':'Loading details…'):(lang==='es'?'Usar datos de mi Marketplace':'Use my Marketplace details')}</button>{profileImport==='done'&&<small role="status">{lang==='es'?'Datos añadidos. Puedes verificarlos antes de continuar.':'Details added. Review them before continuing.'}</small>}{profileImport==='error'&&<small role="status">{lang==='es'?'No pudimos cargar tu perfil. Puedes completar los campos manualmente.':'Could not load your profile. You can enter your details manually.'}</small>}</div>}
            <div className="wf-checkout-fields">
              <label>{lang==='es'?'Nombre':'Name'}<input name="customerName" autoComplete="name" maxLength={180} value={customer.name} onChange={event=>setCustomer({...customer,name:event.target.value})} required/></label>
              <label>{lang==='es'?'Correo electrónico':'Email'}<input name="customerEmail" type="email" autoComplete="email" maxLength={320} value={customer.email} onChange={event=>setCustomer({...customer,email:event.target.value})} required/></label>
              <label>{lang==='es'?'Teléfono':'Phone'}<input name="customerPhone" type="tel" autoComplete="tel" maxLength={80} value={customer.phone} onChange={event=>setCustomer({...customer,phone:event.target.value})}/></label>
            </div>
          </CheckoutSection>
          {!booking?<CheckoutSection title={lang==='es'?'Resumen de la orden':'Order summary'} icon={ShoppingCart}>
            <div className="cs-cart-lines" aria-live="polite">
              {cartItems.map(({line,item})=><div className="cs-cart-line" key={lineKey(line)}>
                <div className="wf-checkout-item">{item?.imageUrl&&<img src={item.imageUrl} alt="" loading="lazy"/>}<span>{item?itemName(item):''}{Boolean(line.modifiers?.length)&&<small>{modifierText(item,line.modifiers,lang)}</small>}<small>{lang==='es'?'Cantidad':'Quantity'}: {line.quantity}</small></span></div>
                <b>{money(lineUnitCents(item,line)/100*line.quantity)}</b>
                <button type="button" className="cs-cart-remove" disabled={busy} aria-label={`${lang==='es'?'Eliminar':'Remove'} ${item?lineTitle(item,line):''}`} onClick={()=>removeFromCart(lineKey(line))}>{lang==='es'?'Eliminar':'Remove'}</button>
              </div>)}
              {cartItems.length===0&&<p role="status">{lang==='es'?'Tu carrito está vacío.':'Your cart is empty.'}</p>}
              <strong>{lang==='es'?'Subtotal':'Subtotal'} <b>{money(total)}</b></strong>
              {!previewSite&&cartItems.length>0&&<><StorefrontCoupon siteId={site.siteId} lang={lang} disabled={busy||storePoints.using} subtotalCents={subtotalCents} state={storeCoupon}/>
                <PointsCode state={storePoints} lang={lang} disabled={busy} blocked={Boolean(storeCoupon.coupon)} className="wf-store-coupon wf-store-points"/>
                {storePoints.cents>0&&!storeCoupon.coupon&&<strong>{lang==='es'?'Total antes de impuestos':'Total before tax'} <b>{money((subtotalCents-storePoints.cents)/100)}</b></strong>}</>}
              <p className="wf-checkout-note">{lang==='es'?'El servidor calcula los impuestos y el total definitivo antes de confirmar el pago.':'Taxes and the final total are calculated by the server before payment is confirmed.'}</p>
              {removed&&<div className="cs-cart-notice" role="status"><span>{removed.name} · {lang==='es'?'Producto eliminado':'Item removed'}</span><button type="button" disabled={busy} onClick={undoRemove}>{lang==='es'?'Deshacer':'Undo'}</button></div>}
              {cartItems.length===0&&<button type="button" onClick={()=>{setCheckoutOpen(false);setCatalog(true)}}>{lang==='es'?'Explorar productos':'Browse products'}</button>}
            </div>
          </CheckoutSection>:<CheckoutSection title={lang==='es'?'Resumen de la reserva':'Booking summary'} icon={ClipboardList}>
            <div className="wf-checkout-summary"><span>{lang==='es'?'Precio del servicio':'Service price'}</span><strong>{money(site.catalog.find(item=>item.id===booking.serviceId)?.price||0)}</strong></div>
            {!previewSite&&<StorefrontCoupon siteId={site.siteId} lang={lang} disabled={busy} subtotalCents={bookingCents} state={storeCoupon}/>}
            {storeCoupon.cents>0&&site.paymentRules?.bookingPayment==='deposit'&&<div className="wf-checkout-summary"><span>{lang==='es'?'Depósito ahora':'Deposit now'}</span><strong>{money(bookingCharge(site.paymentRules,bookingCents,storeCoupon.cents).now/100)}</strong></div>}
            <p className="wf-checkout-note">{site.paymentRules?.bookingWithoutPayment?(lang==='es'?'No se requiere pago para confirmar esta reserva.':'No payment is required to confirm this booking.'):inPersonCheckout?(lang==='es'?'Pago presencial según la configuración del negocio.':'In-person payment according to the business settings.'):site.paymentRules?.bookingPayment==='deposit'?(lang==='es'?'Se cobrará el depósito configurado; el servidor calcula el importe final.':'The configured deposit will be charged; the server calculates the final amount.'):(lang==='es'?'El total definitivo se calcula en el servidor.':'The final total is calculated by the server.')}</p>
          </CheckoutSection>}
          {!inPersonCheckout&&<CheckoutSection title={lang==='es'?'Método de pago':'Payment method'} icon={CreditCard}>
            <CheckoutPaymentChoices value={paymentProvider} onChange={setPaymentProvider} stripe={Boolean(previewSite||site.paymentRules?.methods?.stripe&&site.paymentRules?.stripeAvailable)} ath={Boolean(previewSite||site.paymentRules?.athReady)} lang={lang} disabled={busy}/>
          </CheckoutSection>}
          <div className="wf-checkout-policies">
            <label className="check"><input type="checkbox" checked={customer.reviewOptIn} onChange={event=>setCustomer({...customer,reviewOptIn:event.target.checked})}/>{lang==='es'?'Quiero recibir emails opcionales para compartir una reseña. Puedo darme de baja.':'I would like optional review request emails. I can unsubscribe.'}</label>
            <CustomerDataNotice lang={lang} businessName={businessName}/>
            <BusinessPolicies policies={site.business.policies} lang={lang} businessName={businessName}/>
          </div>
          <button type="submit" disabled={busy||(!previewSite&&!inPersonCheckout&&!site.paymentRules?.athReady&&!(site.paymentRules?.methods?.stripe&&site.paymentRules?.stripeAvailable))||(!booking&&cartItems.length===0)||(locations.length>0&&!(booking?.locationId||selectedLocationId))||(fulfillmentMethods.length>0&&!selectedFulfillment)}>{busy?(lang==='es'?'Preparando…':'Preparing…'):previewSite?(lang==='es'?'Simular pago · Ver recibo':'Simulate payment · View receipt'):t.pay}</button>
        </form>
        <p className="wf-checkout-note">{previewSite?(lang==='es'?'Demostración local: no se procesan pagos, reservas ni emails. Los impuestos reales se calculan en el servidor.':'Local demo: no payments, bookings or emails are processed. Actual taxes are calculated on the server.'):inPersonCheckout?(lang==='es'?'Pagarás presencialmente en el negocio. La confirmación aparecerá después de guardar la reserva o el pedido.':'You will pay in person at the business. Confirmation appears after the booking or order is saved.'):(lang==='es'?`${paymentProvider==='ath_movil'?'ATH Móvil':'Stripe'} procesa el pago en la cuenta del negocio. El servidor verifica el pago antes de confirmar.`:`${paymentProvider==='ath_movil'?'ATH Móvil':'Stripe'} processes payment through the business account. The server verifies the payment before confirming.`)}</p>
        {error&&<div className="cs-error" role="alert">{error}</div>}
      </CheckoutFrame>
    </div>}</AnimatedOverlay>
  </div>
}

import {WaitlistRequest} from './BookingWaitlist'
