import {assertSameOrigin,errorResponse,requireMarketplaceUser} from '../lib/client-auth.mjs';
import {authJson} from '../lib/auth-gateway.mjs';
import {confirmStripeCheckout} from '../lib/checkout-confirmation.mjs';
import {clientSiteStore} from '../lib/client-store.mjs';
import {consumerKey,publicConsumer} from '../lib/marketplace.mjs';
import {confirmPayLink,payLinkView} from '../lib/pay-link.mjs';
/** Signing in only saves typing here, so a missing or unfinished account pays as a guest. */
async function buyerAccount(user,profiles){
  let actor;
  try{actor=await user()}catch(error){if([401,403].includes(error?.status))return null;throw error}
  if(!actor?.confirmedAt||!actor.email)return null;
  const profile=publicConsumer(await profiles().get(consumerKey(actor.id),{type:'json'}),actor);
  return profile.restricted||profile.needsAcceptance?null:{name:profile.name,email:actor.email,phone:profile.phone||''};
}
export function createPayLinkHandler({user=requireMarketplaceUser,profiles=clientSiteStore,view=(token,options)=>payLinkView(token,{...options,confirm:confirmStripeCheckout}),confirm=confirmPayLink}={}){
  return async req=>{
    try{
      // The code travels in the body, so it never stays in the access log.
      if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
      assertSameOrigin(req);
      const text=await req.text();if(text.length>4000)throw Object.assign(new Error('Request too large.'),{status:413});
      let input;try{input=JSON.parse(text)}catch{}
      if(!input||typeof input!=='object')throw Object.assign(new Error('Invalid request.'),{status:400});
      const account=await buyerAccount(user,profiles);
      if(input.action==='pay')return authJson({ok:true,...await confirm(input.token,input,{account,requestUrl:req.url})});
      return authJson({ok:true,sale:await view(input.token,{account})});
    }catch(error){return errorResponse(error)}
  };
}
export default createPayLinkHandler();
export const config={rateLimit:{windowLimit:90,windowSize:60,aggregateBy:['ip']}};
