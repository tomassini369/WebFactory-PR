import crypto from 'node:crypto';
import {clientCommerceStore,commerceKey} from './client-store.mjs';
import {emailConfigured,sendEmail} from './email.mjs';
import {emailBrand} from './email-design.mjs';
import {customerPoints,getPointsRules,pointsCustomerId} from './points.mjs';

const fail=(message,status=400)=>Object.assign(new Error(message),{status});
const MINUTE=60000,CODE_LIFE=10*MINUTE,TOKEN_LIFE=30*MINUTE,TRIES=5,SENDS=5;
const hash=(...parts)=>crypto.createHash('sha256').update(parts.join('|')).digest('hex');
const equal=(a,b)=>a?.length===b?.length&&crypto.timingSafeEqual(Buffer.from(a),Buffer.from(b));
const keyOf=(siteId,id)=>commerceKey(siteId,'points-codes',id);
const wrong=()=>fail('That code does not work or has expired. / Ese código no sirve o ya venció.');
export const validPointsEmail=value=>{const email=String(value||'').trim().toLowerCase();return email.length<=320&&/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email)?email:''};

async function change(store,key,update) {
  for(let turn=0;turn<6;turn++) {
    const saved=await store.getWithMetadata(key,{type:'json',consistency:'strong'}),next=await update(saved?.data||{});
    if(!next)return null;
    if((await store.setJSON(key,next,saved?.data?{onlyIfMatch:saved.etag}:{onlyIfNew:true})).modified)return next;
  }
  throw fail('Try again in a moment. / Intenta de nuevo en un momento.',409);
}
/** Points can be offered outside the register only when a code can reach the customer. */
export async function pointsOffer(store,site,ready=emailConfigured) {
  const rules=await getPointsRules(store,site);
  return rules?.enabled&&ready()?rules:null;
}
/**
 * Sends a six-digit code to the owner of the points. The answer is always the same, so nobody learns
 * whether an email has points here, and addresses without points never receive anything.
 */
export async function sendPointsCode(store,site,value,{lang='en',now=Date.now(),deliver=sendEmail}={}) {
  const email=validPointsEmail(value),es=lang==='es';
  if(!email)throw fail('Enter a valid email. / Escribe un email válido.');
  const customer={email},id=pointsCustomerId(customer);
  if(!await store.get(commerceKey(site.siteId,'points',id),{type:'json',consistency:'strong'}))return;
  const code=String(crypto.randomInt(0,1e6)).padStart(6,'0'),salt=crypto.randomBytes(16).toString('hex');
  const saved=await change(store,keyOf(site.siteId,id),data=>{
    const fresh=now-Number(data.windowAt||0)>=60*MINUTE,sends=fresh?0:data.sends;
    // Too soon or too many: the code already sent keeps working.
    if(now-Number(data.sentAt||0)<MINUTE||sends>=SENDS)return null;
    return {...data,windowAt:fresh?now:data.windowAt,sends:sends+1,sentAt:now,salt,code:hash(salt,code),tries:0,expiresAt:now+CODE_LIFE};
  });
  if(!saved)return;
  const name=emailBrand(site,es?'es':'en').name||site.business?.name||'WebFactory PR';
  await deliver({category:'info',to:email,fromName:name,brandSite:site,language:es?'es':'en',subject:es?`Tu código para usar puntos en ${name}`:`Your code to use points at ${name}`,
    text:es?`Tu código es ${code}.\n\nEscríbelo en ${name} para usar tus puntos. Vence en 10 minutos.\n\nSi no lo pediste, ignora este mensaje y no compartas el código con nadie.`:`Your code is ${code}.\n\nEnter it at ${name} to use your points. It expires in 10 minutes.\n\nIf you did not ask for it, ignore this message and do not share the code with anyone.`,timeoutMs:8000});
}
async function issue(store,site,id,data,now) {
  const token=crypto.randomBytes(32).toString('base64url');
  return {token,next:{...data,code:'',salt:'',tokens:[...(data.tokens||[]).filter(row=>row.expiresAt>now),{hash:hash(token),expiresAt:now+TOKEN_LIFE}].slice(-5)}};
}
/** A right code works once and becomes a short permission for this customer in this business. */
export async function checkPointsCode(store,site,value,code,{now=Date.now()}={}) {
  const email=validPointsEmail(value),id=pointsCustomerId({email});let token='';
  if(!email||!/^\d{6}$/.test(String(code||'')))throw wrong();
  await change(store,keyOf(site.siteId,id),async data=>{
    token='';
    if(!data.code||now>=data.expiresAt||data.tries>=TRIES)return null;
    if(!equal(hash(data.salt,code),data.code))return {...data,tries:data.tries+1};
    const done=await issue(store,site,id,data,now);token=done.token;return done.next;
  });
  if(!token)throw wrong();
  return token;
}
/** For an account whose email was already confirmed. */
export async function trustPointsAccount(store,site,email,{now=Date.now()}={}) {
  let token='';
  const id=pointsCustomerId({email});
  await change(store,keyOf(site.siteId,id),async data=>{const done=await issue(store,site,id,data,now);token=done.token;return {...data,tokens:done.next.tokens}});
  return token;
}
export async function assertPointsProof(store,site,email,token,{now=Date.now()}={}) {
  const id=pointsCustomerId({email}),saved=id&&typeof token==='string'&&token.length===43?await store.get(keyOf(site.siteId,id),{type:'json',consistency:'strong'}):null;
  if(!saved?.tokens?.some(row=>row.expiresAt>now&&equal(row.hash,hash(token))))throw fail('Confirm your email again to use your points. / Confirma tu email otra vez para usar tus puntos.',403);
}
/** The same three steps for the online store and the kiosk. */
export async function pointsStep(input,{store=clientCommerceStore(),site,now=Date.now(),deliver=sendEmail,ready=emailConfigured,before=async()=>{},pause=1500}) {
  const rules=await pointsOffer(store,site,ready);
  if(input.step==='ready')return {available:Boolean(rules)};
  if(!rules)throw fail('This business is not using points now. / Este negocio no está usando puntos ahora.');
  if(input.step==='send') {
    // The same wait and the same answer, whether the email has points, is waiting or could not be delivered.
    if(!validPointsEmail(input.email))throw fail('Enter a valid email. / Escribe un email válido.');
    await Promise.all([sendPointsCode(store,site,input.email,{lang:input.lang,now,deliver}).catch(()=>console.error('points-code',{status:502})),new Promise(done=>setTimeout(done,pause))]);
    return {sent:true};
  }
  if(input.step==='check') {
    const token=await checkPointsCode(store,site,input.email,input.code,{now});
    await before(validPointsEmail(input.email));
    return {token,...await customerPoints(store,site,{email:validPointsEmail(input.email)},now)};
  }
  throw fail('Invalid request.');
}
