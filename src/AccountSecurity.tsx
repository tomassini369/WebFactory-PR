import {AccountPanel} from './ConsumerControls'
import {CircleCheck,ShieldCheck} from 'lucide-react'
import {useEffect,useState,type FormEvent} from 'react'
import {ChevronDown,LockKeyhole,Mail} from 'lucide-react'
import AccountPassword from './AccountPassword'
import {marketplaceRequest} from './marketplace-api'
import {logout} from './portal-auth'

export default function AccountSecurity({panel=false,es,email,token='',returnTo='/cuenta'}:{panel?:boolean;es:boolean;email:string;token?:string;returnTo?:string}){
 const [mode,setMode]=useState(token?'confirm-email':''),[busy,setBusy]=useState(false)
 const [password,setPassword]=useState(''),[next,setNext]=useState(''),[repeat,setRepeat]=useState('')
 const [error,setError]=useState(''),[notice,setNotice]=useState('')
 const [verified,verify]=useState(false)
 useEffect(()=>{const c=new AbortController();verify(false)
  marketplaceRequest('credentials',{action:'status'},c.signal).then(r=>{if(!c.signal.aborted)verify(r.verified===true)}).catch(()=>{})
  return ()=>c.abort()
 },[email])
 function reset(action:string){
  setMode(action);setPassword('');setNext('');setRepeat('');setError('');setNotice('')
 }
 async function submit(event:FormEvent){
  event.preventDefault()
  setError('')
  if(mode==='email'&&next.trim().toLowerCase()===email.toLowerCase())return setError(es?'Usa un correo diferente.':'Use a different email address.')
  if(mode==='email'?next.trim().toLowerCase()!==repeat.trim().toLowerCase():next!==repeat)return setError(es?'Los campos no coinciden.':'The fields do not match.')
  setBusy(true)
  try{
   const result=await marketplaceRequest('credentials',{action:mode,password,value:token||next})
   if(result.reason==='linked')return setError(es?'Correo vinculado a permisos de acceso. Contacta a soporte para cambiarlo.':'Email linked to access permissions. Contact support to change it.')
   if(result.reason==='mfa')return setError(es?'Vuelve a iniciar sesión y verifica tu segundo factor.':'Sign in again and verify your second factor.')
   if(result.pending){
    reset('');setNotice(es?'Revisa el nuevo correo y abre el enlace para confirmar el cambio.':'Check the new inbox and open the link to confirm the change.')
   }else{
    await logout()
    window.location.replace(returnTo)
   }
  }catch{setError(es?'No se pudo guardar. Verifica tu contraseña actual y los datos.':'Could not save. Check your current password and details.')}
  finally{setBusy(false)}
 }
 const content=<div className="mk-security">
  <h3>{es?'Acceso y seguridad':'Sign-in and security'}</h3>
  <p>{email}</p>
  {verified&&<p><CircleCheck size={16}/> {es?'Correo confirmado':'Email verified'}</p>}
  {!token&&['email','password','sessions'].map(key=><button type="button" className="mk-security-row" key={key} disabled={busy}
    aria-expanded={mode===key} onClick={()=>reset(mode===key?'':key)}>
    {key==='email'?<Mail size={19}/>:<LockKeyhole size={19}/>}
    {key==='sessions'?(es?'Cerrar todas las sesiones del portal':'Sign out of all portal sessions'):key==='email'?(es?'Cambiar correo electrónico':'Change email'):(es?'Cambiar contraseña':'Change password')}<ChevronDown size={18}/>
  </button>)}
  {mode&&<form className="mk-auth-form wf-login-form" onSubmit={submit} key={mode}>
   {token&&<h3>{es?'Confirmar cambio de correo':'Confirm email change'}</h3>}
   <small>{es?'Este cambio afecta tu acceso a WebFactory. Cuando se complete, inicia sesión de nuevo.':'This changes your WebFactory login. Sign in again after the change.'}</small>
   <AccountPassword es={es} name="currentPassword" label={es?'Contraseña actual':'Current password'} value={password} onChange={setPassword}/>
   {mode==='email'&&<>
    <label>{es?'Nuevo correo electrónico':'New email'}<input name="newEmail" type="email" maxLength={320} required value={next} onChange={e=>setNext(e.target.value)}/></label>
    <label>{es?'Confirmar correo electrónico':'Confirm email'}<input name="repeatEmail" type="email" maxLength={320} required value={repeat} onChange={e=>setRepeat(e.target.value)}/></label>
   </>}
   {mode==='password'&&<>
    <AccountPassword es={es} name="newPassword" label={es?'Nueva contraseña':'New password'} fresh hint value={next} onChange={setNext}/>
    <AccountPassword es={es} name="repeatPassword" label={es?'Confirmar contraseña':'Confirm password'} fresh value={repeat} onChange={setRepeat}/>
   </>}
   {error&&<p role="alert">{error}</p>}
   <button disabled={busy}>{busy?'…':mode==='sessions'?(es?'Cerrar sesiones':'Sign out'):token?(es?'Confirmar cambio':'Confirm change'):(es?'Guardar cambios':'Save changes')}</button>
  </form>}
  {notice&&<p role="status">{notice}</p>}
 </div>
 if(!panel||token)return content
 return <AccountPanel title={es?'Acceso y seguridad':'Sign-in and security'} icon={ShieldCheck} locked={busy} onClose={()=>reset('')}
  caption={<small>{email.slice(0,1)}••••{email.slice(email.lastIndexOf('@'))} {verified&&<span><CircleCheck size={15}/>{es?'Verificado':'Verified'}</span>}</small>}>
  {content}
 </AccountPanel>
}
