import {sendEmail} from './email.mjs'
export async function securityNotice(to,action){
 const change=action==='password'?'Contraseña actualizada / Password updated':
 action==='email'?'Cambio de correo solicitado / Email change requested':
 'Correo actualizado / Email updated'
 const text=change+'. Si no reconoces esta acción, contacta a support@webfactorypr.com. If this was not you, contact support@webfactorypr.com.'
 try{
  await sendEmail({to,subject:'WebFactory PR · '+change,text,html:'<p>'+text+'</p>',timeoutMs:5000})
 }catch{console.warn('Account security notice delivery failed')}
}
