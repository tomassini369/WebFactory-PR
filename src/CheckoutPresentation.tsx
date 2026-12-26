import {useEffect,useId,useRef,useState,type ReactNode} from 'react'
import type {LucideIcon} from 'lucide-react'
import './checkout-presentation.css'
type Language='es'|'en'
type Brand={name:string;logo?:string}
export function MerchantCheckoutBrand({name,logo}:Brand){
 const [failed,setFailed]=useState('')
 return <div className="wf-checkout-brand">{logo&&failed!==logo?<img src={logo} alt={name} onError={()=>setFailed(logo)}/>:<strong>{name}</strong>}</div>
}
export function CheckoutSection({title,icon:Icon,children}:{title:string;icon:LucideIcon;children:ReactNode}){
 const titleId=useId()
 return <section className="wf-checkout-section" aria-labelledby={titleId}><h3 id={titleId}><Icon size={20} aria-hidden={true}/>{title}</h3>{children}</section>
}
// Only presentation and focus; the caller owns reservations, cart, payments and data.
export function CheckoutFrame({brand,lang,booking,busy,dark,onClose,children}:{brand:Brand;lang:Language;booking:boolean;busy:boolean;dark:boolean;onClose:()=>void;children:ReactNode}){
 const headingId=useId(),root=useRef<HTMLElement>(null),close=useRef<HTMLButtonElement>(null)
 useEffect(()=>{
  const previous=document.activeElement
  close.current?.focus({preventScroll:true})
  return()=>{if(previous instanceof HTMLElement&&previous.isConnected)previous.focus({preventScroll:true})}
 },[])
 return <section ref={root} className="cs-checkout wf-universal-checkout" data-checkout-theme={dark?'dark':'light'} role="dialog" aria-modal="true" aria-labelledby={headingId} onKeyDown={event=>{
  // BusinessPolicies contains its own top-layer native dialog; let it handle dismissal.
  if(event.target instanceof HTMLElement&&event.target.closest('dialog[open]'))return
  if(event.key==='Escape'&&!busy){event.preventDefault();event.stopPropagation();onClose()}
  if(event.key!=='Tab')return
  const controls=Array.from(root.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),select:not([disabled]),textarea:not([disabled]),a[href],[tabindex="0"]')||[]).filter(control=>control.tabIndex>=0&&control.getClientRects().length>0)
  const first=controls[0],last=controls[controls.length-1]
  if(event.shiftKey&&document.activeElement===first&&last){event.preventDefault();last.focus()}
  else if(!event.shiftKey&&document.activeElement===last&&first){event.preventDefault();first.focus()}
 }}>
  <header><MerchantCheckoutBrand {...brand}/><button ref={close} type="button" disabled={busy} aria-label={lang==='es'?'Cerrar checkout':'Close checkout'} onClick={onClose}>×</button></header>
  <h2 id={headingId} data-cart-flight-target>{booking?(lang==='es'?'Confirmar reserva':'Confirm booking'):(lang==='es'?'Finalizar compra':'Checkout')}</h2>
  {children}
 </section>
}

type Provider='stripe'|'ath_movil'
export function CheckoutPaymentChoices({stripe,ath,value,onChange,lang,disabled}:{stripe:boolean;ath:boolean;value:Provider;onChange:(provider:Provider)=>void;lang:Language;disabled:boolean}){
 const name=useId()
 const methods:Array<{id:Provider;label:string}>=[]
 if(stripe)methods.push({id:'stripe',label:lang==='es'?'Tarjeta · Stripe':'Card · Stripe'})
 if(ath)methods.push({id:'ath_movil',label:'ATH Móvil'})
 if(!methods.length)return <p role="status">{lang==='es'?'El negocio no tiene pagos en línea disponibles.':'Online payments are not available for this business.'}</p>
 return <fieldset className="wf-checkout-payment"><legend className="wf-checkout-sr-only">{lang==='es'?'Método de pago':'Payment method'}</legend>{methods.map(method=><label key={method.id}><input type="radio" name={name} value={method.id} checked={value===method.id} onChange={()=>onChange(method.id)} disabled={disabled}/><span>{method.label}</span></label>)}</fieldset>
}
