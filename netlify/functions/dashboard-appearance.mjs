import crypto from 'node:crypto';
import sharp from 'sharp';
import {getStore} from '@netlify/blobs';
import {assertSameOrigin,errorResponse,requireSiteAccess,requirePlatformStaff} from '../lib/client-auth.mjs';
import {DEFAULT_APPEARANCE,normalizeAppearance,validateDashboardPresets} from '../../shared/dashboard-appearance.mjs';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer','Vary':'Cookie'};
const fail=(message,status)=>Object.assign(new Error(message),{status});
async function boundedBody(req,max){
 const reader=req.body?.getReader();if(!reader)return Buffer.alloc(0);const chunks=[];let size=0;
 while(true){const {done,value}=await reader.read();if(done)break;size+=value.byteLength;if(size>max){await reader.cancel();throw fail('Image or request is too large.',413)}chunks.push(Buffer.from(value))}return Buffer.concat(chunks);
}
export function appearanceStore(requestUrl){
 const context=globalThis.Netlify?.context?.deploy;
 // Stable within this preview host across releases, separate from production.
 const scope=context?.context==='production'?'production':`preview-${new URL(requestUrl).hostname}`;
 return getStore(`webfactory-dashboard-${crypto.createHash('sha256').update(scope).digest('hex').slice(0,24)}`,{consistency:'strong'});
}
export function createDashboardAppearanceHandler({siteAccess=requireSiteAccess,platformAccess=()=>requirePlatformStaff(),store=appearanceStore,encodeImage=async bytes=>{
 const image=sharp(bytes,{limitInputPixels:40000000,animated:false});const meta=await image.metadata();
 if(!['jpeg','png','webp'].includes(meta.format)||meta.pages>1)throw fail('Use a static JPEG, PNG or WebP image.',400);
 return image.rotate().resize({width:2560,height:1600,fit:'inside',withoutEnlargement:true}).webp({quality:86}).toBuffer();
}}={}){return async req=>{try{
 if(!['GET','PUT','POST','DELETE'].includes(req.method))return new Response(null,{status:405,headers:{...headers,Allow:'GET, PUT, POST, DELETE'}});
 assertSameOrigin(req);const url=new URL(req.url);const siteId=url.searchParams.get('siteId');
 if(siteId&&(!/^[a-z0-9_-]{1,120}$/i.test(siteId)))throw fail('Invalid business.',400);
 const actor=siteId?await siteAccess(siteId):{user:await platformAccess()};const user=actor.user;
 if(!user?.id)throw fail('Authentication required.',401);
 const key='users/'+crypto.createHash('sha256').update(JSON.stringify([siteId||'platform',user.id])).digest('hex');
 const storage=store(req.url);
 // Read the value and its storage version together, so CAS protects this exact snapshot.
 const snapshot=await storage.getWithMetadata(key,{type:'json'});const current=snapshot?.data||{};
 const etag='"'+crypto.createHash('sha256').update(JSON.stringify(current)).digest('hex')+'"';
 const respond=record=>Response.json({ok:true,prefs:normalizeAppearance(record.prefs||DEFAULT_APPEARANCE),presets:validateDashboardPresets(record.presets||[]),hasCustom:Boolean(record.image),revision:record.revision||0,version:crypto.createHash('sha256').update(JSON.stringify(record)).digest('hex')},{headers:{...headers,ETag:'"'+crypto.createHash('sha256').update(JSON.stringify(record)).digest('hex')+'"'}});
 if(req.method==='GET'){
  if(url.searchParams.get('asset')==='1'){
   if(!current.image)throw fail('Background not found.',404);
   return new Response(Buffer.from(current.image,'base64'),{headers:{...headers,'Content-Type':'image/webp','Content-Disposition':url.searchParams.get('download')==='1'?'attachment; filename="dashboard-background.webp"':'inline'}});
  }return respond(current);
 }
 // Refuse stale writes from another tab/device instead of overwriting its image.
 // Keep the application version separate from HTTP validators: CDNs may rewrite ETag.
 const expected=req.headers.get('x-appearance-version');
 const matches=expected!==null?expected===etag.slice(1,-1):req.headers.get('if-match')?.replace(/^W\//,'')===etag;
 if(!matches)throw fail('Appearance changed. Reload your settings and try again.',409);
 let next={...current,revision:(current.revision||0)+1};
 if(req.method==='DELETE'){next={prefs:{...DEFAULT_APPEARANCE},presets:current.presets||[],revision:next.revision};}
 else if(req.method==='POST'){
  if(!['image/jpeg','image/png','image/webp'].includes((req.headers.get('content-type')||'').split(';')[0]))throw fail('Use JPEG, PNG or WebP.',400);
  let prefs=current.prefs;
  const draft=req.headers.get('x-appearance-draft');
  if(draft!==null){
   try{prefs=JSON.parse(draft)}catch{throw fail('Invalid appearance draft.',400)}
   if(!prefs||typeof prefs!=='object'||Array.isArray(prefs))throw fail('Invalid appearance draft.',400);
  }
  const bytes=await boundedBody(req,4*1024*1024);let image;try{image=await encodeImage(bytes)}catch(error){if(error.status)throw error;throw fail('The image could not be read.',400)}
  if(image.length>2*1024*1024)throw fail('Choose a smaller image.',413);
  next={...next,image:image.toString('base64'),prefs:{...normalizeAppearance(prefs),background:'custom'}};
 }else{
  const bytes=await boundedBody(req,16000);let input;try{input=JSON.parse(bytes.toString())}catch{throw fail('Invalid JSON.',400)}
  if(!input||typeof input!=='object'||Array.isArray(input))throw fail('Invalid settings.',400);
  if(Object.hasOwn(input,'presets')){
   if(Object.keys(input).length!==1)throw fail('Invalid settings.',400);
   next.presets=validateDashboardPresets(input.presets);
  }else next.prefs=normalizeAppearance({...input,...(!Object.hasOwn(input,'glassOptics')?{glassOptics:current.prefs?.glassOptics}:{})});
  if(next.prefs?.background==='custom'&&!current.image)throw fail('Upload a background first.',400);
 }
 // One conditional record commits image + settings together; no public asset URL.
 const options=snapshot?{onlyIfMatch:snapshot.etag}:{onlyIfNew:true};
 if(snapshot&&!snapshot.etag)throw fail('Appearance version unavailable. Try again.',503);
 const result=await storage.setJSON(key,next,options);
 if(result?.modified===false)throw fail('Appearance changed. Reload your settings.',409);
 return respond(next);
}catch(error){return errorResponse(error)}}}
export default createDashboardAppearanceHandler();
export const config={rateLimit:{action:'rate_limit',aggregateBy:['ip'],windowSize:60,windowLimit:40}};
