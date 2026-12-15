import {prepareTransfer,resumeTransfer} from '../lib/member-email-change.mjs'
import {withBookingLock} from '../lib/booking-lock.mjs'
import {isPlatformAdmin} from '../lib/client-auth.mjs'
import {securityNotice} from '../lib/security-notice.mjs'
import {securityState,assertRecentSecondFactor,revokePortalSessions,checkLoginBudget,mfaStore,userPrefix} from '../lib/mfa-security.mjs'
import {indexAuthExpiry} from '../lib/auth-expiry.mjs'
import {getIdentityConfig} from '@netlify/identity';
import {requireMarketplaceUser,assertSameOrigin} from '../lib/client-auth.mjs';
import {authJson,readAuthPayload} from '../lib/auth-gateway.mjs';
import {validEmail} from '../lib/platform-utils.mjs';

export const config={rateLimit:{windowLimit:5,windowSize:60,aggregateBy:['ip']}};
export async function changeCredential(user,{action,password,value},url,send=fetch,beforeSave=async()=>{},expectedEmail){
 const reject=()=>{throw Object.assign(new Error('Invalid change'),{status:400})};
 if(!user?.confirmedAt||!user.id||!user.email||!url||new URL(url).protocol!=='https:')reject();
 if(typeof password!=='string'||!password||password.length>1024||(action!=='sessions'&&(typeof value!=='string'||!value)))reject();
 let update;
 if(action==='password'&&Array.from(value).length>=8&&value.length<=1024&&value!==password)update={password:value};
 else if(action==='email'&&value.length<=320&&validEmail(value.trim())&&value.trim().toLowerCase()!==user.email.toLowerCase())update={email:value.trim().toLowerCase()};
 else if(action==='confirm-email'&&value.length<=2048)update={email_change_token:value};
 else if(action!=='sessions')reject();
 async function call(path,options){
  const response=await send(url+path,{...options,redirect:'error',signal:AbortSignal.timeout(5000)});
  if(!response.ok)reject();
  return response.json();
 }
 const result=await call('/token',{method:'POST',body:new URLSearchParams({grant_type:'password',username:user.email,password})});
 if(!result.access_token)reject();
 const headers={Authorization:'Bearer '+result.access_token,'Content-Type':'application/json'};
 const current=await call('/user',{headers});
 if(current.id!==user.id||current.email?.toLowerCase()!==user.email.toLowerCase())reject();
 await beforeSave();
 if(action==='sessions')return {ok:true,pending:false};
 const saved=await call('/user',{method:'PUT',headers,body:JSON.stringify(update)});
 if(saved.id!==user.id)reject();
 if(expectedEmail&&action==='confirm-email'&&saved.email?.toLowerCase()!==expectedEmail)reject();
 return {ok:true,pending:action==='email'&&saved.email?.toLowerCase()!==update.email};
}
export default async (req,context)=>{
 if(req.method!=='POST')return authJson({ok:false},405);
 try{
  assertSameOrigin(req);
  const user=await requireMarketplaceUser();
  const payload=await readAuthPayload(req);
  const {action,value}=payload;
  if(action==='status')return authJson({ok:true,verified:Boolean(user.confirmedAt)});
  const state=await securityState(user,context);
  if(state.needsLogin)return authJson({ok:false},401);
  if(state.enrolled){
   try{await assertRecentSecondFactor(user,context)}
   catch(error){if(error.status===403)return authJson({ok:true,reason:'mfa'});throw error}
  }
  await checkLoginBudget(user.email);
  const store=mfaStore(),key=userPrefix(user)+'email-change.json';
  return await withBookingLock(store,userPrefix(user)+'credentials-lock',async()=>{
  let target;
  if(action==='email'||action==='confirm-email'){
   const pending=await store.get(key,{type:'json'});
   target=action==='email'?String(value||'').trim().toLowerCase():pending?.target;
   if(!target||!validEmail(target)||action==='confirm-email'&&(!(pending.expiresAt>Date.now())||pending.source!==user.email))return authJson({ok:false},400);
   if(isPlatformAdmin({email:user.email})||isPlatformAdmin({email:target}))
    return authJson({ok:true,reason:'linked'});
  }
  const result=await changeCredential(user,payload,getIdentityConfig()?.url,fetch,async()=>{
   if(target)await prepareTransfer(user,target,store);
   if(action!=='email')await revokePortalSessions(user,store);
  },target);
  if(result.pending){
   const expiresAt=Date.now()+3600000;
   await indexAuthExpiry(store,key,expiresAt);
   await store.setJSON(key,{source:user.email,target:value.trim().toLowerCase(),expiresAt});
  }else{
   if(action==='email')await revokePortalSessions(user,store);
   if(target)await resumeTransfer({...user,email:target},store);
   await store.delete(key);
  }
  if(action!=='sessions')await securityNotice(user.email,action==='email'&&!result.pending?'confirm-email':action);
  return authJson(result);
  });
 }catch(error){return authJson({ok:false},[400,401,403,409,413,415,429].includes(error?.status)?error.status:503)}
};
