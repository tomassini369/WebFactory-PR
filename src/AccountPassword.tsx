import {useId,useState} from 'react'
import {Eye,EyeOff,LockKeyhole} from 'lucide-react'
import './account-password.css'

export default function AccountPassword({es,label,name,value,onChange,fresh=false,hint=false,loading=false,invalid=false,disabled=false}:{
 es:boolean;label:string;name:string;value:string;onChange:(s:string)=>void;fresh?:boolean;hint?:boolean;loading?:boolean;invalid?:boolean;disabled?:boolean
}){
 const id=useId(),[visible,show]=useState(false)
 const length=Array.from(value).length
 const score=!value?0:length<8||new Set(value).size<4?1:length<12?2:length<16?3:4
 const strengthLabel=(es?['Sin evaluar','Baja','Media','Buena','Alta']:['Not rated','Weak','Fair','Good','Strong'])[score]
 const action=visible?(es?'Ocultar':'Hide'):(es?'Mostrar':'Show')
 return <div className="wf-account-secret">
  <label htmlFor={id}><span className="wf-auth-field-caption"><LockKeyhole size={16} aria-hidden="true"/>{label}</span></label>
  <div>
   {loading
    ? <input id={id} className="consumer-loading-field" type="text" autoComplete="off" readOnly tabIndex={-1}/>
    : <input id={id} name={name} disabled={disabled} aria-invalid={invalid||undefined} type={visible?'text':'password'} autoComplete={fresh?'new-password':'current-password'}
    value={value} required minLength={fresh?8:1} maxLength={1024} onChange={e=>onChange(e.target.value)}/>}
   <button type="button" disabled={loading||disabled} aria-controls={id} aria-label={action+' '+label.toLowerCase()} onClick={()=>show(!visible)}>
    {visible?<EyeOff size={19}/>:<Eye size={19}/>}
   </button>
  </div>
  {hint&&<small>{es?'Al menos 8 caracteres.':'At least 8 characters.'}</small>}
  {hint&&<small className="wf-password-strength" data-level={score}>
   <span id={id+'-strength'}>{es?'Fortaleza estimada':'Estimated strength'}</span>
   <span aria-live="polite">{strengthLabel}</span>
   <meter min={0} max={4} low={2} high={3} optimum={4} value={score} aria-labelledby={id+'-strength'} aria-valuetext={strengthLabel}/>
  </small>}
 </div>
}
