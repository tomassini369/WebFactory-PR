import {useState,type FormEvent} from 'react'
import {ChevronDown,Download,Trash2} from 'lucide-react'
import AccountPassword from './AccountPassword'
import {marketplaceRequest} from './marketplace-api'
import {logout} from './portal-auth'

/** Take a copy of the personal data, or close the login for good. */
export default function CloseAccount({es,onBusy}:{es:boolean;onBusy:(busy:boolean)=>void}){
 const [open,setOpen]=useState(false),[password,setPassword]=useState(''),[word,setWord]=useState('')
 const [busy,setBusy]=useState(false),[error,setError]=useState('')
 const keyword=es?'ELIMINAR':'DELETE',ready=word.trim().toUpperCase()===keyword
 const working=(value:boolean)=>{setBusy(value);onBusy(value)}
 const reasons:Record<string,[string,string]>={
  business:['Esta cuenta también entra a un negocio. Ciérrala desde el portal del negocio, en Ajustes.','This login also opens a business. Close it from the business portal, in Settings.'],
  platform:['Esta cuenta es parte del equipo de WebFactory y no se cierra desde aquí.','This login belongs to the WebFactory team and cannot be closed here.'],
  ads:['Tienes un anuncio pagado activo. Podrás cerrar la cuenta cuando termine.','You have an active paid ad. You can close the account when it ends.'],
  mfa:['Vuelve a iniciar sesión y verifica tu segundo paso para continuar.','Sign in again and verify your second step to continue.'],
  password:['La contraseña no es correcta.','The password is not correct.'],
  preview:['Todo está correcto. En la vista previa no se borran cuentas reales.','Everything is correct. Real accounts are not deleted in the preview.'],
 }
 async function submit(event:FormEvent){
  event.preventDefault()
  setError('');working(true)
  try{
   const result=await marketplaceRequest('account',{action:'delete',confirmation:'ELIMINAR',password})
   if(result.deleted){
    await logout().catch(()=>{})
    window.location.replace('/')
    return
   }
   setError((reasons[String(result.reason)]||reasons.password)[es?0:1])
  }catch{setError(es?'No se pudo cerrar la cuenta. Inténtalo de nuevo.':'The account could not be closed. Try again.')}
  working(false)
 }
 return <div className="mk-security mk-close-account">
  <a className="mk-security-row" href="/.netlify/functions/marketplace-account" download="webfactory-mis-datos.json"><Download size={19} aria-hidden="true"/>{es?'Descargar mis datos':'Download my data'}</a>
  <button type="button" className="mk-security-row mk-danger" aria-expanded={open} disabled={busy} onClick={()=>{setOpen(!open);setPassword('');setWord('');setError('')}}><Trash2 size={19} aria-hidden="true"/>{es?'Cerrar mi cuenta':'Close my account'}<ChevronDown size={18} aria-hidden="true"/></button>
  {open&&<form className="mk-auth-form wf-login-form" onSubmit={submit}>
   <p>{es?'Se borran tu acceso, perfil y guardados. Tus reseñas dejan de verse y tus chats se cierran.':'Your login, profile and saved items are deleted. Your reviews stop showing and your chats are closed.'}</p>
   <p>{es?'Cada negocio conserva los recibos y citas que ya tenías con él. Si tienes una cita próxima, cancélala primero.':'Each business keeps the receipts and bookings you already had with it. If you have an upcoming booking, cancel it first.'}</p>
   <AccountPassword es={es} name="closePassword" label={es?'Contraseña actual':'Current password'} value={password} onChange={setPassword}/>
   <label>{es?'Escribe ELIMINAR para confirmar':'Type DELETE to confirm'}<input name="closeWord" value={word} autoComplete="off" autoCapitalize="characters" maxLength={20} required onChange={e=>setWord(e.target.value)}/></label>
   {error&&<p role="alert">{error}</p>}
   <button className="mk-danger" disabled={busy||!password||!ready}>{busy?(es?'Cerrando…':'Closing…'):(es?'Cerrar mi cuenta para siempre':'Close my account for good')}</button>
  </form>}
 </div>
}
