import {useState,type FormEvent,type ReactNode} from 'react'
import {CloudOff,LockKeyhole,LogOut,MailCheck,ShieldAlert,UserCheck,type LucideIcon} from 'lucide-react'
import CalleFranja from './calle-boricua/CalleFranja'
import ResendConfirmation from './ResendConfirmation'
import type {ConsumerProfile} from './marketplace-api'
import './consumer-account.css'
export type AccountBlock='failed'|'expired'|'unconfirmed'
/** Signed in, but the account is not open yet: it says why and gives one clear next step. */
export default function AccountPending({lang,email,profile,blocked,busy,error,message,onRetry,onAccept,onSignOut,privacy}:{lang:'es'|'en';email:string;profile:ConsumerProfile|null;blocked:AccountBlock;busy:boolean;error:string;message:string;onRetry:()=>void;onAccept:()=>void;onSignOut:()=>void;privacy:ReactNode}){
 const es=lang==='es',t=(a:string,b:string)=>es?a:b,[adult,setAdult]=useState(false),[accepted,setAccepted]=useState(false)
 const restricted=Boolean(profile?.restricted),activate=Boolean(profile&&!restricted),expired=!profile&&blocked==='expired'
 const [Icon,title,text]:[LucideIcon,string,string]=restricted?[ShieldAlert,t('Tu cuenta está en revisión','Your account is under review'),t('Estamos revisando si cumple los requisitos. Escribe a info@webfactorypr.com para revisarla o eliminarla. No envíes documentos de identidad.','We are checking whether it meets the requirements. Write to info@webfactorypr.com to review or delete it. Do not send identity documents.')]
  :activate?[UserCheck,t('Activa tu cuenta','Activate your account'),t('Confirma tu edad y acepta los términos para usar tu cuenta del Marketplace.','Confirm your age and accept the terms to use your Marketplace account.')]
  :blocked==='expired'?[LockKeyhole,t('Tu sesión venció','Your session expired'),t('Por seguridad, inicia sesión otra vez para ver tu cuenta.','For your security, sign in again to see your account.')]
  :blocked==='unconfirmed'?[MailCheck,t('Confirma tu correo','Confirm your email'),t('Abre el enlace que enviamos a tu correo y vuelve aquí.','Open the link we sent to your email, then come back here.')]
  :[CloudOff,t('No pudimos abrir tu cuenta','We could not open your account'),t('Tus datos no se han perdido. Revisa tu conexión e intenta otra vez.','Your information is safe. Check your connection and try again.')]
 return <section className="mac-pending"><div className="mac-card mac-identity"><CalleFranja/>
  <div className="mac-pending-body" role={activate?undefined:'alert'}><span aria-hidden="true"><Icon size={30}/></span><h2>{title}</h2><p>{text}</p>{email&&<p className="mac-pending-email">{email}</p>}</div>
  <div className="mac-pending-actions">
   {activate?<form onSubmit={(event:FormEvent)=>{event.preventDefault();onAccept()}}>
     <label><input type="checkbox" required checked={adult} disabled={busy} onChange={event=>setAdult(event.target.checked)}/><span>{t('Tengo 18 años o más.','I am 18 or older.')}</span></label>
     <label><input type="checkbox" required checked={accepted} disabled={busy} onChange={event=>setAccepted(event.target.checked)}/><span>{t('Acepto los ','I accept the ')}<a href="/terms" target="_blank" rel="noreferrer">{t('Términos','Terms')}</a>{t(' y la ',' and the ')}<a href="/privacy" target="_blank" rel="noreferrer">{t('Privacidad','Privacy Policy')}</a>.</span></label>
     <button className="mac-orange" disabled={busy} aria-busy={busy}>{busy?t('Activando…','Activating…'):t('Activar mi cuenta','Activate my account')}</button></form>
    :!restricted&&<button type="button" className="mac-orange" disabled={busy} onClick={expired?onSignOut:onRetry}>{expired?t('Iniciar sesión','Sign in'):blocked==='unconfirmed'?t('Ya lo confirmé','I confirmed it'):t('Intentar de nuevo','Try again')}</button>}
   {!profile&&blocked==='unconfirmed'&&email&&<ResendConfirmation lang={lang} email={email}/>}
   {activate&&error&&<button type="button" className="mac-pending-quiet" disabled={busy} onClick={onRetry}>{t('Recargar','Reload')}</button>}
   <a className="mac-blue" href="/">{t('Ir al Marketplace','Go to the Marketplace')}</a>
   {!expired&&<button type="button" className="mac-pending-quiet" disabled={busy} onClick={onSignOut}><LogOut size={18} aria-hidden="true"/>{t('Cerrar sesión','Sign out')}</button>}
  </div></div>
  {restricted&&privacy&&<div className="mac-card mac-rows">{privacy}</div>}
  {message&&<p className="mk-account-message" role="status">{message}</p>}{error&&<p className="mk-account-message" role="alert">{error}</p>}
 </section>
}
