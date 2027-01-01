import {getIdentityConfig} from '@netlify/identity';
import {authJson,readAuthPayload} from '../lib/auth-gateway.mjs';
import {assertSameOrigin,errorResponse,isPlatformAdmin,requireMarketplaceUser} from '../lib/client-auth.mjs';
import {deleteIdentityUser} from '../lib/client-lifecycle.mjs';
import {clientCommerceStore,clientSiteStore,getClientSite,sitesForEmail} from '../lib/client-store.mjs';
import {accountHold,closeConsumer,exportConsumer} from '../lib/consumer-account.mjs';
import {assertRecentSecondFactor,checkLoginBudget,revokePortalSessions,securityState} from '../lib/mfa-security.mjs';
import {staffMember} from '../lib/platform-staff.mjs';
import {changeCredential} from './marketplace-credentials.mjs';

const knowsPassword=(user,password)=>changeCredential(user,{action:'sessions',password},getIdentityConfig()?.url).then(()=>true,()=>false);

/** Download or close the personal Marketplace account of whoever is signed in. */
export function createAccountHandler({user=requireMarketplaceUser,db=clientCommerceStore,profiles=clientSiteStore,getSite=getClientSite,sites=sitesForEmail,
 platform=async actor=>isPlatformAdmin(actor)||Boolean(await staffMember(actor)),security=securityState,recentFactor=assertRecentSecondFactor,budget=checkLoginBudget,
 passwordOk=knowsPassword,revoke=revokePortalSessions,removeLogin=deleteIdentityUser,live=()=>globalThis.Netlify?.context?.deploy?.context==='production'}={}){
 return async(req,context)=>{
  try{
   if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
   assertSameOrigin(req);
   const actor=await user();
   if(!actor.confirmedAt||!actor.email)return authJson({ok:false,code:'EMAIL_UNCONFIRMED'},403);
   const store=db(),people=profiles();
   if(req.method==='GET')return Response.json(await exportConsumer({db:store,profiles:people,user:actor,getSite}),{headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Disposition':'attachment; filename="webfactory-mis-datos.json"'}});
   const input=await readAuthPayload(req);
   if(input.action!=='delete'||input.confirmation!=='ELIMINAR')return authJson({ok:false},400);
   const state=await security(actor,context);
   if(state.needsLogin)return authJson({ok:false},401);
   if(state.enrolled){
    try{await recentFactor(actor,context)}catch(error){if(error.status===403)return authJson({ok:true,reason:'mfa'});throw error}
   }
   const reason=await accountHold({db:store,user:actor,sites:[...await sites(actor.email),...(actor.appMetadata?.webfactory_site_ids||actor.app_metadata?.webfactory_site_ids||[])],isPlatform:await platform(actor)});
   if(reason)return authJson({ok:true,reason});
   await budget(actor.email);
   if(typeof input.password!=='string'||!input.password||!await passwordOk(actor,input.password))return authJson({ok:true,reason:'password'});
   // A preview shares its logins with the real site but not its data: closing one here would
   // remove a real person's access, and their business there would go unnoticed.
   if(!live())return authJson({ok:true,reason:'preview'});
   await closeConsumer({db:store,profiles:people,user:actor,getSite,revoke,removeLogin});
   return authJson({ok:true,deleted:true});
  }catch(error){return errorResponse(error)}
 };
}
export default createAccountHandler();
export const config={rateLimit:{windowLimit:10,windowSize:60,aggregateBy:['ip']}};
