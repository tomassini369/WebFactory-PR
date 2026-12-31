import {confirmMarketplaceAccount} from '../lib/confirm-marketplace-account.mjs';
import {resendConfirmation} from '../lib/confirmation-email.mjs';
import {recordConsumerConsent} from '../lib/marketplace.mjs';
import {clientSiteStore} from '../lib/client-store.mjs';
import {signup,login,getIdentityConfig,getSettings} from '@netlify/identity';
import {consumerRegistration} from '../lib/consumer-registration.mjs';
import {withHttpOnlyIdentityCookies} from '../lib/http-only-auth.mjs';
import {sendEmail} from '../lib/email.mjs';
export default consumerRegistration({
 settings:getSettings,
 recordConsent:(user,consent,name,contact)=>recordConsumerConsent(clientSiteStore(),user,consent,name,contact),
 signup:(email,password,data,context)=>withHttpOnlyIdentityCookies(context,async()=>{
  const user=await signup(email,password,data);
  // Auto-confirming providers can return a token envelope without a top-level user ID.
  return user?.id?user:login(email,password);
 },{issueCookies:false}),
 verifyExisting:(email,password,context)=>withHttpOnlyIdentityCookies(context,()=>login(email,password),{issueCookies:false}),
 resend:email=>resendConfirmation(email,getIdentityConfig()?.url),
 welcome:message=>sendEmail(message),
 confirm:(token,context)=>confirmMarketplaceAccount(token,context,getIdentityConfig()?.url,clientSiteStore()),
});
export const config={rateLimit:{windowLimit:5,windowSize:60,aggregateBy:['ip']}};
