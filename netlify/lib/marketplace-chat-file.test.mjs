import {test} from 'node:test';
import assert from 'node:assert/strict';
import sharp from 'sharp';
import {createMessagesHandler} from '../functions/marketplace-messages.mjs';
import {createChatFileHandler} from '../functions/marketplace-chat-file.mjs';
import {createChatLiveHandler,TYPING_MS} from '../functions/marketplace-chat-live.mjs';
import {CONSUMER_POLICY_VERSION} from './consumer-policy.mjs';
import {consumerKey} from './marketplace.mjs';
import {CHAT_INACTIVITY_MS} from './marketplace-chat-policy.mjs';
import {runChatRetention} from './marketplace-chat-retention.mjs';
import {chatFileName} from './marketplace-chat-files.mjs';

const origin='https://example.invalid',uuid=n=>'abcd1234-1234-4123-8123-'+String(n).padStart(12,'0');
function setup(){
 const rows=new Map();let rev=0,time=Date.now(),current='a';
 const put=(key,data,o={},metadata={})=>{
  const prior=rows.get(key);
  if(o.onlyIfNew&&prior||o.onlyIfMatch&&prior?.etag!==o.onlyIfMatch)return {modified:false};
  rows.set(key,{data,metadata,etag:String(++rev)});return {modified:true};
 };
 const db={
  get:async key=>rows.get(key)?.data??null,getWithMetadata:async key=>rows.get(key)??null,
  getMetadata:async key=>rows.has(key)?{metadata:rows.get(key).metadata,etag:rows.get(key).etag}:null,
  setJSON:async(key,data,o)=>put(key,structuredClone(data),o),set:async(key,data,o={})=>put(key,data,o,o.metadata),
  delete:async key=>{rows.delete(key);},
  list({prefix,paginate,directories}){
   const keys=[...rows.keys()].filter(k=>k.startsWith(prefix));
   const page=directories?{directories:[...new Set(keys.filter(k=>k.slice(prefix.length).includes('/')).map(k=>prefix+k.slice(prefix.length).split('/')[0]+'/'))]}:{blobs:keys.map(key=>({key}))};
   return paginate?(async function*(){yield page;})():Promise.resolve(page);
  }
 };
 const site={siteId:'shop',slug:'demo',business:{name:'Demo Barber'},status:'active',servicePlan:{subscriptionStatus:'active'}};
 const people=Object.fromEntries(['a','b'].map(id=>[id,{id,email:id+'@example.invalid',confirmedAt:'2026-01-01'}]));
 const profile={name:'QA',status:'active',consent:{version:CONSUMER_POLICY_VERSION}};
 const shared={store:()=>db,profileStore:()=>({get:async k=>Object.values(people).some(p=>consumerKey(p.id)===k)?profile:null}),
  accessSite:async siteId=>{if(siteId!=='shop')throw Object.assign(new Error('No access'),{status:403});return {membership:{role:'owner'},site};},
  consumer:async()=>people[current],siteBySlug:async()=>site,clock:()=>time};
 const messages=createMessagesHandler({...shared,siteById:async()=>site,notify:async()=>{}}),files=createChatFileHandler(shared),live=createChatLiveHandler(shared);
 const url=(name,params)=>origin+'/'+name+'?'+new URLSearchParams(params);
 return {db,rows,site,profile,
  live:params=>live(new Request(url('live',params))).then(r=>r.json()),
  type:(params,typing)=>live(new Request(origin+'/live',{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify({...params,typing})})),
  portrait:(image,headers={})=>files(new Request(origin+image,{headers})),as:id=>{current=id;},later:ms=>{time+=ms;},now:()=>time,
  send:body=>messages(new Request(origin+'/messages',{method:'POST',headers:{'content-type':'application/json',origin},body:JSON.stringify({slug:'demo',action:'send',text:'',...body})})),
  read:params=>messages(new Request(url('messages',params))).then(r=>r.json()),
  upload:(params,body)=>files(new Request(url('file',{slug:'demo',...params}),{method:'POST',headers:{origin},body})),
  open:params=>files(new Request(url('file',{slug:'demo',sender:'consumer',...params})))};
}
const photo=()=>sharp({create:{width:3000,height:1500,channels:3,background:'#336699'}}).withExif({IFD3:{GPSLatitudeRef:'N'},IFD0:{Artist:'Private person'}}).jpeg().toBuffer();
const pdf=Buffer.from('%PDF-1.4\nfixture document');

