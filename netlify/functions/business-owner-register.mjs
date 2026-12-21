import {signup, getSettings} from '@netlify/identity';
import {assertSameOrigin} from '../lib/client-auth.mjs';
import {authJson,readAuthPayload} from '../lib/auth-gateway.mjs';
import {getClientSite,normalizeEmail} from '../lib/client-store.mjs';
import {pendingOwner,rememberBusinessRegistration} from '../lib/business-owner-registration.mjs';
import {withHttpOnlyIdentityCookies} from '../lib/http-only-auth.mjs';
import {validEmail} from '../lib/platform-utils.mjs';
import {markNewBusinessMfaSetup} from '../lib/mfa-security.mjs';
import {sendEmail} from '../lib/email.mjs';

export default async(req,context)=>{
 if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
 try{
  assertSameOrigin(req);
  const p=await readAuthPayload(req),email=typeof p.email==='string'?normalizeEmail(p.email):'';
  if(!validEmail(email)||email.length>320||typeof p.name!=='string'||!p.name.trim()||p.name.length>180||
     typeof p.password!=='string'||Array.from(p.password).length<8||p.password.length>1024||
     typeof p.siteId!=='string'||!/^site-[a-f0-9-]{36}$/.test(p.siteId)||
     typeof p.draftId!=='string'||!(/^[a-zA-Z0-9-]{20,80}$/).test(p.draftId))return authJson({ok:false,message:'Check the registration fields.'},400);
  const site=await getClientSite(p.siteId);
  if(!site||site.deletedAt||site.status==='deleted'||site.sourceDraftId!==p.draftId||!pendingOwner(site,email))return authJson({ok:true,confirmationRequired:true},202);
  const settings=await getSettings();
  if(settings.disableSignup||settings.autoconfirm!==false)return authJson({ok:false,message:'Verified email registration is currently unavailable.'},503);
  let user;
  try{user=await withHttpOnlyIdentityCookies(context,()=>signup(email,p.password,{full_name:p.name.trim()}),{issueCookies:false})}
  catch(error){if(Number(error?.status)!==422)throw error}
  // Do not issue sessions here, grant roles, or disclose existing accounts.
  // A separate Identity confirmation and confirmed owner binding are required.
  if(user?.confirmedAt)return authJson({ok:false,message:'Verified email registration is currently unavailable.'},503);
  if(user?.id&&!user.confirmedAt){
    await rememberBusinessRegistration(user,site);
    await markNewBusinessMfaSetup(user);
    const es=p.language==='es';
    try{await sendEmail({category:'info',to:email,subject:es?'Bienvenido a WebFactory PR':'Welcome to WebFactory PR',text:es?'Tu acceso al portal de negocio está preparado. Confirma tu dirección con el enlace de verificación que recibirás por separado.':'Your business portal access is ready. Confirm your address using the separate verification email.',language:es?'es':'en',timeoutMs:5000})}catch{console.warn('Business welcome email delivery failed.')}
  }
  return authJson({ok:true,confirmationRequired:true},202);
 }catch(error){return authJson({ok:false,message:'Unable to complete registration.'},[400,403,413,415,429].includes(error?.status)?error.status:503)}
}
export const config={rateLimit:{windowLimit:5,windowSize:60,aggregateBy:['ip']}};
