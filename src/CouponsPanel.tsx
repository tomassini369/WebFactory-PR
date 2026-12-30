import {useCallback,useEffect,useRef,useState,type FormEvent} from 'react'
import {COUPON_USES_MAX,couponCode,type Coupon,type CouponRow,type CouponState} from '../shared/coupons.mjs'
import {PortalPanel} from './PortalPanel'
import {useWorkspaceApi} from './training/workspace-services'
import './business-analytics.css'
import './money-flow.css'
import './coupons.css'

const FIRST=5
const TEXT:Record<CouponState,[string,string]>={ready:['Activo','Active'],paused:['En pausa','Paused'],waiting:['Aún no empieza','Not started'],ended:['Vencido','Ended'],used_up:['Usos agotados','No uses left']}

const WHERE:Record<Coupon['where'],[string,string]>={both:['En el POS y en la tienda en línea','At the POS and in the online store'],pos:['Solo en el POS','POS only'],online:['Solo en la tienda en línea','Online store only']}

/** Each business writes the rules of its own coupons. The register and the server apply them. */
export default function CouponsPanel({siteId,lang}:{siteId:string;lang:'es'|'en'}) {
  const api=useWorkspaceApi(),es=lang==='es',t=(sp:string,en:string)=>es?sp:en,locale=es?'es-PR':'en-US'
  const [rows,setRows]=useState<CouponRow[]|null>(null),[editing,setEditing]=useState<CouponRow|'new'|null>(null),[kind,setKind]=useState<Coupon['kind']>('percent')
  const [busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[all,setAll]=useState(false)
  const reads=useRef(0)
  const read=useCallback(async()=>{
    const turn=++reads.current
    try{const result=await api('/.netlify/functions/client-coupons?'+new URLSearchParams({siteId}));if(turn!==reads.current)return;if(!Array.isArray(result.coupons))throw new Error();setRows(result.coupons);setError('')}
    catch(reason){if(turn===reads.current)setError(reason instanceof Error&&reason.message||t('No se pudieron cargar los cupones.','Coupons could not be loaded.'))}
  },[api,siteId])
  useEffect(()=>{setRows(null);void read();return()=>{reads.current++}},[read])
  const money=(cents:number)=>new Intl.NumberFormat(locale,{style:'currency',currency:'USD'}).format(cents/100)
  const day=(value:string)=>new Intl.DateTimeFormat(locale,{timeZone:'UTC',day:'numeric',month:'short',year:'numeric'}).format(new Date(value+'T12:00:00Z'))
  const off=(coupon:Coupon)=>coupon.kind==='percent'?`${coupon.value}%`:money(coupon.value)
  const open=(value:CouponRow|'new')=>{setEditing(value);setKind(value==='new'?'percent':value.kind);setNotice('');setError('')}
  const send=async(action:'create'|'update',coupon:Coupon,done:string)=>{
    if(busy)return
    setBusy(true);setError('');setNotice('')
    try{await api('/.netlify/functions/client-coupons',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({siteId,action,coupon})});setEditing(null);setNotice(done);await read()}
    catch(reason){setError(reason instanceof Error?reason.message:t('No se pudo guardar.','It could not be saved.'))}
    finally{setBusy(false)}
  }
  const terms=({code,kind,value,minimumCents,startsOn,endsOn,maxUses,oncePerCustomer,active,where}:Coupon):Coupon=>({code,kind,value,minimumCents,startsOn,endsOn,maxUses,oncePerCustomer,active,where})
  const save=(event:FormEvent<HTMLFormElement>)=>{
    event.preventDefault()
    const form=new FormData(event.currentTarget),number=(name:string)=>Number(form.get(name)||0),old=editing==='new'?null:editing
    const code=old?.code||couponCode(form.get('code')),startsOn=String(form.get('startsOn')),endsOn=String(form.get('endsOn'))
    if(startsOn&&endsOn&&endsOn<startsOn)return setError(t('El último día debe ser después del primero.','The last day must be after the first.'))
    void send(old?'update':'create',{code,kind,value:kind==='percent'?number('value'):Math.round(number('value')*100),minimumCents:Math.round(number('minimum')*100),startsOn,endsOn,maxUses:number('maxUses'),oncePerCustomer:form.has('once'),active:old?.active??true,where:String(form.get('where')) as Coupon['where']},old?t('Cambios guardados.','Changes saved.'):t(`Cupón ${code} creado.`,`Coupon ${code} created.`))
  }
  const current=editing==='new'?null:editing
  const form=editing&&<form key={current?.code||'new'} className="wf-money-form" onSubmit={save}>
    {!current&&<label>{t('Código','Code')}<input name="code" required autoFocus autoComplete="off" autoCapitalize="characters" spellCheck={false} minLength={3} maxLength={20} pattern="[A-Za-z0-9 \-]+" placeholder={t('Ej. VERANO10','e.g. SUMMER10')}/><small>{t('Letras y números. Es lo que dirá el cliente.','Letters and numbers. This is what the customer says.')}</small></label>}
    <label>{t('Tipo de descuento','Kind of discount')}<select value={kind} onChange={event=>setKind(event.target.value as Coupon['kind'])}><option value="percent">{t('Por ciento (%)','Percent (%)')}</option><option value="amount">{t('Cantidad fija ($)','Fixed amount ($)')}</option></select></label>
    <label key={kind}>{kind==='percent'?t('Descuento %','Discount %'):t('Descuento $','Discount $')}<input name="value" type="number" inputMode="decimal" required min={kind==='percent'?1:0.01} max={kind==='percent'?100:10000} step={kind==='percent'?1:0.01} defaultValue={current?.kind===kind?kind==='percent'?current.value:current.value/100:''}/></label>
    <label>{t('Compra mínima $','Minimum purchase $')}<input name="minimum" type="number" inputMode="decimal" min="0" max="100000" step="0.01" defaultValue={current?.minimumCents?current.minimumCents/100:''} placeholder={t('Sin mínimo','No minimum')}/></label>
    <label>{t('Primer día (opcional)','First day (optional)')}<input name="startsOn" type="date" defaultValue={current?.startsOn}/></label>
    <label>{t('Último día (opcional)','Last day (optional)')}<input name="endsOn" type="date" defaultValue={current?.endsOn}/></label>
    <label>{t('Usos en total','Total uses')}<input name="maxUses" type="number" inputMode="numeric" required min="1" max={COUPON_USES_MAX} step="1" defaultValue={current?.maxUses??100}/></label>
    <label>{t('Dónde funciona','Where it works')}<select name="where" defaultValue={current?.where||'both'}>{(['both','pos','online'] as const).map(value=><option key={value} value={value}>{WHERE[value][es?0:1]}</option>)}</select></label>
    <label className="wf-coupon-once"><input name="once" type="checkbox" defaultChecked={current?.oncePerCustomer}/><span>{t('Una vez por cliente','Once per customer')}<small>{t('Pide su email o teléfono al cobrar.','Asks for their email or phone at checkout.')}</small></span></label>
    <div><button type="submit" disabled={busy}>{busy?t('Guardando…','Saving…'):current?t('Guardar cambios','Save changes'):t('Crear cupón','Create coupon')}</button><button type="button" disabled={busy} onClick={()=>{setEditing(null);setError('')}}>{t('Cancelar','Cancel')}</button></div>
  </form>
  return <PortalPanel className="ca-panel wf-money wf-coupons"><header><h2>{t('Cupones','Coupons')}</h2><p>{t('Tú decides el descuento, las fechas y cuántas veces se usa. Funcionan en el POS, en las órdenes de tu tienda en línea o en ambos.','You decide the discount, the dates and how many times it is used. They work at the POS, on orders in your online store, or both.')}</p></header>
    {notice&&<p role="status">{notice}</p>}
    {error&&<div role="alert"><p>{error}</p>{!rows&&<button type="button" onClick={()=>{setError('');void read()}}>{t('Reintentar','Try again')}</button>}</div>}
    {!rows&&!error&&<p role="status">{t('Cargando cupones…','Loading coupons…')}</p>}
    {rows&&<>
      {editing==='new'?form:<button type="button" disabled={busy} onClick={()=>open('new')}>{t('Crear cupón','Create coupon')}</button>}
      {rows.length===0&&editing!=='new'&&<p>{t('Todavía no tienes cupones.','You have no coupons yet.')}</p>}
      {rows.length>0&&<section><h3>{t('Tus cupones','Your coupons')}</h3><ul>{(all?rows:rows.slice(0,FIRST)).map(coupon=><li key={coupon.code}><span><strong>{coupon.code} · {off(coupon)}</strong>
        <small>{TEXT[coupon.state][es?0:1]} · {t(`${coupon.used} de ${coupon.maxUses} usos`,`${coupon.used} of ${coupon.maxUses} uses`)}{coupon.pending>0&&t(` · ${coupon.pending} por pagar`,` · ${coupon.pending} awaiting payment`)}</small>
        <small>{[WHERE[coupon.where][es?0:1],coupon.discountCents>0&&t(`${money(coupon.discountCents)} en descuentos`,`${money(coupon.discountCents)} in discounts`),coupon.minimumCents>0&&t(`Compra mínima ${money(coupon.minimumCents)}`,`Minimum ${money(coupon.minimumCents)}`),coupon.startsOn&&coupon.state==='waiting'&&t(`Desde el ${day(coupon.startsOn)}`,`From ${day(coupon.startsOn)}`),coupon.endsOn&&t(`Hasta el ${day(coupon.endsOn)}`,`Until ${day(coupon.endsOn)}`),coupon.oncePerCustomer&&t('Una vez por cliente','Once per customer')].filter(Boolean).join(' · ')}</small></span>
        {editing===coupon?form:<div className="wf-coupon-actions"><button type="button" disabled={busy} aria-label={`${t('Editar','Edit')}: ${coupon.code}`} onClick={()=>open(coupon)}>{t('Editar','Edit')}</button><button type="button" disabled={busy} aria-label={`${coupon.active?t('Pausar','Pause'):t('Activar','Turn on')}: ${coupon.code}`} onClick={()=>void send('update',{...terms(coupon),active:!coupon.active},coupon.active?t(`Cupón ${coupon.code} en pausa.`,`Coupon ${coupon.code} paused.`):t(`Cupón ${coupon.code} activado.`,`Coupon ${coupon.code} is on.`))}>{coupon.active?t('Pausar','Pause'):t('Activar','Turn on')}</button></div>}</li>)}</ul>
        {rows.length>FIRST&&<button type="button" aria-expanded={all} onClick={()=>setAll(value=>!value)}>{all?t('Ver menos','Show less'):t(`Ver ${rows.length-FIRST} más`,`Show ${rows.length-FIRST} more`)}</button>}</section>}
      <p className="wf-an-note">{t('El descuento se resta antes del IVU. Un pago por QR o en línea cancelado o vencido devuelve el uso; un reembolso no.','The discount is taken off before sales tax. A cancelled or expired QR or online payment gives the use back; a refund does not.')}</p>
    </>}
  </PortalPanel>
}
