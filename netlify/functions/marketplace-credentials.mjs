import {getIdentityConfig} from '@netlify/identity';
import {requireMarketplaceUser,assertSameOrigin} from '../lib/client-auth.mjs';
import {authJson,readAuthPayload} from '../lib/auth-gateway.mjs';
import {validEmail} from '../lib/platform-utils.mjs';

export const config={rateLimit:{windowLimit:5,windowSize:60,aggregateBy:['ip']}};
export async function changeCredential(user,{action,password,value},url,send=fetch){
 const reject=()=>{throw Object.assign(new Error('Invalid change'),{status:400})};
 if(!user?.confirmedAt||!user.id||!user.email||!url||new URL(url).protocol!=='https:')reject();
 if(typeof password!=='string'||!password||password.length>1024||typeof value!=='string'||!value)reject();
 let update;
 if(action==='password'&&Array.from(value).length>=15&&value.length<=1024&&value!==password)update={password:value};
 else if(action==='email'&&value.length<=320&&validEmail(value.trim())&&value.trim().toLowerCase()!==user.email.toLowerCase())update={email:value.trim().toLowerCase()};
 else if(action==='confirm-email'&&value.length<=2048)update={email_change_token:value};
 else reject();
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
 const saved=await call('/user',{method:'PUT',headers,body:JSON.stringify(update)});
 if(saved.id!==user.id)reject();
 return {ok:true,pending:action==='email'&&saved.email?.toLowerCase()!==update.email};
}
export default async req=>{
 if(req.method!=='POST')return authJson({ok:false},405);
 try{
  assertSameOrigin(req);
  const user=await requireMarketplaceUser();
  return authJson(await changeCredential(user,await readAuthPayload(req),getIdentityConfig()?.url));
 }catch(error){return authJson({ok:false},[400,401,403,413,415,429].includes(error?.status)?error.status:503)}
};
