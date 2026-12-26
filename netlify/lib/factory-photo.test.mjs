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
 return {storage:()=>store,authorize:async()=>({id:'admin'}),preview:()=>true,ready:()=>true,rows}
}
test('no production, unauthenticated, cross-origin or direct provider fallback',async()=>{
 const options=fixture()
 assert.equal((await photoHandler(false,{...options,preview:()=>false})(request('GET'))).status,404)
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
