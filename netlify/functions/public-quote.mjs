import {assertSameOrigin} from '../lib/client-auth.mjs';
import {getClientSiteBySlug} from '../lib/client-store.mjs';
import {answerQuote} from '../lib/quotes.mjs';
import {siteEntitlement} from '../lib/subscription-billing.mjs';
import {isBasicMembership} from '../../shared/membership-plans.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
/** The customer accepts or declines. Whoever holds the private link may answer. */
export default async req=>{
 const headers={'Cache-Control':'no-store'};
 try{
  if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
  assertSameOrigin(req);
  const raw=await req.text();if(raw.length>4000)throw fail('Request too large.',413);
  let input;try{input=JSON.parse(raw)}catch{throw fail('Invalid request.')}
  const {slug,token,answer,reason}=input||{};
  if(typeof slug!=='string'||typeof token!=='string'||slug.length>80||token.length>200)throw fail('Invalid request.');
  const site=await getClientSiteBySlug(slug);
  if(!site||isBasicMembership(site)||!siteEntitlement(site).public)throw fail('Quote is unavailable.',404);
  return Response.json({ok:true,quote:await answerQuote(site,token,{answer,reason:typeof reason==='string'?reason:''})},{headers});
 }catch(error){
  const status=Number(error?.status)||500;
  return Response.json({ok:false,message:status<500?error.message:'The quote could not be updated. Try again. / No se pudo actualizar la cotización. Intenta otra vez.'},{status,headers});
 }
};
export const config={rateLimit:{windowLimit:20,windowSize:60,aggregateBy:['ip']}};
