import {assertSameOrigin,errorResponse,requireSiteCapability} from '../lib/client-auth.mjs';
import {cancelQuote,createQuote,emailQuote,listQuotes,recordQuotePayment} from '../lib/quotes.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
export function createQuotesHandler({authorize=requireSiteCapability}={}){
 return async req=>{
  try{
   if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
   const writing=req.method==='POST',url=new URL(req.url);
   if(writing)assertSameOrigin(req);
   const raw=writing?await req.text():'';
   if(raw.length>40000)throw fail('Request too large.',413);
   let input;try{input=raw?JSON.parse(raw):{}}catch{throw fail('Invalid request.')}
   if(!input||typeof input!=='object'||Array.isArray(input))throw fail('Invalid request.');
   const siteId=writing?input.siteId:url.searchParams.get('siteId');
   if(!/^[a-zA-Z0-9_-]{1,120}$/.test(siteId||''))throw fail('Invalid business.');
   const {site,user}=await authorize(siteId,'payments');
   const reply=value=>Response.json({ok:true,...value},{headers:{'Cache-Control':'private, no-store'}});
   if(!writing)return reply(await listQuotes(site,{cursor:url.searchParams.get('cursor')||''}));
   if(input.action==='create')return reply({quote:await createQuote(site,input.quote,{requestId:input.requestId,createdBy:user.email||user.id})});
   if(!/^plink-q-[0-9a-f-]{36}$/.test(input.quoteId||''))throw fail('Invalid quote.');
   if(input.action==='cancel')return reply({quote:await cancelQuote(site,input.quoteId,{requestUrl:req.url})});
   if(input.action==='email')return reply({quote:await emailQuote(site,input.quoteId,{language:input.language})});
   if(input.action==='record_payment')return reply({quote:await recordQuotePayment(site,input.quoteId,{part:input.part,method:input.method},{actor:user,requestUrl:req.url})});
   throw fail('Invalid request.');
  }catch(error){return errorResponse(error)}
 };
}
export default createQuotesHandler();
export const config={rateLimit:{windowLimit:40,windowSize:60,aggregateBy:['ip']}};
