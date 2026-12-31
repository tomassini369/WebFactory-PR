import {admin} from '@netlify/identity';
import {normalizeEmail} from './client-store.mjs';
export async function findIdentity(email,list=input=>admin.listUsers(input)) {
  for(let page=1;page<=50;page++) {
    const users=await list({page,perPage:100});
    const found=(users || []).find(user=>normalizeEmail(user.email)===email);
    if(found)return found;
    if(!Array.isArray(users)||users.length<100)break;
  }
  return null;
}
// Identity has no resend endpoint: repeating the signup of a pending account mails a
// new link and ignores the password. The same call would create an unknown address,
// so only an existing, unconfirmed account gets here. Identity itself sends at most
// one link per address every 15 minutes and says nothing when it skips one.
export async function resendConfirmation(email,url,{find=findIdentity,request=fetch}={}){
 if(!url||new URL(url).protocol!=='https:')throw new Error('Identity unavailable.');
 const user=await find(email);
 if(!user||user.confirmedAt)return false;
 const response=await request(url.replace(/\/$/,'')+'/signup',{
  method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({email,password:crypto.randomUUID()+crypto.randomUUID()}),
  signal:AbortSignal.timeout(8000),redirect:'error'
 });
 // 400: the person confirmed in the meantime.
 if(!response.ok&&response.status!==400)throw new Error('Confirmation email failed.');
 return response.ok;
}