test('a photo travels as a private message, redrawn without its personal data',async()=>{
 const t=setup(),source=await photo();
 assert.match(source.toString('latin1'),/Private person/);
 assert.equal((await t.upload({messageId:uuid(1),name:'../IMG 1.jpeg'},source)).status,200);
 assert.equal((await t.open({messageId:uuid(1)})).status,404,'An unsent file cannot be opened');
 assert.equal((await t.send({messageId:uuid(1),file:true})).status,200);
 assert.equal((await t.send({messageId:uuid(1),file:true})).status,200,'A retry does not repeat the message');
 const thread=await t.read({slug:'demo'});
 assert.equal(thread.messages.length,1);
 assert.deepEqual({...thread.messages[0].file,size:0},{kind:'photo',name:'IMG 1.jpg',type:'image/jpeg',size:0,width:2048,height:1024});
 assert.deepEqual((await t.read({scope:'inbox'})).conversations.map(c=>[c.preview,c.previewFile]),[['','photo']]);
 const response=await t.open({messageId:uuid(1)}),bytes=Buffer.from(await response.arrayBuffer());
 assert.equal(response.headers.get('content-type'),'image/jpeg');
 assert.match(response.headers.get('cache-control'),/private/);
 assert.doesNotMatch(bytes.toString('latin1'),/Private person/);
 const owner={scope:'owner',siteId:'shop',id:thread.reference.id,messageId:uuid(1)};
 assert.equal((await t.open(owner)).status,200,'The business opens it');
 assert.equal((await t.open({...owner,siteId:'other'})).status,403,'Another business does not');
 t.as('b');
 assert.equal((await t.open({messageId:uuid(1)})).status,404,'Nor does another consumer');
});
test('documents download and are checked by content, size and message',async()=>{
 const t=setup();
 for(const [name,body,status] of [
  ['factura.pdf',Buffer.from('<html><script>x</script>'),415],['photo.jpg',Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'),415],
  ['run.exe',Buffer.from('MZ-not-allowed'),415],['page.html',Buffer.from('<h1>Hello there</h1>'),415],
  ['macro.docx',Buffer.from('PK\x03\x04 word/ vbaProject.bin','latin1'),415],['big.pdf',Buffer.alloc(4*1024*1024+1,'%PDF-'),413]
 ])assert.equal((await t.upload({messageId:uuid(2),name},body)).status,status,name);
 assert.equal((await t.send({messageId:uuid(2),file:true})).status,409,'A message needs its file');
 assert.equal((await t.send({messageId:uuid(2)})).status,400,'Nothing to send');
 assert.equal((await t.upload({messageId:uuid(2),name:'Factura "año".pdf'},pdf)).status,200);
 assert.equal((await t.send({messageId:uuid(2),file:true,text:'Aquí está 👍🏽'})).status,200);
 const {messages:[message],generation}=await t.read({slug:'demo'}),response=await t.open({messageId:uuid(2)});
 assert.equal(message.text,'Aquí está 👍🏽');
 assert.equal(response.headers.get('content-disposition'),"attachment; filename*=UTF-8''Factura%20a%C3%B1o.pdf");
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),pdf);
 assert.equal((await t.send({action:'delete',messageId:uuid(2),sent:message.sent,generation})).status,200);
 assert.equal((await t.read({slug:'demo'})).messages[0].file,undefined);
 assert.equal((await t.open({messageId:uuid(2)})).status,404,'Deleting the message closes the file');
 assert.equal(chatFileName('..\\x\u202Egnp.exe'),'xgnp.exe');
});
test('files leave with their conversation, and unsent ones after a day',async()=>{
 const t=setup(),kept=()=>[...t.rows.keys()].filter(k=>k.includes('/files/')).length,sweep=()=>runChatRetention(t.db,{clock:t.now});
 await t.upload({messageId:uuid(3),name:'a.pdf'},pdf);await t.send({messageId:uuid(3),file:true});
 t.as('b');await t.upload({messageId:uuid(4),name:'b.pdf'},pdf);
 await sweep();assert.equal(kept(),2);
 t.later(86400001);await sweep();assert.equal(kept(),1,'Only the unsent file is swept');
 t.later(CHAT_INACTIVITY_MS);await sweep();assert.equal(kept(),0);
});

test('the business sees the photo of the person and the person sees the logo',async()=>{
 const t=setup();
 await t.send({text:'Hola',messageId:uuid(1)});
 assert.equal((await t.read({slug:'demo'})).image,'','Without a logo there is no image');
 let [row]=(await t.read({scope:'owner',siteId:'shop'})).conversations;
 assert.equal(row.image,'');
 t.site.business.logoAssetKey='shop/logo/1';
 assert.equal((await t.read({slug:'demo'})).image,'/.netlify/functions/client-asset?siteId=shop&key=shop%2Flogo%2F1');
 assert.match((await t.read({scope:'inbox'})).conversations[0].image,/client-asset/);
 const bytes=await sharp({create:{width:8,height:8,channels:3,background:'#336699'}}).webp().toBuffer();
 t.profile.photo='data:image/webp;base64,'+bytes.toString('base64');
 [row]=(await t.read({scope:'owner',siteId:'shop'})).conversations;
 assert(!JSON.stringify(row).includes('base64'),'Lists carry an address, not the picture');
 assert.equal((await t.read({scope:'owner',siteId:'shop',id:row.id})).image,row.image);
 const shown=await t.portrait(row.image);
 assert.equal(shown.status,200);assert.equal(shown.headers.get('content-type'),'image/webp');assert.match(shown.headers.get('cache-control'),/^private/);
 assert.deepEqual(Buffer.from(await shown.arrayBuffer()),bytes);
 assert.equal((await t.portrait(row.image.replace('siteId=shop','siteId=other'))).status,403,'Only the owner of that business');
 assert.equal((await t.portrait(row.image.replace(/id=[a-f0-9]{64}/,'id='+'0'.repeat(64)))).status,404,'Only people who wrote to it');
 assert.equal((await t.portrait(row.image.replace('scope=owner','slug=demo'))).status,400);
 t.profile.photo='data:image/svg+xml;base64,PHN2Zz4=';
 assert.equal((await t.portrait(row.image)).status,404,'Only the format the profile saves');
 t.profile.photo='';
 assert.equal((await t.read({scope:'owner',siteId:'shop',id:row.id})).image,'','Removing the photo removes it from the chat');
 assert.equal((await t.portrait(row.image)).status,404);
});

