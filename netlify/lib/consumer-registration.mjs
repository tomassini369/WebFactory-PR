import {registrationContact} from './consumer-contact.mjs';
import {consumerConsent} from './consumer-policy.mjs';
import {assertSameOrigin} from './client-auth.mjs';
import {authJson,readAuthPayload} from './auth-gateway.mjs';
import {validEmail} from './platform-utils.mjs';
export function consumerRegistration(identity){return async(req,context)=>{
 try{
  if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
  assertSameOrigin(req);
  const p=await readAuthPayload(req);
  if(p.action==='confirm'){
   if(typeof p.token!=='string'||!p.token||p.token.length>2048)return authJson({ok:false},400);
   const signedIn=await identity.confirm(p.token,context);
   return authJson({ok:true,signedIn:signedIn===true||signedIn?.signedIn===true,...(signedIn?.destination==="business"?{destination:"business"}:{})});
  }
  if(p.action==='resend'){
   const to=typeof p.email==='string'?p.email.trim().toLowerCase():'';
   // The same answer for unknown, confirmed and pending accounts.
   if(to.length<=320&&validEmail(to))await identity.resend(to);
   return authJson({ok:true},202);
  }
  const consent=consumerConsent(p);
  const email=typeof p.email==='string'?p.email.trim().toLowerCase():'';
  if(!validEmail(email)||email.length>320||typeof p.password!=='string'||Array.from(p.password).length<(p.action==='complete'?1:8)||p.password.length>1024||typeof p.name!=='string'||!p.name.trim()||p.name.length>100||p.acceptedTerms!==true)return authJson({ok:false,message:'Check the registration fields.'},400);
  const contact=registrationContact(p);
  if(!contact)return authJson({ok:false,message:'Check the phone number and municipality.'},400);
  const settings=await identity.settings();
  if(settings.disableSignup)return authJson({ok:false,message:'Registration is currently unavailable.'},503);
  let user;
  try{
   user=p.action==='complete'?await identity.verifyExisting(email,p.password,context)
    :await identity.signup(email,p.password,{full_name:p.name.trim()},context);
  }catch(error){
   if(p.action==='complete'||Number(error?.status)!==422)throw error;
  }
  if(user?.id&&identity.recordConsent){
   const created=await identity.recordConsent(user,consent,p.name.trim(),contact);
   if(created?.modified&&identity.welcome){
    const es=p.language==='es';
    const subject=es?'Te damos la bienvenida a WebFactory PR':'Welcome to WebFactory PR';
    const text=es?'Completaste tu registro en el Marketplace de WebFactory PR.':'You completed your WebFactory PR Marketplace registration.';
    const next=user.confirmedAt?(es?'Tu cuenta ya está activa.':'Your account is active.')
     :(es?'Abre el enlace del correo de confirmación y pulsa «Confirmar cuenta» para entrar a tu perfil.':'Open the link in your separate confirmation email and select “Confirm account” to enter your profile.');
    try{await identity.welcome({category:'info',to:email,subject,text:text+'\n\n'+next,language:es?'es':'en',timeoutMs:5000})}
    catch{console.warn('Marketplace welcome email delivery failed.')}
   }
   if(created?.modified&&user.confirmedAt)return authJson({ok:true,confirmationRequired:false},201);
  }
  // Same result for existing accounts and pending confirmations. No roles or
  // business membership are accepted from the browser or granted by signup.
  return authJson({ok:true,confirmationRequired:true},202);
 }catch(error){return authJson({ok:false,message:'Unable to complete registration.'},[400,403,413,415,429].includes(error?.status)?error.status:503)}
}}
