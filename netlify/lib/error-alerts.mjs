import {randomUUID} from 'node:crypto';
import {getStore} from '@netlify/blobs';

const PREFIX='failures/',STATE='state.json';
const MINUTE=60000,WINDOW=30*MINUTE,QUIET=60*MINUTE,KEEP=24*60*MINUTE;
const OTHER_LIMIT=5,BURST=20;
const money=/stripe|checkout|payment|ath-|pos-sale|terminal|refund|billing|subscription/;
export const alertStore=()=>getStore('webfactory-error-alerts',{consistency:'strong'});

/** Only the name of the function: an address can carry private tokens. */
export function failureName(url){
 try{return /^\/(?:\.netlify\/functions|api)\/([a-z0-9-]{1,80})$/.exec(new URL(url).pathname)?.[1]||'otra-pagina'}catch{return 'otra-pagina'}
}
let burst={since:0,count:0};
/** Leave a note about a failed request. Never delays, changes or breaks the answer. */
export function noteFailure(status,{name,context=globalThis.Netlify?.context,store=alertStore,clock=Date.now}={}){
 if(context?.deploy?.context!=='production')return;
 const now=clock();
 if(now-burst.since>MINUTE)burst={since:now,count:0};
 // During an outage a few notes are enough to know; the rest would only add load.
 if(++burst.count>BURST)return;
 const where=name||failureName(context.url);
 const job=(async()=>store().setJSON(`${PREFIX}${now}-${randomUUID()}.json`,{at:now,name:where,status:Number(status)||500}))().catch(()=>{});
 context.waitUntil?.(job);
 return job;
}

/** One email when payments fail or errors pile up, then an hour of silence. */
export async function reviewFailures({store,send,to,url,now=Date.now()}){
 const saved=await store.getWithMetadata(STATE,{type:'json'}),state=saved?.data||{};
 const recent=[];
 for await(const page of store.list({prefix:PREFIX,paginate:true}))for(const {key} of page.blobs||[]){
  const at=Number(/^failures\/(\d{13})-/.exec(key)?.[1]);
  if(!at||at<now-KEEP){await store.delete(key);continue}
  if(at<=now&&at>Math.max(now-WINDOW-QUIET,Number(state.through||0))&&recent.length<500){const row=await store.get(key,{type:'json'});if(row)recent.push(row)}
 }
 if(Number(state.sentAt||0)>now-QUIET)return {sent:false,waiting:recent.length};
 const counts=new Map();
 for(const {name} of recent)counts.set(name,(counts.get(name)||0)+1);
 const names=[...counts].sort((a,b)=>b[1]-a[1]),payments=names.filter(([name])=>money.test(name)).reduce((sum,[,count])=>sum+count,0);
 const latest=recent.filter(row=>row.at>now-WINDOW).length;
 if(!payments&&latest<OTHER_LIMIT||!to)return {sent:false,waiting:recent.length};
 // Claim first: two runs at the same time must not send two emails.
 const claim=await store.setJSON(STATE,{sentAt:now,through:now},saved?{onlyIfMatch:saved.etag}:{onlyIfNew:true});
 if(!claim.modified)return {sent:false,waiting:recent.length};
 const subject=payments?'WebFactory: hay pagos que están fallando':'WebFactory: la plataforma está dando errores';
 const text=[
  payments?`${payments} ${payments===1?'operación de pago no pudo':'operaciones de pago no pudieron'} completarse.`:`${recent.length} solicitudes no pudieron completarse en la última media hora.`,
  'Dónde ocurrió:\n'+names.slice(0,8).map(([name,count])=>`• ${name}: ${count}`).join('\n'),
  'Qué hacer: prueba esa función en la plataforma y abre los registros de Netlify para ver el detalle.',
  'No recibirás otro aviso como este durante una hora.',
 ].join('\n\n');
 try{await send({to,subject,text,language:'es',actions:[{url,label:'Abrir administración'}]})}
 catch(error){
  // Without this the failures would count as told.
  await store.setJSON(STATE,{through:Number(state.through||0),sentAt:Number(state.sentAt||0)}).catch(()=>{});
  throw error;
 }
 return {sent:true,payments,total:recent.length};
}
