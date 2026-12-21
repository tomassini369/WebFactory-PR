import {signup, getSettings} from '@netlify/identity';
import {assertSameOrigin} from '../lib/client-auth.mjs';
import {authJson,readAuthPayload} from '../lib/auth-gateway.mjs';
import {getClientSite,normalizeEmail} from '../lib/client-store.mjs';
import {rememberBusinessRegistration} from '../lib/business-owner-registration.mjs';
import {withHttpOnlyIdentityCookies} from '../lib/http-only-auth.mjs';
import {validEmail} from '../lib/platform-utils.mjs';
import {markNewBusinessMfaSetup} from '../lib/mfa-security.mjs';
import {sendEmail} from '../lib/email.mjs';
import {prepareBusinessOwnerAccount} from '../lib/business-owner-onboarding.mjs';

export default async(req,context)=>{
 if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
 try{
  assertSameOrigin(req);
  const p=await readAuthPayload(req),email=typeof p.email==='string'?normalizeEmail(p.email):'';
  if(!validEmail(email)||email.length>320||typeof p.name!=='string'||!p.name.trim()||p.name.length>180||
     typeof p.password!=='string'||Array.from(p.password).length<8||p.password.length>1024||
     typeof p.siteId!=='string'||!/^site-[a-f0-9-]{36}$/.test(p.siteId)||
     typeof p.draftId!=='string'||!(/^[a-zA-Z0-9-]{20,80}$/).test(p.draftId))return authJson({ok:false,message:'Check the registration fields.'},400);
  await prepareBusinessOwnerAccount({...p,email},{
    loadSite:getClientSite,settings:getSettings,
    signup:(address,password,data)=>withHttpOnlyIdentityCookies(context,()=>signup(address,password,data),{issueCookies:false}),
    prepareSecurity:markNewBusinessMfaSetup,remember:rememberBusinessRegistration,welcome:sendEmail,
  });
  return authJson({ok:true,confirmationRequired:true},202);
 }catch(error){return authJson({ok:false,message:'Unable to complete registration.'},[400,403,413,415,429].includes(error?.status)?error.status:503)}
}
export const config={rateLimit:{windowLimit:5,windowSize:60,aggregateBy:['ip']}};
