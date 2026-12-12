import {useId,useState} from 'react'
import {Eye,EyeOff} from 'lucide-react'
import './account-password.css'

export default function AccountPassword({es,label,name,value,onChange,fresh=false,hint=false}:{
 es:boolean;label:string;name:string;value:string;onChange:(s:string)=>void;fresh?:boolean;hint?:boolean
}){
 const id=useId(),[visible,show]=useState(false)
 const action=visible?(es?'Ocultar':'Hide'):(es?'Mostrar':'Show')
 return <div className="wf-account-secret">
  <label htmlFor={id}>{label}</label>
  <div>
   <input id={id} name={name} type={visible?'text':'password'} autoComplete={fresh?'new-password':'current-password'}
    value={value} required minLength={fresh?15:1} maxLength={1024} onChange={e=>onChange(e.target.value)}/>
   <button type="button" aria-controls={id} aria-label={action+' '+label.toLowerCase()} onClick={()=>show(!visible)}>
    {visible?<EyeOff size={19}/>:<Eye size={19}/>}
   </button>
  </div>
  {hint&&<small>{es?'Al menos 15 caracteres.':'At least 15 characters.'}</small>}
 </div>
}
