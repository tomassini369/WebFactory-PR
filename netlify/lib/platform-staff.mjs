import crypto from 'node:crypto';
import {getStore} from '@netlify/blobs';
import {previewStore} from './preview-store.mjs';
import {hash,mfaStore,securityState,userPrefix} from './mfa-security.mjs';
import {withBookingLock} from './booking-lock.mjs';
import {platformAreas} from '../../shared/platform-areas.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const NAME='webfactory-platform-staff';
export function platformStaffStore(){
 const context=globalThis.Netlify?.context?.deploy?.context;
 return context==='production'?getStore(NAME,{consistency:'strong'}):previewStore(NAME,context==='deploy-preview'?undefined:'');
}
/** A person is found by their account, never by an email that could change hands. */
export const staffKey=userId=>`staff/${hash(userId)}.json`;

export async function staffMember(user,store=platformStaffStore()){
 if(!user?.id)return null;
 const row=await store.get(staffKey(user.id),{type:'json'}),areas=platformAreas(row?.areas);
 return row&&row.userId===user.id&&areas?{...row,areas}:null;
}

/** Nobody on the team works without a second factor, even where other accounts may put it off. */
export async function assertStaffFactor(user,context=globalThis.Netlify?.context,store=mfaStore()){
 const state=await securityState(user,context,store,true);
 if(state.needsLogin||!state.verified&&!state.previewBypass)throw fail('Sign out and sign in again to use two-step verification. / Cierra sesión y vuelve a entrar para usar la verificación en dos pasos.',401);
}

/** From their next sign-in on, this account must set up and use a second factor. */
export async function requireSecondFactorOf(user,store=mfaStore()){
 await withBookingLock(store,`${userPrefix(user)}lock`,async()=>{
  const key=`${userPrefix(user)}profile.json`,profile=await store.get(key,{type:'json'});
  const next={credentials:[],codes:[],...profile,forceMfa:true};delete next.businessEnrollmentPending;
  await store.setJSON(key,next);
 });
}

export async function listStaff(store=platformStaffStore()){
 const {blobs}=await store.list({prefix:'staff/'});
 const rows=await Promise.all(blobs.map(({key})=>store.get(key,{type:'json'})));
 return rows.filter(row=>row&&platformAreas(row.areas)).sort((a,b)=>String(a.email).localeCompare(String(b.email)));
}

const ACTIONS=new Set(['team.add','team.update','team.remove','business.delete','business.backup','business.invite','business.invite_free','business.revoke_free','account.reset_authenticator','review.publish','review.reject','ad.pause','claim.review']);
/** Who did what. The action already happened, so a history that cannot be written never undoes it. */
export async function recordPlatformAction(actor,action,target='',{store=platformStaffStore,clock=Date.now,areas}={}){
 try{
  if(!ACTIONS.has(action))throw Error('Unknown action');
  const at=new Date(clock()).toISOString();
  await store().setJSON(`history/${at.slice(0,7)}/${at}-${crypto.randomUUID()}.json`,{at,actorId:actor?.id||'',actor:actor?.email||'',action,target:String(target).slice(0,200),...(areas?{areas}:{})});
 }catch{if(globalThis.Netlify?.context?.deploy)console.error('platform-history',{action,status:'not_recorded'})}
}
/** The latest entries of this month and the one before. */
export async function platformHistory(store=platformStaffStore(),now=Date.now(),limit=50){
 const date=new Date(now),months=[0,1].map(back=>new Date(Date.UTC(date.getUTCFullYear(),date.getUTCMonth()-back,1)).toISOString().slice(0,7));
 const pages=await Promise.all(months.map(month=>store.list({prefix:`history/${month}/`})));
 const keys=pages.flatMap(page=>page.blobs.map(({key})=>key)).sort().reverse().slice(0,limit);
 return (await Promise.all(keys.map(key=>store.get(key,{type:'json'})))).filter(Boolean).map(({at,actor,action,target,areas})=>({at,actor,action,target,...(areas?{areas}:{})}));
}
