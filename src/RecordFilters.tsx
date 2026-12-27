import {useMemo,useState} from 'react'
import './record-filters.css'

type Row={
  transactionId:string;bookingCode?:string;status:string;paymentStatus?:string
  customer?:{name?:string;email?:string};items?:Array<{name:string}>
}
type Criteria={query:string;status:string;paymentStatus:string}
const empty:Criteria={query:'',status:'',paymentStatus:''}
const fold=(value:string)=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase()
const labels:Record<string,[string,string]>={
  confirmed:['Confirmada','Confirmed'],completed:['Completada','Completed'],cancelled:['Cancelada','Cancelled'],
  pending_approval:['Por aprobar','Awaiting approval'],payment_pending:['Pago pendiente','Payment pending'],
  no_show:['Ausente','No-show'],paid:['Pagado','Paid'],paid_in_person:['Pagado presencialmente','Paid in person'],
  due:['Por cobrar','Payment due'],pending:['Pendiente','Pending'],partial:['Parcial','Partial'],
  refunded:['Reembolsado','Refunded'],partially_refunded:['Reembolso parcial','Partially refunded'],
  failed:['Fallido','Failed'],payment_failed:['Pago fallido','Payment failed'],
  payment_review_required:['Revisar pago','Payment review required'],fulfilled:['Entregada','Fulfilled'],
  processing:['En proceso','Processing'],unpaid:['Sin pagar','Unpaid'],expired:['Expirada','Expired']
}
export function recordLabel(value:string|undefined,es:boolean){
  return value ? labels[value]?.[es?0:1] || value.replaceAll('_',' ') : ''
}

export function useRecordFilters<T extends Row>(records:T[]){
  const [criteria,set]=useState(empty)
  const active=!!(criteria.query.trim()||criteria.status||criteria.paymentStatus)
  const index=useMemo(()=>records.map(r=>fold([r.transactionId,r.bookingCode,r.customer?.name,
    r.customer?.email,...(r.items||[]).map(item=>item.name)].join(' '))),[records])
  const matches=useMemo(()=>{
    const terms=fold(criteria.query).split(/\s+/).filter(Boolean)
    return records.filter((row,i)=>(!criteria.status||row.status===criteria.status)&&
      (!criteria.paymentStatus||row.paymentStatus===criteria.paymentStatus)&&terms.every(term=>index[i].includes(term)))
  },[records,criteria,index])
  return {criteria,set,active,matches,records}
}

type Props={filters:ReturnType<typeof useRecordFilters>;es:boolean;scope:'order'|'booking'|'agenda'}
export function RecordFilters({filters,es,scope}:Props){
  const {criteria,set,active,records,matches}=filters
  const title=scope==='agenda'?(es?'Agenda del período':'Current schedule'):scope==='order'?(es?'Órdenes':'Orders'):(es?'Reservaciones':'Bookings')
  if(!records.length&&!active&&!criteria.query)return null
  return <search className="wf-record-filters" aria-label={title}>
    <label>{es?'Buscar en':'Search'} {title}
      <input type="search" autoComplete="off" value={criteria.query}
        placeholder={es?'Cliente, código o artículo':'Customer, code or item'}
        onChange={e=>set({...criteria,query:e.target.value})}/>
    </label>
    {(['status','paymentStatus'] as const).map(field=>{
      const options=Array.from(new Set([...records.map(r=>r[field]),criteria[field]].filter((s):s is string=>!!s)))
      return <label key={field}>{field==='status'?(es?'Estado':'Status'):(es?'Pago':'Payment')}
        <select value={criteria[field]} onChange={e=>set({...criteria,[field]:e.target.value})}>
          <option value="">{es?'Todos':'All'}</option>
          {options.map(key=><option key={key} value={key}>{recordLabel(key,es)}</option>)}
        </select>
      </label>
    })}
    <div className="wf-record-summary">
      <span role="status" aria-atomic="true">{matches.length} {es?'de':'of'} {records.length} {es?'registros':'records'}</span>
      <button type="button" disabled={!active&&!criteria.query} onClick={()=>set(empty)}>{es?'Limpiar filtros':'Clear filters'}</button>
    </div>
  </search>
}
