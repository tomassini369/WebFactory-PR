import {factoryPhotosEnabled} from './factory-usage.mjs'
import test from 'node:test'
import assert from 'node:assert/strict'
import sharp from 'sharp'
import OpenAI from 'openai'
import {photoHandler,editPhoto,gatewayReady} from './factory-photo.mjs'

const origin='https://preview.invalid'
const key='a'.repeat(64)
const photo=await sharp({create:{width:2,height:1,channels:3,background:'red'}}).png().toBuffer()
const cut=await sharp(Buffer.from([255,0,0,255,0,0,0,0]),{raw:{width:2,height:1,channels:4}}).png().toBuffer()
function request(method,upload=false,from=origin){
 const body=new FormData()
 body.append('photo',new File([photo],'test.png',{type:'image/png'}))
 body.append('subject','apple')
 return new Request(origin+'/edit',{method,headers:{origin:from,'X-Photo-Key':key},body:upload?body:undefined})
}
function fixture(){
 const rows=new Map()
 let version=0
 const store={
  getWithMetadata:async k=>rows.get(k),delete:async k=>rows.delete(k),
  async set(k,data,options){
   if(options.onlyIfNew&&rows.has(k)||options.onlyIfMatch&&options.onlyIfMatch!==rows.get(k)?.etag)return {modified:false}
   const etag=String(++version)
   rows.set(k,{data,metadata:options.metadata,etag})
   return {modified:true,etag}
  }
 }
 return {storage:()=>store,authorize:async()=>({id:'admin'}),enabled:()=>true,ready:()=>true,rows}
}
test('photo tools ship to production and deploy previews only',()=>{
 for(const context of ['production','deploy-preview'])assert.equal(factoryPhotosEnabled(context),true)
 for(const context of ['branch-deploy','dev',null])assert.equal(factoryPhotosEnabled(context),false)
})
test('no disabled, unauthenticated, cross-origin or direct provider fallback',async()=>{
 const options=fixture()
 assert.equal((await photoHandler(false,{...options,enabled:()=>false})(request('GET'))).status,404)
 assert.equal((await photoHandler(false,{...options,authorize:async()=>null})(request('GET'))).status,403)
 assert.equal((await photoHandler(false,options)(request('POST',true,'https://other.invalid'))).status,403)
 assert.equal((await photoHandler(false,{...options,ready:()=>false})(request('POST',true))).status,503)
 const env={OPENAI_API_KEY:'fixture',NETLIFY_AI_GATEWAY_KEY:'fixture',NETLIFY_AI_GATEWAY_URL:origin,OPENAI_BASE_URL:origin+'/v1'}
 assert.ok(gatewayReady(env))
 assert.equal(gatewayReady({...env,OPENAI_BASE_URL:'https://api.openai.com/v1'}),false)
})
test('real SDK serializes one transparent edit, rejects opaque results without network',async()=>{
 let data=cut
 const client=new OpenAI({apiKey:'fixture',baseURL:origin+'/v1',maxRetries:0,fetch:async(url,options)=>{
  assert.equal(String(url),origin+'/v1/images/edits')
  const body=JSON.parse(options.body)
  assert.equal(body.background,'transparent')
  assert.equal(body.images[0].image_url,'data:image/png;base64,'+photo.toString('base64'))
  assert.equal(body.store,false)
  return Response.json({data:[{b64_json:data.toString('base64')}]})
 }})
 const result=await editPhoto(photo,'apple',client)
 assert.equal((await sharp(result).metadata()).hasAlpha,true)
 data=photo
 await assert.rejects(editPhoto(photo,'apple',client),/opaque/)
})
test('encrypted temporary state, actor isolation, single claim and cleanup',async()=>{
 const options=fixture(),api=photoHandler(false,options)
 let calls=0
 const worker=photoHandler(true,{...options,edit:async(img,subject)=>{
  calls++
  assert.equal(subject,'apple')
  assert.equal((await sharp(img).metadata()).format,'png')
  return cut
 }})
 assert.equal((await api(request('POST',true))).status,201)
 assert.equal(Buffer.from([...options.rows.values()][0].data).includes('apple'),false)
 assert.equal((await photoHandler(false,{...options,authorize:async()=>({id:'other'})})(request('GET'))).status,404)
 assert.equal((await api(request('GET'))).status,202)
 await Promise.all([worker(request('POST')),worker(request('POST'))])
 assert.equal(calls,1)
 assert.deepEqual(Buffer.from(await (await api(request('GET'))).arrayBuffer()),cut)
 await api(request('DELETE'))
 assert.equal(options.rows.size,0)
})
test('cancelled requests cannot restore a result',async()=>{
 const options=fixture(),api=photoHandler(false,options)
 await api(request('POST',true))
 await photoHandler(true,{...options,edit:async()=>{await api(request('DELETE'));return cut}})(request('POST'))
 assert.equal(options.rows.size,0)
})

import {photoActor} from './factory-photo.mjs'
import {inferenceEstimate} from './factory-usage.mjs'
import {normalizeOutline} from '../functions/builder-ai.mjs'
test('photo editing admits owners and administrators only',()=>{
 const user={id:'owner-1'}
 assert.throws(()=>photoActor({user,sites:[]}),/owner/)
 assert.throws(()=>photoActor({user,sites:[{membership:{role:'employee'}}]}),/owner/)
 assert.equal(photoActor({user,sites:[{membership:{role:'owner'}}]}),user)
 assert.equal(photoActor({user:{...user,roles:['admin']},sites:[]}).id,user.id)
})
test('outline is bounded and rejects malformed model output',()=>{
 const tri=[[0,0],[1000,0],[450,500]]
 assert.deepEqual(normalizeOutline(tri),tri)
 for(const bad of [null,[],tri.slice(1),[...tri,[1,1001]],Array(65).fill([11,11]),[...tri,[true,0]]])assert.deepEqual(normalizeOutline(bad),[])
})
test('usage is estimated only for known complete token reports',()=>{
 const model='gpt-image-2.6-flare'
 const usage={input_tokens:1100,output_tokens:100,input_tokens_details:{text_tokens:100,image_tokens:1000}}
 assert.deepEqual(inferenceEstimate(model,usage),{tokens:1200,credits:2.07})
 assert.deepEqual(inferenceEstimate('claude-sonnet-5',usage),{tokens:1200,credits:0.576})
 assert.equal(inferenceEstimate('unknown',usage),null)
 assert.equal(inferenceEstimate(model,{...usage,input_tokens:42}),null)
 assert.equal(inferenceEstimate(model,null),null)
})
