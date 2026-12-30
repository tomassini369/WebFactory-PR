import {useEffect,useState} from 'react'
import {couponDiscount,type CouponTerms} from '../shared/coupons.mjs'
import './storefront-coupon.css'

const ENDPOINT='/.netlify/functions/storefront-coupon'
/** The field appears only while the business has a coupon that works online. */
export function useStorefrontCoupon(siteId:string|undefined,open:boolean,subtotalCents:number,place:'online'|'booking'='online') {
  const [available,setAvailable]=useState(false),[coupon,setCoupon]=useState<CouponTerms|null>(null)
  useEffect(()=>{setAvailable(false);setCoupon(null)},[siteId,place])
  useEffect(()=>{
    if(!siteId||!open)return
    const controller=new AbortController()
    fetch(`${ENDPOINT}?${new URLSearchParams({siteId,for:place})}`,{signal:controller.signal}).then(response=>response.ok?response.json():null).then(result=>{if(!controller.signal.aborted)setAvailable(result?.available===true)}).catch(()=>{})
    return()=>controller.abort()
  },[siteId,open,place])
  return {place,available:available||Boolean(coupon),coupon,setCoupon,cents:couponDiscount(coupon,subtotalCents)}
}

export default function StorefrontCoupon({siteId,lang,disabled,subtotalCents,state}:{siteId:string;lang:'es'|'en';disabled:boolean;subtotalCents:number;state:ReturnType<typeof useStorefrontCoupon>}) {
  const [text,setText]=useState(''),[checking,setChecking]=useState(false),[error,setError]=useState('')
  const t=(es:string,en:string)=>lang==='es'?es:en,money=(cents:number)=>new Intl.NumberFormat(lang==='es'?'es-PR':'en-US',{style:'currency',currency:'USD'}).format(cents/100)
  const {coupon,cents}=state
  if(!state.available)return null
  const apply=async()=>{
    if(checking||disabled||!text.trim())return
    setChecking(true);setError('')
    try{
      const response=await fetch(ENDPOINT,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,code:text,for:state.place})})
      const result=await response.json().catch(()=>null)
      if(!response.ok||!result?.coupon){
        // The server answers in both languages, English first.
        const parts=String(result?.message||'').split(' / ')
        throw new Error(response.status===429?t('Demasiados intentos. Espera un minuto.','Too many tries. Wait a minute.'):lang==='es'?parts[1]||parts[0]:parts[0])
      }
      state.setCoupon(result.coupon);setText('')
    }catch(reason){setError(reason instanceof Error&&!(reason instanceof TypeError)&&reason.message||t('No se pudo revisar el cupón. Intenta de nuevo.','The coupon could not be checked. Try again.'))}
    finally{setChecking(false)}
  }
  const missing=coupon?coupon.minimumCents-subtotalCents:0
  return <div className="wf-store-coupon">
    {coupon?<>
      <div className="wf-store-coupon-applied" role="status"><span>{t('Cupón','Coupon')} {coupon.code}</span><b>{cents>0?`−${money(cents)}`:money(0)}</b><button type="button" className="cs-cart-remove" disabled={disabled} onClick={()=>{state.setCoupon(null);setError('')}}>{t('Quitar cupón','Remove coupon')}</button></div>
      {missing>0&&<p className="wf-checkout-note">{state.place==='booking'?t(`Este cupón requiere un servicio de ${money(coupon.minimumCents)} o más.`,`This coupon needs a service of ${money(coupon.minimumCents)} or more.`):t(`Añade ${money(missing)} más para usar este cupón. Todavía no descuenta.`,`Add ${money(missing)} more to use this coupon. No discount yet.`)}</p>}
      {cents>0&&<strong>{t('Total antes de impuestos','Total before tax')} <b>{money(subtotalCents-cents)}</b></strong>}
    </>:<label>{t('¿Tienes un cupón?','Have a coupon?')}<span className="wf-store-coupon-entry"><input name="coupon" autoComplete="off" autoCapitalize="characters" spellCheck={false} maxLength={30} value={text} disabled={disabled} aria-invalid={Boolean(error)} onChange={event=>{setText(event.target.value);setError('')}} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();void apply()}}}/><button type="button" disabled={disabled||checking||!text.trim()} onClick={()=>void apply()}>{checking?t('Revisando…','Checking…'):t('Aplicar','Apply')}</button></span></label>}
    {error&&<p className="wf-store-coupon-error" role="alert">{error}</p>}
  </div>
}
