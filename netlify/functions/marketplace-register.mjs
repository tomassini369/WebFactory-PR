import {recordConsumerConsent} from '../lib/marketplace.mjs';
import {clientSiteStore} from '../lib/client-store.mjs';
import {signup,login,getIdentityConfig,getSettings} from '@netlify/identity';
import {consumerRegistration} from '../lib/consumer-registration.mjs';
import {withHttpOnlyIdentityCookies} from '../lib/http-only-auth.mjs';
import {sendEmail} from '../lib/email.mjs';
export default consumerRegistration({
 settings:getSettings,
 recordConsent:(user,consent,name)=>recordConsumerConsent(clientSiteStore(),user,consent,name),
 signup:(email,password,data,context)=>withHttpOnlyIdentityCookies(context,async()=>{
  const user=await signup(email,password,data);
  // Auto-confirming providers can return a token envelope without a top-level user ID.
  return user?.id?user:login(email,password);
 },{issueCookies:false}),
 verifyExisting:(email,password,context)=>withHttpOnlyIdentityCookies(context,()=>login(email,password),{issueCookies:false}),
 welcome:message=>sendEmail(message),
 // As with portal-complete-access, do not use the SDK's browser-style shared
 // confirmation user on a server. Verify, discard tokens, then require login.
 confirm:async token=>{
  const url=getIdentityConfig()?.url;
  if(!url||new URL(url).protocol!=='https:')throw new Error('Identity unavailable.');
  const response=await fetch(url+'/verify',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'signup',token}),signal:AbortSignal.timeout(5000)});
  if(!response.ok)throw new Error('Confirmation failed.');
 },
});
export const config={rateLimit:{windowLimit:5,windowSize:60,aggregateBy:['ip']}};
