import {consumerKey,publicConsumer} from './marketplace.mjs';
import {withHttpOnlyIdentityCookies} from './http-only-auth.mjs';
import {bindVerifiedBusinessOwners,isBusinessRegistration} from './business-owner-registration.mjs';
import {issuePrimarySession} from './mfa-security.mjs';

// Keep the one-time exchange server-side. Only completed registrations may
// establish a primary session. The normal MFA gate still applies.
export async function confirmMarketplaceAccount(token,context,url,store,issue=issuePrimarySession,{isBusiness=isBusinessRegistration,bindOwners=bindVerifiedBusinessOwners}={}){
 if(!url||new URL(url).protocol!=='https:')throw new Error('Identity unavailable.');
 const response=await fetch(url+'/verify',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({type:'signup',token}),
  signal:AbortSignal.timeout(5000),redirect:'error'
 });
 if(!response.ok)throw Object.assign(new Error('Confirmation failed.'),{status:400});
 const session=await response.json();
 if(!session?.access_token)return false;
 const verified=await fetch(url+'/user',{
  headers:{Authorization:'Bearer '+session.access_token},signal:AbortSignal.timeout(5000),redirect:'error'
 });
 if(!verified.ok)return false;
 const user=await verified.json();
 if(!user?.id||!user.email||!user.confirmed_at)return false;
 const business=await isBusiness(user,store)&&await bindOwners(user);
 if(!business){
  const record=await store.get(consumerKey(user.id),{type:'json'});
  const profile=publicConsumer(record,user);
  if(profile.needsAcceptance||profile.restricted)return false;
 }
 return withHttpOnlyIdentityCookies(context,async()=>{
  context.cookies.set({name:'nf_jwt',value:session.access_token});
  if(session.refresh_token)context.cookies.set({name:'nf_refresh',value:session.refresh_token});
  await issue(user,context);
  return business?{signedIn:true,destination:"business"}:true;
 });
}
