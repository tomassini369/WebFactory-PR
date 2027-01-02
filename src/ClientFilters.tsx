import {useMemo,useState} from 'react'
import {clientAccount,clientNeedsAttention,clientPage,clientPlan,trialDaysLeft} from '../shared/client-directory.mjs'
import {recordLabel} from './RecordFilters'
import {portalSearchKey} from './portal-search'

type Row=Parameters<typeof clientAccount>[0]&{siteId:string;slug:string;businessName:string;ownerEmail:string;updatedAt:string}
type Criteria={query:string;page:string;plan:string;account:string}
type Order='recent'|'name'|'attention'
const empty:Criteria={query:'',page:'',plan:'',account:''}
// Not a saved state: it gathers late payments, ended trials and trials about to end.
const ATTENTION='attention'
const words:Record<string,[string,string]>={
  active:['Activo','Active'],setup_pending:['Por configurar','Setup pending'],preview:['Vista previa','Preview'],
  draft:['Borrador','Draft'],offline:['Fuera de línea','Offline'],suspended:['Suspendido','Suspended'],deleted:['Eliminado','Deleted'],
  published:['Publicado','Published'],live:['En línea','Online'],in_production:['En producción','In production'],trial:['En prueba','On trial'],
  not_started:['Sin empezar','Not started'],restricted:['Con restricciones','Restricted'],disconnected:['Desconectado','Disconnected'],
  held:['Apartado','Held'],unknown:['Sin estado','No status'],healthy:['Saludable','Healthy'],watch:['Observación','Watch'],
  warning:['Precaución','Warning'],critical:['Crítico','Critical'],order:['Orden','Order'],booking:['Cita','Booking']
}
export function platformLabel(value:string,es:boolean){
  const key=value.toLowerCase()
  return words[key]?.[es?0:1]||recordLabel(key,es)
}
const pages:Record<string,[string,string]>={active:['En línea','Online'],setup_pending:['Incompleta','Unfinished']}
const plans:Record<string,[string,string]>={
  basic:['Básico','Basic'],standard:['Standard','Standard'],premium:['Premium','Premium'],
  free:['Acceso gratuito','Complimentary access'],general:['Plan general','General plan'],none:['Sin plan','No plan']
}
const accounts:Record<string,[string,string]>={
  active:['Al día','Up to date'],trial:['En prueba','On trial'],trial_ended:['Prueba vencida','Trial ended'],
  past_due:['Pago atrasado','Payment late'],ending:['Se cancela pronto','Canceling soon'],canceled:['Cancelado','Canceled'],
  pending:['Pago por confirmar','Payment pending'],paused:['En pausa','Paused'],free:['Sin cargos','No charge'],none:['Sin suscripción','No subscription']
}
const pick=(table:Record<string,[string,string]>,key:string,es:boolean)=>table[key]?.[es?0:1]||platformLabel(key,es)
export const pageLabel=(row:Row,es:boolean)=>pick(pages,clientPage(row),es)
export const planLabel=(row:Row,es:boolean)=>pick(plans,clientPlan(row),es)
export function accountLabel(row:Row,es:boolean){
  const label=pick(accounts,clientAccount(row),es),days=trialDaysLeft(row)
  if(days===null)return label
  return `${label} · ${es?(days===1?'queda 1 día':`quedan ${days} días`):(days===1?'1 day left':`${days} days left`)}`
}

const read={page:clientPage,plan:(row:Row)=>clientPlan(row),account:(row:Row)=>clientAccount(row)}
type Field=keyof typeof read
export function useClientFilters<T extends Row>(rows:T[]){
  const [criteria,set]=useState(empty),[order,setOrder]=useState<Order>('recent')
  const result=useMemo(()=>{
    const term=portalSearchKey(criteria.query)
    const fits=(row:T,skip?:Field)=>(!term||[row.businessName,row.ownerEmail,row.slug,row.siteId].some(value=>portalSearchKey(value??'').includes(term)))&&
      (Object.keys(read) as Field[]).every(field=>field===skip||!criteria[field]||
        (criteria[field]===ATTENTION?clientNeedsAttention(row):read[field](row)===criteria[field]))
    // The list arrives with the latest change first, and equal stores keep that order.
    const matches=rows.filter(row=>fits(row))
    if(order==='name')matches.sort((a,b)=>a.businessName.localeCompare(b.businessName,'es',{sensitivity:'base'}))
    if(order==='attention')matches.sort((a,b)=>Number(clientNeedsAttention(b))-Number(clientNeedsAttention(a)))
    return {matches,pool:(field:Field)=>rows.filter(row=>fits(row,field))}
  },[rows,criteria,order])
  return {criteria,set,order,setOrder,rows,...result,find:(query:string)=>set({...empty,query}),active:Object.values(criteria).some(value=>value.trim())}
}

export function ClientFilters({filters,es,total}:{filters:ReturnType<typeof useClientFilters<Row>>;es:boolean;total:number}){
  const {criteria,set,order,setOrder,rows,matches,pool,active}=filters
  const fields:Array<[Field,string,Record<string,[string,string]>]>=[
    ['page',es?'Página':'Page',pages],['plan','Plan',plans],['account',es?'Pago':'Payment',accounts]
  ]
  return <search className="wf-record-filters" aria-label={es?'Filtrar clientes':'Filter clients'}>
    <label>{es?'Buscar clientes':'Search clients'}
      <input type="search" autoComplete="off" className="wfa-search" value={criteria.query}
        placeholder={es?'Negocio, email o enlace':'Business, email, or link'} onChange={e=>set({...criteria,query:e.target.value})}/>
    </label>
    {fields.map(([field,label,table])=>{
      // Each count follows the other filters, so it says how many would be shown.
      const near=pool(field),known=Object.keys(table)
      const keys=Array.from(new Set([...rows.map(row=>read[field](row) as string),criteria[field]].filter(key=>key&&key!==ATTENTION)))
        .sort((a,b)=>(known.indexOf(a)+1||99)-(known.indexOf(b)+1||99))
      const attention=near.filter(row=>clientNeedsAttention(row)).length
      return <label key={field}>{label}
        <select value={criteria[field]} onChange={e=>set({...criteria,[field]:e.target.value})}>
          <option value="">{es?'Todos':'All'}</option>
          {field==='account'&&(attention>0||criteria.account===ATTENTION)&&<option value={ATTENTION}>{es?'Necesita atención':'Needs attention'} ({attention})</option>}
          {keys.map(key=><option key={key} value={key}>{pick(table,key,es)} ({near.filter(row=>read[field](row)===key).length})</option>)}
        </select>
      </label>
    })}
    <label>{es?'Ordenar por':'Sort by'}
      <select value={order} onChange={e=>setOrder(e.target.value as Order)}>
        <option value="recent">{es?'Más recientes':'Most recent'}</option>
        <option value="name">{es?'Nombre':'Name'}</option>
        <option value="attention">{es?'Atención primero':'Attention first'}</option>
      </select>
    </label>
    <div className="wf-record-summary">
      <span role="status" aria-atomic="true">{matches.length} {es?'de':'of'} {rows.length} {es?(rows.length===1?'tienda':'tiendas'):(rows.length===1?'store':'stores')}
        {total>rows.length&&(es?`. Se muestran las ${rows.length} más recientes de ${total}.`:`. Showing the ${rows.length} most recent of ${total}.`)}</span>
      <button type="button" disabled={!active} onClick={()=>set(empty)}>{es?'Limpiar filtros':'Clear filters'}</button>
    </div>
  </search>
}
