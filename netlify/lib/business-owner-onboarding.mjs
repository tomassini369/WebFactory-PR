import {pendingOwner} from './business-owner-binding.mjs';

const normalizeEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
const unavailable=()=>Object.assign(new Error('Verified email registration is currently unavailable.'),{status:503});

// Only a matching, pending Builder draft may start registration. Existing
// accounts return the same result as new ones, and never receive new passwords.
export async function prepareBusinessOwnerAccount({siteId,draftId,email,name,password,language},deps){
 const site=await deps.loadSite(siteId);
 if(!site||site.sourceDraftId!==draftId||!pendingOwner(site,email))return false;
 const settings=await deps.settings();
 if(settings?.disableSignup||settings?.autoconfirm!==false)throw unavailable();
 let user;
 try{user=await deps.signup(email,password,{full_name:name.trim()});}
 catch(error){if(Number(error?.status)===422)return false;throw error;}
 // Do not accept a token envelope, mismatched Identity, or auto-confirmed account.
 if(user?.confirmedAt||user?.confirmed_at)throw unavailable();
 if(!user?.id||normalizeEmail(user.email)!==normalizeEmail(email))throw unavailable();
 await deps.prepareSecurity(user);
 if(await deps.remember(user,site)){
  const es=language==='es';
  try{await deps.welcome({category:'info',to:email,subject:es?'Bienvenido a WebFactory PR':'Welcome to WebFactory PR',text:es?'Tu acceso al portal de negocio está preparado. Confirma tu dirección con el enlace de verificación que recibirás por separado.':'Your business portal access is ready. Confirm your address using the separate verification email.',language:es?'es':'en',timeoutMs:5000});}
  catch{console.warn('Business welcome email delivery failed.');}
 }
 return true;
}
