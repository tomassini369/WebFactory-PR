import type {PointsCodeState} from './usePointsCode'

/** Shared words and steps; the store and the kiosk each bring their own styles. */
export default function PointsCode({state,lang,disabled,blocked,className,inputClass=''}:{state:PointsCodeState;lang:'es'|'en';disabled:boolean;blocked:boolean;className:string;inputClass?:string}) {
  const t=(es:string,en:string)=>lang==='es'?es:en,money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100),count=(value:number)=>value.toLocaleString('en-US')
  const {shown,reward,sent,busy}=state,locked=disabled||busy
  if(!state.available)return null
  const missing=shown?shown.rules.rewardPoints-shown.balance:0
  return <div className={className} role="group" aria-label={t('Tus puntos','Your points')}>
    {shown?<>
      <p role="status"><strong>{t(`Tienes ${count(shown.balance)} puntos`,`You have ${count(shown.balance)} points`)}</strong></p>
      {state.using?<button type="button" disabled={locked} onClick={()=>state.setUsing(false)}>{t(`Quitar puntos (−${money(reward.cents)})`,`Remove points (−${money(reward.cents)})`)}</button>
      :missing>0?<p>{t(`Te faltan ${count(missing)} para ${money(shown.rules.rewardCents)} de descuento.`,`${count(missing)} more for ${money(shown.rules.rewardCents)} off.`)}</p>
      :!reward.points?<p>{t(`Puedes usarlos en compras de ${money(shown.rules.rewardCents)} o más.`,`They work on purchases of ${money(shown.rules.rewardCents)} or more.`)}</p>
      :blocked?<p>{t('Quita el cupón para usar tus puntos.','Remove the coupon to use your points.')}</p>
      :<button type="button" disabled={locked} onClick={()=>state.setUsing(true)}>{t(`Usar ${count(reward.points)} puntos · −${money(reward.cents)}`,`Use ${count(reward.points)} points · −${money(reward.cents)}`)}</button>}
    </>:sent?<>
      <p role="status">{t('Si ese email tiene puntos aquí, te llegará un código de 6 números. Vence en 10 minutos.','If that email has points here, a 6-digit code is on its way. It expires in 10 minutes.')}</p>
      <label>{t('Código','Code')}<input className={inputClass} name="points-code" inputMode="numeric" autoComplete="one-time-code" pattern="[0-9]*" maxLength={6} value={state.code} disabled={locked} onChange={event=>state.setCode(event.target.value.replace(/\D/g,'').slice(0,6))} onKeyDown={event=>{if(event.key==='Enter'){event.preventDefault();if(state.code.length===6)void state.check()}}}/></label>
      <button type="button" disabled={locked||state.code.length!==6} onClick={()=>void state.check()}>{busy?t('Revisando…','Checking…'):t('Ver mis puntos','See my points')}</button>
      <button type="button" disabled={locked} onClick={()=>void state.send()}>{t('Pedir otro código','Get another code')}</button>
    </>:<button type="button" disabled={locked} onClick={()=>void state.send()}>{busy?t('Enviando…','Sending…'):t('Usar mis puntos','Use my points')}</button>}
    {state.error&&<p role="alert">{state.error}</p>}
  </div>
}
