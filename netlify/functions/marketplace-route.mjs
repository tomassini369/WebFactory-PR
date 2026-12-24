import {validPuertoRicoPoint} from '../../shared/navigation-destinations.mjs'
import {islandFor} from '../../shared/marketplace-route.mjs'
const json=(data,status=200)=>Response.json(data,{status,headers:{'Cache-Control':'no-store','X-Content-Type-Options':'nosniff'}})
export function routingOrigin(value){
 try{
  const u=new URL(value)
  if(u.protocol!=='https:'||u.username||u.password||u.port||u.pathname!=='/'||u.search||u.hash||u.hostname==='router.project-osrm.org'||u.hostname==='routing.openstreetmap.de')return null
  return u.origin
 }catch{return null}
}
export function validRoadLeg(leg){
 const island=islandFor(leg?.from)
 return island!==null&&validPuertoRicoPoint(leg?.to)&&island===islandFor(leg.to)
}
export function validRoadResult(result){
 const route=result?.routes?.[0],coordinates=route?.geometry?.coordinates
 if(result?.code!=='Ok'||route?.geometry?.type!=='LineString'||!Array.isArray(coordinates)||coordinates.length<2||coordinates.length>25000||!coordinates.every(p=>Array.isArray(p)&&validPuertoRicoPoint({lat:p[1],lng:p[0]}))||!Number.isFinite(route.distance)||route.distance<0||!Number.isFinite(route.duration)||route.duration<0)return null
 return {coordinates:coordinates.map(p=>[p[0],p[1]]),distance:route.distance,duration:route.duration}
}
export default async function handler(req){
 if(req.method!=='POST')return json({ok:false},405)
 const origin=req.headers.get('origin')
 if(origin&&origin!==new URL(req.url).origin)return json({ok:false},403)
 if(!req.headers.get('content-type')?.startsWith('application/json'))return json({ok:false},415)
 // Only an operator-configured dedicated HTTPS service is used. No raw visitor input chooses the host.
 const base=routingOrigin(process.env.WF_ROUTING_OSRM_URL)
 const token=process.env.WF_ROUTING_TOKEN
 if(!base||!token||token.length<32)return json({ok:false,reason:'unconfigured'},503)
 try{
  const raw=await req.text();if(raw.length>2048)return json({ok:false},413)
  const {legs}=JSON.parse(raw)
  if(!Array.isArray(legs)||!legs.length||legs.length>3||!legs.every(validRoadLeg))return json({ok:false},400)
  const routes=[]
  const signal=AbortSignal.timeout(8000)
  for(const {from,to} of legs){
   const response=await fetch(base+'/route',{method:'POST',body:JSON.stringify({from,to}),signal,redirect:'error',headers:{Accept:'application/json','Content-Type':'application/json',Authorization:'Bearer '+token}})
   if(!response.ok)return json({ok:false,reason:'unavailable'},503)
   const route=validRoadResult(await response.json())
   if(!route)return json({ok:false,reason:'unavailable'},503)
   routes.push(route)
  }
  return json({ok:true,routes})
 }catch{return json({ok:false,reason:'unavailable'},503)}
}
export const config={rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip']}}
