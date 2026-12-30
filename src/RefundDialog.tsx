import {useEffect,useId,useRef,useState,type FormEvent} from 'react'
import {manualRefundLeft,manualRefundMethod,type RefundMethod} from '../shared/refunds.mjs'
import './refund-dialog.css'

type Paid=Parameters<typeof manualRefundLeft>[0]&{transactionId:string;kind:'order'|'booking';customer?:{name?:string}}
type Saved={refundHistory?:{refundId:string;drawer?:string;athConfirmed?:boolean}[]}
/** Writes down a refund the business already made by hand. It never sends money. */
export default function RefundDialog({record,lang,send,onClose}:{record:Paid;lang:'es'|'en';send:(input:{method:RefundMethod;amountCents:number;reason:string;requestId:string})=>Promise<Saved>;onClose:(message?:string)=>void}) {
  const dialog=useRef<HTMLDialogElement>(null),title=useId(),request=useRef(crypto.randomUUID()),left=manualRefundLeft(record)
  const t=(es:string,en:string)=>lang==='es'?es:en,money=(cents:number)=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(cents/100)
  const [method,setMethod]=useState<RefundMethod>(manualRefundMethod(record)),[amount,setAmount]=useState((left/100).toFixed(2)),[reason,setReason]=useState('')
  // After a lost answer the same refund is repeated, never a different one.
  const [sent,setSent]=useState(false),[busy,setBusy]=useState(false),[error,setError]=useState('')
  useEffect(()=>{if(!dialog.current?.open)dialog.current?.showModal()},[])
  const submit=async(event:FormEvent)=>{
    event.preventDefault()
    if(busy)return
    setBusy(true);setSent(true);setError('')
    try {
      const saved=await send({method,amountCents:Math.round(Number(amount)*100),reason,requestId:request.current}),entry=saved.refundHistory?.find(row=>row.refundId==='refund_'+request.current)
      onClose([t('Reembolso registrado.','Refund recorded.'),
        entry?.drawer==='written'?t('Se restó de la caja abierta.','It was taken off the open register.'):entry?.drawer==='closed'?t('La caja está cerrada, así que no se restó de ningún turno.','The register is closed, so no shift was changed.'):'',
        entry?.athConfirmed===true?t('ATH Móvil lo confirma.','ATH Móvil confirms it.'):entry?.athConfirmed===false?t('ATH Móvil todavía no lo muestra. Verifica en ATH Business que lo enviaste.','ATH Móvil does not show it yet. Check in ATH Business that you sent it.'):''].filter(Boolean).join(' '))
    } catch(reason) {
      setError(reason instanceof Error&&reason.message||t('No se pudo confirmar. Intenta de nuevo; no se registrará dos veces.','It could not be confirmed. Try again; it will not be recorded twice.'))
      if((reason as {status?:number})?.status===400){setSent(false);request.current=crypto.randomUUID()}
      setBusy(false)
    }
  }
  return <dialog ref={dialog} className="wf-refund" aria-labelledby={title} onCancel={event=>{if(busy)event.preventDefault()}} onClose={()=>onClose()}>
    <form onSubmit={submit}>
      <h2 id={title}>{t('Registrar reembolso','Record refund')}</h2>
      <p>{record.customer?.name||record.transactionId} · {t(`Máximo ${money(left)}`,`Maximum ${money(left)}`)}</p>
      <fieldset disabled={sent}>
        <label>{t('Cómo lo devolviste','How you gave it back')}<select value={method} onChange={event=>setMethod(event.target.value as RefundMethod)}><option value="cash">{t('Efectivo','Cash')}</option><option value="ath">ATH Móvil</option></select></label>
        <label>{t('Cantidad $','Amount $')}<input type="number" inputMode="decimal" required min="0.01" max={left/100} step="0.01" value={amount} onChange={event=>setAmount(event.target.value)}/></label>
        <label>{t('Motivo (opcional)','Reason (optional)')}<input maxLength={120} value={reason} onChange={event=>setReason(event.target.value)}/></label>
      </fieldset>
      <p className="wf-refund-note"><strong>{t('Esto no envía dinero.','This does not send money.')}</strong> {method==='cash'?t('Entrega el efectivo al cliente. Se restará de la caja si está abierta.','Hand the cash to the customer. It is taken off the register if it is open.'):t('Envía el reembolso desde ATH Business y anótalo aquí.','Send the refund from ATH Business and write it down here.')}{Math.round(Number(amount)*100)>=left&&record.kind==='order'?t(' Si devuelves toda la compra, los productos vuelven al inventario.',' When the whole purchase is refunded, products go back to stock.'):''}</p>
      {error&&<p role="alert">{error}</p>}
      <div><button type="submit" className="wf-refund-main" disabled={busy}>{busy?t('Guardando…','Saving…'):t('Registrar reembolso','Record refund')}</button><button type="button" disabled={busy} onClick={()=>dialog.current?.close()}>{t('Cancelar','Cancel')}</button></div>
    </form>
  </dialog>
}
