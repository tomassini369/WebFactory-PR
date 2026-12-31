import {assertSameOrigin,errorResponse,requireMarketplaceUser,requireSiteAccess} from '../lib/client-auth.mjs';
import {authJson} from '../lib/auth-gateway.mjs';
import {clientCommerceStore,clientSiteStore,getClientSiteBySlug} from '../lib/client-store.mjs';
import {discoverableSite} from '../lib/marketplace.mjs';
import {chatExpired} from '../lib/marketplace-chat-policy.mjs';
import {CHAT_FILE_BYTES,CHAT_FILE_LIMIT,prepareChatFile} from '../lib/marketplace-chat-files.mjs';
import {chatFileKey,filesPrefix,consumerAccess,consumerPhoto,consumerThreadId,fail,findMessage,messageIdPattern,openThread,valid,visibleMessage} from '../lib/marketplace-chat-thread.mjs';

async function readFile(req){
 if(Number(req.headers.get('content-length')||0)>CHAT_FILE_BYTES)throw fail('Files can be up to 4 MB.',413);
 const reader=req.body?.getReader();if(!reader)throw fail('Empty file.');
 const parts=[];let size=0;
 for(;;){
  const {done,value}=await reader.read();if(done)break;
  size+=value.length;
  if(size>CHAT_FILE_BYTES){await reader.cancel();throw fail('Files can be up to 4 MB.',413);}
  parts.push(value);
 }
 return Buffer.concat(parts);
}
/** Files of a private conversation: only its two participants can add or open them. */
export function createChatFileHandler({
 store=clientCommerceStore,profileStore=clientSiteStore,consumer=requireMarketplaceUser,
 accessSite=requireSiteAccess,siteBySlug=getClientSiteBySlug,clock=Date.now
}={}){
 return async req=>{try{
  if(!['GET','POST'].includes(req.method))return new Response(null,{status:405,headers:{Allow:'GET, POST'}});
  assertSameOrigin(req);
  const input=Object.fromEntries(new URL(req.url).searchParams),db=store(),profiles=profileStore(),owner=input.scope==='owner';
  const portrait=req.method==='GET'&&owner&&input.photo!==undefined;
  if(!portrait&&!messageIdPattern.test(input.messageId||''))throw fail('Invalid message.');
  let site,id,access={};
  if(owner){
   if(!/^[\w-]{1,120}$/.test(input.siteId||''))throw fail('Invalid business.');
   const granted=await accessSite(input.siteId,['owner']);
   if(granted.membership.role!=='owner')throw fail('Owner required.',403);
   site=granted.site;id=input.id;
  }else{
   access=await consumerAccess({consumer,profiles});
   if(!/^[a-z0-9-]{1,64}$/.test(input.slug||''))throw fail('Invalid business.');
   site=await siteBySlug(input.slug);
   if(!discoverableSite(site))throw fail('Business unavailable.',404);
   id=consumerThreadId(site,access.actor,access.profile);
  }
  if(!valid(id))throw fail('Invalid conversation.');
  const {row,person}=await openThread({db,profiles,site,id,owner,authorKey:access.authorKey,profile:access.profile});
  if(row&&!row.purged&&(row.purging||chatExpired(row,clock()))||owner&&row?.purged)throw fail('Conversation expired.',410);
  const mine=owner?'business':'consumer';
  if(portrait){
   const photo=consumerPhoto(person);
   if(!photo)throw fail('Photo unavailable.',404);
   // The address changes with the photo, so a copy can stay on the device.
   return new Response(photo.bytes,{headers:{
    'Content-Type':photo.type,'Content-Length':String(photo.bytes.length),'Cache-Control':'private, max-age=86400',Vary:'Cookie',
    'X-Content-Type-Options':'nosniff','Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; sandbox"
   }});
  }

  if(req.method==='GET'){
   const sender=input.sender;
   if(!['business','consumer'].includes(sender)||!row||row.purged)throw fail('File unavailable.',404);
   const found=await findMessage(db,row,sender,input.messageId),message=visibleMessage(row,found);
   if(!message?.file||message.deleted||message.sent<=(row[mine+'ClearedThrough']||0))throw fail('File unavailable.',404);
   const bytes=await db.get(chatFileKey(site.siteId,id,sender,input.messageId),{type:'arrayBuffer'});
   if(!bytes)throw fail('File unavailable.',404);
   const {kind,name,type}=message.file,inline=kind==='photo'&&input.download!=='1';
   return new Response(bytes,{headers:{
    'Content-Type':type,'Content-Length':String(bytes.byteLength),
    'Content-Disposition':(inline?'inline':'attachment')+"; filename*=UTF-8''"+encodeURIComponent(name).replace(/['()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase()),
    'Cache-Control':'private, max-age=300',Vary:'Cookie','X-Content-Type-Options':'nosniff',
    'Cross-Origin-Resource-Policy':'same-origin','Content-Security-Policy':"default-src 'none'; sandbox"
   }});
  }
  const key=chatFileKey(site.siteId,id,mine,input.messageId);
  // A retry of the same message keeps the file that already arrived.
  if(await db.getMetadata(key,{consistency:'strong'}))return authJson({ok:true});
  let count=0;
  for await(const page of db.list({prefix:filesPrefix(site.siteId,id),paginate:true})){
   count+=(page.blobs||[]).length;
   if(count>=CHAT_FILE_LIMIT)throw fail('This conversation reached its file limit.',409);
  }
  const {bytes,meta}=await prepareChatFile(await readFile(req),input.name);
  await db.set(key,Uint8Array.from(bytes).buffer,{onlyIfNew:true,metadata:{...meta,uploaded:clock()}});
  return authJson({ok:true});
 }catch(error){return errorResponse(error);}};
}
export default createChatFileHandler();
export const config={rateLimit:{windowLimit:120,windowSize:60,aggregateBy:['ip']}};
