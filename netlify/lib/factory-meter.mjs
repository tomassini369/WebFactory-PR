import {getStore,getDeployStore} from '@netlify/blobs'

// A single aggregate per UTC month. No prompts, uploads, session or account identifiers.
function storage(){
 const open=globalThis.Netlify?.context?.deploy?.context==='production'?getStore:getDeployStore
 return open('factory-meter-v1',{consistency:'strong'})
}
const empty=()=>({requests:0,failed:0,finished:0,estimated:0,milliCredits:0,elapsed:0})
const month=()=>new Date().toISOString().slice(0,7)
const limits=kind=>{
 const value=globalThis.Netlify?.env?.get('WEBFACTORY_FACTORY_'+kind.toUpperCase()+'_MONTHLY_REQUESTS')
 if(!value?.trim())return null
 const n=Number(value)
 return Number.isSafeInteger(n)&&n>=0?n:NaN
}
export function factoryMeter({open=storage,period=month,limit=limits,now=Date.now}={}){
 async function change(key,apply){
  const store=open()
  for(let attempt=0;attempt<6;attempt++){
   const row=await store.getWithMetadata(key,{type:'json'})
   const data=row?.data??{claude:empty(),openai:empty(),starts:0,sites:0}
   if(!apply(data))return false
   const saved=await store.setJSON(key,data,row?{onlyIfMatch:row.etag}:{onlyIfNew:true})
   if(saved.modified)return true
  }
  throw Error('Meter contention')
 }
 async function begin(kind,first=false){
  const key=period(),max=limit(kind)
  if(Number.isNaN(max))return {blocked:503}
  try{
   const accepted=await change(key,data=>{
    if(max!==null&&data[kind].requests>=max)return false
    data[kind].requests++
    if(first&&kind==='claude')data.starts++
    return true
   })
   if(!accepted)return {blocked:429}
  }catch{
   console.warn('Factory meter unavailable')
   return max===null?{}:{blocked:503}
  }
  const start=now()
  let done=false
  return {async finish(ok,estimate){
   if(done)return
   done=true
   const duration=Math.max(0,now()-start)
   await change(key,data=>{
    const bucket=data[kind]
    bucket.finished++
    bucket.elapsed+=duration
    if(!ok)bucket.failed++
    if(Number.isFinite(estimate?.credits)&&estimate.credits>=0){
     bucket.estimated++
     bucket.milliCredits+=Math.round(estimate.credits*1000)
    }
    return true
   }).catch(()=>console.warn('Factory meter result unavailable'))
  }}
 }
 async function summary(){
  const key=period()
  try{
   const data=await open().get(key,{type:'json'})
   const read=kind=>{
    const b=data?.[kind]??empty(),max=limit(kind)
    return {requests:b.requests,failed:b.failed,pending:b.requests-b.finished,
     averageMs:b.finished?Math.round(b.elapsed/b.finished):null,
     credits:b.estimated?b.milliCredits/1000:null,estimated:b.estimated,
     max:Number.isNaN(max)?null:max,invalid:Number.isNaN(max)}
   }
   return {month:key,starts:data?.starts??0,sites:data?.sites??0,claude:read('claude'),openai:read('openai')}
  }catch{return null}
 }
 const created=()=>change(period(),data=>{data.sites++;return true}).catch(()=>console.warn('Factory meter site count unavailable'))
 return {begin,summary,created}
}
export const meter=factoryMeter()
