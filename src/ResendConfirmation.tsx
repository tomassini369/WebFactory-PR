import {useState} from 'react'
import {MailPlus} from 'lucide-react'
import {marketplaceRequest} from './marketplace-api'
/** Sends the email confirmation link again. The answer never says whether the account exists. */
export default function ResendConfirmation({lang,email,label}:{lang:'es'|'en';email:string;label?:string}){
 const t=(es:string,en:string)=>lang==='es'?es:en,[state,setState]=useState<'idle'|'busy'|'sent'|'limited'|'failed'>('idle')
 async function send(){setState('busy');try{await marketplaceRequest('register',{action:'resend',email});setState('sent')}catch(error){setState((error as {status?:number}).status===429?'limited':'failed')}}
 if(state==='sent')return <p className="mk-resend-note" role="status">{t('Si tu cuenta está sin confirmar, recibirás un enlace nuevo. Revisa también el correo no deseado. Si no llega, espera 15 minutos antes de pedir otro.','If your account is not confirmed yet, you will receive a new link. Check your spam folder too. If it does not arrive, wait 15 minutes before asking for another one.')}</p>
 return <><button type="button" className="mk-resend" disabled={state==='busy'} aria-busy={state==='busy'} onClick={()=>void send()}><MailPlus size={18} aria-hidden="true"/>{state==='busy'?t('Enviando…','Sending…'):label||t('Reenviar correo','Resend email')}</button>
  {(state==='failed'||state==='limited')&&<p className="mk-resend-note" role="alert">{state==='limited'?t('Espera unos minutos antes de pedir otro correo.','Wait a few minutes before asking for another email.'):t('No pudimos enviar el correo. Intenta otra vez.','We could not send the email. Try again.')}</p>}</>
}
