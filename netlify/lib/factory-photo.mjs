import {createHash,createCipheriv,createDecipheriv,randomBytes} from 'node:crypto'
import {meter} from './factory-meter.mjs'
import {getDeployStore} from '@netlify/blobs'
import OpenAI from 'openai'
import sharp from 'sharp'
import {factoryPhotosEnabled,inferenceEstimate} from './factory-usage.mjs'
import {assertSameOrigin,authorizedSites,isPlatformAdmin} from './client-auth.mjs'

const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const reply=(status,code)=>Response.json({code},{status,headers})
const digest=value=>createHash('sha256').update(value).digest('hex')
const maxBytes=4*1024*1024
const lifetime=10*60*1000
const model='gpt-image-2.6-flare'
export function photoActor({user,sites}){
 if(isPlatformAdmin(user))return user
 if(sites.some(({membership})=>membership.role==='owner'))return user
 throw Object.assign(Error('owner'),{status:403})
}
async function authorizePhoto(){return photoActor(await authorizedSites())}
export function gatewayReady(env=process.env){
 try{
  const url=new URL(env.OPENAI_BASE_URL)
  return Boolean(env.OPENAI_API_KEY&&env.NETLIFY_AI_GATEWAY_KEY&&url.protocol==='https:'&&
    url.origin===new URL(env.NETLIFY_AI_GATEWAY_URL).origin&&!url.username&&!url.password&&url.hostname!=='api.openai.com')
 }catch{return false}
}

