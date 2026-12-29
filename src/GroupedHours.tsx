import {useState,type ReactNode} from 'react'
import {BUSINESS_WEEK} from '../shared/business-hours.mjs'
type DayHours={enabled:boolean;open:string;close:string}
type Language='es'|'en'
const WEEK_DAYS = BUSINESS_WEEK.map(day=>day.es)
const dayLabel=(day:string,lang:Language)=>lang==='es'?day:BUSINESS_WEEK.find(row=>row.es===day)?.en||day
// Match the browser's local time convention without converting wall times to another zone.
const clock = new Intl.DateTimeFormat(undefined, {hour:'numeric', minute:'2-digit', timeZone:'UTC'})
function displayHour(value:string){
  if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(value))return value
  return clock.format(new Date('2000-01-01T'+value+':00Z'))
}
export function GroupedHours({hours,onChange,lang,children,keys}:{children?:ReactNode;keys?:Record<string,string>;hours:Record<string,DayHours>;onChange:(value:Record<string,DayHours>)=>void;lang:Language}){
  const es=lang==='es'
  const [selected,setSelected]=useState<string[]>(WEEK_DAYS.slice(0,5))
  const [opening,setOpening]=useState('09:00'),[closing,setClosing]=useState('17:00')
  const keyFor=(day:string)=>keys?.[day]||day
  const apply=(enabled:boolean)=>onChange({...hours,...Object.fromEntries(selected.map(day=>[keyFor(day),{...hours[keyFor(day)],open:enabled?opening:hours[keyFor(day)]?.open||"09:00",close:enabled?closing:hours[keyFor(day)]?.close||"17:00",enabled}]))})
  const invalid=opening>=closing||!opening||!closing
  return <div className="wf-group-hours">
    <fieldset className="wf-hours-selection"><legend>{es?'Selecciona los días que comparten horario':'Select days sharing the same hours'}</legend>
      <div className="wf-hours-presets">{[[es?'Lun–Vie':'Mon–Fri',WEEK_DAYS.slice(0,5)],[es?'Lun–Sáb':'Mon–Sat',WEEK_DAYS.slice(0,6)],[es?'Todos':'Every day',WEEK_DAYS]].map(([label,days])=><button type="button" key={String(label)} onClick={()=>setSelected([...days])}>{label}</button>)}</div>
      <div className="wf-hours-presets">{WEEK_DAYS.map(day=><label key={day}><input type="checkbox" aria-label={dayLabel(day,lang)} checked={selected.includes(day)} onChange={event=>setSelected(current=>event.target.checked?[...current,day]:current.filter(value=>value!==day))}/><span aria-hidden="true">{keys?dayLabel(day,lang).slice(0,3):dayLabel(day,lang)}</span></label>)}</div>
    </fieldset>
    <div className="wf-field-grid"><label className="wf-field"><span>{es?'Abre':'Opens'}</span><input type="time" value={opening} onChange={e=>setOpening(e.target.value)}/></label><label className="wf-field"><span>{es?'Cierra':'Closes'}</span><input type="time" value={closing} onChange={e=>setClosing(e.target.value)}/></label></div>
    {invalid&&<p role="alert">{es?'El cierre debe ser posterior a la apertura.':'Closing must be after opening.'}</p>}
    <div className="wf-hours-presets"><button type="button" disabled={invalid||!selected.length} onClick={()=>apply(true)}>{es?'Aplicar horario':'Apply hours'}</button><button type="button" disabled={!selected.length} onClick={()=>apply(false)}>{es?'Cerrar días seleccionados':'Close selected days'}</button></div>
    <div className="wf-hours-summary">{WEEK_DAYS.map(day=>{const item=hours[keyFor(day)]||{enabled:false,open:'09:00',close:'17:00'};return <div key={day}><strong>{dayLabel(day,lang)}</strong><span>{item.enabled?displayHour(item.open)+' – '+displayHour(item.close):(es?'Cerrado':'Closed')}</span></div>})}</div>
    <details className="wf-builder-disclosure"><summary>{es?'Ajustar días individualmente':'Adjust individual days'}</summary>{children??<div className="wf-hours-editor">{WEEK_DAYS.map(day=>{const item=hours[keyFor(day)]||{enabled:false,open:'09:00',close:'17:00'};const update=(patch:Partial<DayHours>)=>onChange({...hours,[keyFor(day)]:{...item,...patch}});return <article key={day}><label><input type="checkbox" checked={item.enabled} onChange={e=>update({enabled:e.target.checked})}/><strong>{dayLabel(day,lang)}</strong></label>{item.enabled?<div><input aria-label={dayLabel(day,lang)+' '+(es?'apertura':'opening')} type="time" value={item.open} onChange={e=>update({open:e.target.value})}/><span>–</span><input aria-label={dayLabel(day,lang)+' '+(es?'cierre':'closing')} type="time" value={item.close} onChange={e=>update({close:e.target.value})}/></div>:<em>{es?'Cerrado':'Closed'}</em>}</article>})}</div>}</details>
  </div>
}
