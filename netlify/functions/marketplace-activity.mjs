import {assertSameOrigin,errorResponse,requireMarketplaceUser} from '../lib/client-auth.mjs';
import {authJson} from '../lib/auth-gateway.mjs';
import {settledReceipt} from '../lib/buyer-receipt-access.mjs';
import {clientCommerceStore,clientSiteStore,getClientSite} from '../lib/client-store.mjs';
import {customerActivity,customerPointsList,ownActivityRecord} from '../lib/customer-activity.mjs';
import {consumerKey,publicConsumer} from '../lib/marketplace.mjs';
const fail=(message,status=400)=>Object.assign(new Error(message),{status});
/** Private: only the confirmed owner of an email sees what that email booked and bought. */
export function createActivityHandler({user=requireMarketplaceUser,store=clientCommerceStore,profiles=clientSiteStore,getSite=getClientSite,clock=Date.now,receipt=settledReceipt}={}){
  return async req=>{
    try{
      if(req.method!=='GET')return new Response(null,{status:405,headers:{Allow:'GET'}});
      assertSameOrigin(req);
      const actor=await user();
      if(!actor.confirmedAt||!actor.email)throw fail('Confirm your email.',403);
      const profile=publicConsumer(await profiles().get(consumerKey(actor.id),{type:'json'}),actor);
      if(profile.restricted||profile.needsAcceptance)throw fail('Profile unavailable.',403);
      const params=new URL(req.url).searchParams,ask={store:store(),email:actor.email,getSite,now:clock()};
      if(params.has('receipt')){
        const own=await ownActivityRecord({...ask,id:params.get('receipt')});
        if(!own)throw fail('Receipt unavailable.',404);
        return authJson({ok:true,...await receipt(own.row,own.siteId)});
      }
      if(params.has('points'))return authJson({ok:true,points:await customerPointsList(ask)});
      return authJson({ok:true,...await customerActivity(ask)});
    }catch(error){return errorResponse(error)}
  };
}
export default createActivityHandler();
export const config={rateLimit:{windowLimit:40,windowSize:60,aggregateBy:['ip']}};