test('a voice message keeps its length and shape, and only real recordings enter',async()=>{
 const t=setup(),wave='0123456789'.repeat(4),mp4=Buffer.concat([Buffer.from([0,0,0,24]),Buffer.from('ftypM4A fixture soun recording bytes')]);
 const webm=Buffer.concat([Buffer.from([0x1a,0x45,0xdf,0xa3]),Buffer.from('webm fixture A_OPUS recording bytes')]);
 assert.equal((await t.upload({messageId:uuid(1),name:'x.exe',seconds:'7',wave},mp4)).status,200);
 assert.equal((await t.send({messageId:uuid(1),file:true})).status,200);
 const [message]=(await t.read({slug:'demo'})).messages,response=await t.open({messageId:uuid(1)});
 assert.deepEqual(message.file,{kind:'voice',name:'voz.m4a',type:'audio/mp4',size:mp4.length,seconds:7,wave});
 assert.equal(response.headers.get('content-type'),'audio/mp4');assert.deepEqual(Buffer.from(await response.arrayBuffer()),mp4);
 assert.equal((await t.read({scope:'inbox'})).conversations[0].previewFile,'voice');
 t.as('b');assert.equal((await t.open({messageId:uuid(1)})).status,404,'Another person cannot listen');t.as('a');
 assert.equal((await t.upload({messageId:uuid(2),seconds:'120',wave},webm)).status,200);
 for(const [params,body,status] of [[{seconds:'121',wave},webm,400],[{seconds:'0',wave},webm,400],[{seconds:'5',wave:'<b>'},webm,400],[{seconds:'5',wave},pdf,415],[{seconds:'5',wave},await photo(),415],[{seconds:'5',wave},Buffer.concat([webm,Buffer.from('V_VP8')]),415]])
  assert.equal((await t.upload({messageId:uuid(3),...params},body)).status,status);
});

test('typing shows on the other side until it stops, is sent or expires',async()=>{
 const t=setup(),me={slug:'demo'},none=t.rows.size;
 assert.equal((await t.type(me,true)).status,200);
 assert.equal(t.rows.size,none,'Nothing is stored before there is a conversation');
 await t.send({text:'Hola',messageId:uuid(1)});
 const [{id}]=(await t.read({scope:'owner',siteId:'shop'})).conversations,shop={scope:'owner',siteId:'shop',id};
 const first=await t.live(shop);
 assert.equal(first.typing,false);
 t.later(1000);await t.type(me,true);
 assert.equal((await t.live(shop)).typing,true);
 assert.equal((await t.live(me)).typing,false,'You do not see yourself typing');
 assert.equal((await t.live(shop)).stamp,first.stamp,'Typing is not a new message');
 await t.type(me,false);assert.equal((await t.live(shop)).typing,false);
 await t.type(me,true);t.later(TYPING_MS);assert.equal((await t.live(shop)).typing,false,'A pause ends it');
 await t.type(me,true);t.later(100);await t.send({text:'Otra',messageId:uuid(2)});
 const after=await t.live(shop);
 assert.equal(after.typing,false,'The message takes the place of the bubble');assert.notEqual(after.stamp,first.stamp);
 await t.type(shop,true);assert.equal((await t.live(me)).typing,true);
 const last=(await t.read(shop)).messages.at(-1).sent;
 await t.send({...shop,action:'read',through:last});
 assert.equal((await t.live(me)).readThrough,last);
 t.as('b');assert.equal((await t.live(me)).typing,false,'Another person sees nothing of it');t.as('a');
 assert.equal((await t.type(me,'yes')).status,400);
 assert.equal((await t.type({...shop,siteId:'other'},true)).status,403);
 t.later(CHAT_INACTIVITY_MS+1);
 assert.equal((await t.live(me)).stamp,'');
 await runChatRetention(t.db,{clock:t.now});
 assert.deepEqual([...t.rows.keys()].filter(key=>key.includes('/typing/')),[],'It leaves with the conversation');
});