// Only the browser retains the per-edit key. Orphaned preview blobs cannot be
// read without it. Never put this key, the image or the instructions in URLs.
function seal(bytes,key){
 const iv=randomBytes(12),cipher=createCipheriv('aes-256-gcm',key,iv)
 const body=Buffer.concat([cipher.update(bytes),cipher.final()])
 return Uint8Array.from(Buffer.concat([iv,cipher.getAuthTag(),body])).buffer
}
function open(data,key){
 const b=Buffer.from(data),cipher=createDecipheriv('aes-256-gcm',key,b.subarray(0,12))
 cipher.setAuthTag(b.subarray(12,28))
 return Buffer.concat([cipher.update(b.subarray(28)),cipher.final()])
}
export async function editPhoto(image,subject,client=new OpenAI({maxRetries:0,timeout:150000,logLevel:'off'}),report=()=>{}){
 const result=await client.images.edit({
  model,images:[{image_url:'data:image/png;base64,'+image.toString('base64')}],
  prompt:'Isolate only the visible requested subject from the supplied photograph. Preserve exact colors, textures, proportions and real details. Remove the entire surrounding background. No text, invented parts or extra objects. Subject: '+subject,
  background:'transparent',output_format:'png',size:'1024x1024',quality:'low',n:1,store:false
 })
 report(inferenceEstimate(model,result.usage))
 const data=result.data?.[0]?.b64_json
 if(!data||data.length>16*1024*1024)throw Error('invalid-result')
 const output=sharp(Buffer.from(data,'base64'),{limitInputPixels:4096*4096})
 const info=await output.metadata()
 if(info.format!=='png'||!info.hasAlpha)throw Error('opaque')
 const alpha=await output.extractChannel('alpha').raw().toBuffer()
 if(!alpha.some(v=>v<10)||!alpha.some(v=>v>200))throw Error('opaque')
 return sharp(Buffer.from(data,'base64')).webp({lossless:true}).toBuffer()
}
export function photoHandler(worker=false,{
 enabled=factoryPhotosEnabled,usageMeter=meter,
 authorize=authorizePhoto,ready=gatewayReady,edit=editPhoto,
 storage=()=>getDeployStore('factory-photo-preview',{consistency:'strong'})
}={}){
 return async req=>{
  if(!enabled())return reply(404,'unavailable')
  try{
   assertSameOrigin(req)
   const actor=await authorize()
   if(!actor?.id)return reply(403,'admin')
   if(!worker&&req.method==='GET'&&!req.headers.has('X-Photo-Key'))return reply(ready()?200:503,'capability')
   const token=req.headers.get('X-Photo-Key')||''
   if(!/^[a-f0-9]{64}$/.test(token))return reply(400,'invalid')
   const key=Buffer.from(token,'hex'),path=digest(actor.id+'/'+token),store=storage()
   if(!worker&&req.method==='DELETE'){
    await store.delete(path)
    return reply(200,'deleted')
   }
   if(req.method==='POST'&&!ready())return reply(503,'gateway')
   if(!worker&&req.method==='POST'){
    if(Number(req.headers.get('content-length'))>maxBytes+4096)return reply(413,'size')
    const form=await req.formData(),file=form.get('photo'),subject=form.get('subject')
    if(typeof subject!=='string'||!subject.trim()||subject.length>180||!(file instanceof File)||!file.size||file.size>maxBytes)return reply(400,'input')
    let image
    try{
     const original=sharp(await file.arrayBuffer(),{limitInputPixels:25e6})
     const info=await original.metadata()
     if(!['png','jpeg','webp'].includes(info.format)||info.pages>1)return reply(415,'format')
     image=await original.rotate().resize(2048,2048,{fit:'inside',withoutEnlargement:true}).png().toBuffer()
    }catch{return reply(415,'format')}
    const payload=Buffer.concat([Buffer.from(JSON.stringify(subject.trim())+'\n'),image])
    const saved=await store.set(path,seal(payload,key),{onlyIfNew:true,metadata:{state:'queued',expires:Date.now()+lifetime}})
    return saved.modified?reply(201,'queued'):reply(409,'duplicate')
   }
   if(req.method!==(worker?'POST':'GET'))return reply(405,'method')
   const record=await store.getWithMetadata(path,{type:'arrayBuffer'})
   if(!record)return reply(404,'missing')
   const {metadata:{state,expires,usage},data,etag}=record
   if(Date.now()>=expires){await store.delete(path);return reply(410,'expired')}
   if(!worker){
    if(state==='done')return new Response(open(data,key),{headers:{...headers,'Content-Type':'image/webp',...(usage?{'X-Factory-Tokens':String(usage.tokens),'X-Factory-Estimate':String(usage.credits)}:{})}})
    if(state==='monthly')return reply(422,state)
    if(state==='failed'||state==='opaque')return reply(422,state)
    return reply(202,state)
   }
   if(state!=='queued')return reply(409,'duplicate')
   if(!etag)return reply(409,'missing-version')
   const payload=open(data,key),split=payload.indexOf(10)
   const claim=await store.set(path,'running',{onlyIfMatch:etag,metadata:{state:'running',expires}})
   if(!claim.modified)return reply(409,'duplicate')
   if(!claim.etag)return reply(409,'missing-version')
   const ticket=await usageMeter.begin('openai')
   if(ticket.blocked){
    const state=ticket.blocked===429?'monthly':'failed'
    await store.set(path,state,{onlyIfMatch:claim.etag,metadata:{state,expires}})
    return reply(200,state)
   }
   let status='done',bytes,estimate=null
   try{
    bytes=await edit(payload.subarray(split+1),JSON.parse(payload.subarray(0,split).toString()),undefined,value=>{estimate=value})
    if(!bytes.length||bytes.length>maxBytes)throw Error('size')
   }catch(e){
    status=e.message==='opaque'?'opaque':'failed'
    console.warn('Factory photo preview',model,status,Number(e.status)||0)
   }
   await ticket.finish?.(status==='done',estimate)
   // Cancellation deletes the claim, so a late result cannot recreate it.
   await store.set(path,status==='done'?seal(bytes,key):status,{onlyIfMatch:claim.etag,metadata:{state:status,expires,usage:estimate}})
   return reply(200,status)
  }catch(e){return [401,403].includes(e.status)?reply(e.status,'admin'):reply(500,'failed')}
 }
}
