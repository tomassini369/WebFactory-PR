import {useEffect,useState} from 'react'
import {couponDiscount,type CouponTerms} from '../shared/coupons.mjs'
import {bookingCharge} from '../shared/booking-charge.mjs'

type Rules={bookingPayment?:string;bookingDepositPercent?:number}
type Ask=(input:Record<string,unknown>)=>Promise<any>
/** Coupons that work for appointments, on the full service price. */
export function useBookingCoupon(ask:Ask,active:boolean,priceCents:number) {
  const [on,setOn]=useState(false),[coupon,setCoupon]=useState<CouponTerms|null>(null)
  useEffect(()=>{setOn(false);setCoupon(null);if(!active)return;let live=true;ask({action:'coupons',for:'booking'}).then(result=>{if(live)setOn(result?.available===true)}).catch(()=>{});return()=>{live=false}},[active])
  const cents=couponDiscount(coupon,priceCents)
  return {ask,shown:priceCents>0&&(on||Boolean(coupon)),coupon,setCoupon,cents,payload:coupon&&cents>0?{couponCode:coupon.code,couponCents:cents}:{}}
}
export default function KioskBookingCoupon({state,rules,priceCents,lang}:{state:ReturnType<typeof useBookingCoupon>;rules?:Rules;priceCents:number;lang:'es'|'en'}) {
  const [text,setText]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('')
  const t=(es:string,en:string)=>lang==='es'?es:en,money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
  const {coupon,cents}=state,charge=bookingCharge(rules,priceCents,cents)
  if(!state.shown)return null
  const apply=async()=>{
    if(busy||!text.trim())return
    setBusy(true);setError('')
    try{const result=await state.ask({action:'coupon',for:'booking',code:text});state.setCoupon(result.coupon);setText('')}
    catch(reason){const parts=(reason instanceof Error?reason.message:'').split(' / ');setError((lang==='es'?parts[1]||parts[0]:parts[0])||t('No se pudo revisar el cupón.','The coupon could not be checked.'))}
    finally{setBusy(false)}
  }
  return <div className="kiosk-coupon">{coupon?<><p role="status"><strong>{t('Cupón','Coupon')} {coupon.code}{cents>0&&` · −${money(cents)}`}</strong>
      <span>{cents>0?t(`El servicio queda en ${money(charge.total)}`,`The service is now ${money(charge.total)}`)+(rules?.bookingPayment==='deposit'?t(` · depósito ${money(charge.now)}`,` · deposit ${money(charge.now)}`):'')+t(', antes del IVU.',', before tax.'):t(`Este cupón requiere un servicio de ${money(coupon.minimumCents)} o más.`,`This coupon needs a service of ${money(coupon.minimumCents)} or more.`)}</span></p>
      <button type="button" onClick={()=>{state.setCoupon(null);setError('')}}>{t('Quitar cupón','Remove coupon')}</button></>
    :<><label>{t('¿Tienes un cupón?','Have a coupon?')}<input value={text} disabled={busy} maxLength={30} autoComplete="off" autoCapitalize="characters" spellCheck={false} aria-invalid={Boolean(error)} onChange={event=>{setText(event.target.value);setError('')}} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();void apply()}}}/></label><button type="button" disabled={busy||!text.trim()} onClick={()=>void apply()}>{t('Aplicar','Apply')}</button></>}
    {error&&<p role="alert">{error}</p>}</div>
}
