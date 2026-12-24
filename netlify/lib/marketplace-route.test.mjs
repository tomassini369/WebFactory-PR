import test from 'node:test'
import assert from 'node:assert/strict'
import {ferryTerminals,routeItinerary,routeNavigation,islandFor,ferryOfficialUrl} from '../../shared/marketplace-route.mjs'
import handler,{routingOrigin,validRoadLeg,validRoadResult} from '../functions/marketplace-route.mjs'
const mainland={lat:18.32,lng:-65.65},culebra={lat:18.31,lng:-65.29},vieques={lat:18.12,lng:-65.47}
test('routes to Culebra and Vieques stop at official terminals before and after the ferry',()=>{
 for(const [point,island] of [[culebra,'culebra'],[vieques,'vieques']]){
  const route=routeItinerary(mainland,point)
  assert.deepEqual(route.legs.map(l=>l.kind),['road','ferry','road'])
  assert.deepEqual(route.legs[0].to,ferryTerminals.mainland.point)
  assert.deepEqual(route.legs[1].to,ferryTerminals[island].point)
  assert.deepEqual(route.legs[2].to,point)
  assert(route.legs.filter(l=>l.kind==='road').every(validRoadLeg))
  for(const link of routeNavigation(route.legs[0].to)){assert(decodeURIComponent(link.url).includes('18.2299683,-65.6183551'));assert(!decodeURIComponent(link.url).includes(point.lat+','+point.lng))}
  assert.match(ferryOfficialUrl(island),new RegExp('ceiba-'+island))
 }
})
test('same island uses only road; island-to-island uses Ceiba transfer; outside GPS not routed',()=>{
 assert.deepEqual(routeItinerary(mainland,{lat:18.45,lng:-66.1}).legs.map(l=>l.kind),['road'])
 assert.deepEqual(routeItinerary(vieques,culebra).legs.map(l=>l.kind),['road','ferry','ferry','road'])
 assert.equal(routeItinerary({lat:40,lng:-74},culebra),null)
 assert.equal(islandFor(null),null)
 assert.equal(validRoadLeg({from:mainland,to:culebra}),false)
})
test('server accepts only configured HTTPS private-provider origin and valid actual geometries',()=>{
 assert.equal(routingOrigin('https://router.project-osrm.org'),null)
 assert.equal(routingOrigin('https://routing.openstreetmap.de'),null)
 assert.equal(routingOrigin('http://routing.example.com'),null)
 assert.equal(routingOrigin('https://u:p@routing.example.com'),null)
 assert.equal(routingOrigin('https://routing.example.com'), 'https://routing.example.com')
 assert.equal(validRoadResult({code:'NoRoute'}),null)
 assert.equal(validRoadResult({code:'Ok',routes:[{geometry:{type:'LineString',coordinates:[[0,0],[1,1]]},distance:1,duration:1}]}),null)
 assert.deepEqual(validRoadResult({code:'Ok',routes:[{geometry:{type:'LineString',coordinates:[[-65.65,18.32],[-65.6183551,18.2299683]]},distance:10000,duration:900}]}),{coordinates:[[-65.65,18.32],[-65.6183551,18.2299683]],distance:10000,duration:900})
})
test('unconfigured road preview returns unavailable, no invented route or external request',async()=>{
 const prior=process.env.WF_ROUTING_OSRM_URL
 delete process.env.WF_ROUTING_OSRM_URL
 try{
  const req=new Request('https://webfactory.test/.netlify/functions/marketplace-route',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://webfactory.test'},body:JSON.stringify({legs:[{from:mainland,to:ferryTerminals.mainland.point}]})})
  const res=await handler(req);assert.equal(res.status,503);assert.equal(res.headers.get('Cache-Control'),'no-store');assert.deepEqual(await res.json(),{ok:false,reason:'unconfigured'})
 }finally{if(prior!==undefined)process.env.WF_ROUTING_OSRM_URL=prior}
})
test('dedicated gateway requests use private POST bodies and serialize road stages',async()=>{
 const before={url:process.env.WF_ROUTING_OSRM_URL,token:process.env.WF_ROUTING_TOKEN,fetch:globalThis.fetch}
 process.env.WF_ROUTING_OSRM_URL='https://routing.example.com'
 process.env.WF_ROUTING_TOKEN='unit-test-placeholder-not-a-real-secret'
 const calls=[]
 globalThis.fetch=async(url,options)=>{
  assert.equal(url,'https://routing.example.com/route')
  assert.equal(options.method,'POST')
  assert.equal(options.headers.Authorization,'Bearer unit-test-placeholder-not-a-real-secret')
  const {from,to}=JSON.parse(options.body);calls.push({from,to})
  return Response.json({code:'Ok',routes:[{geometry:{type:'LineString',coordinates:[[from.lng,from.lat],[to.lng,to.lat]]},distance:1000,duration:120}]})
 }
 try{
  const legs=routeItinerary(mainland,culebra).legs.filter(leg=>leg.kind==='road').map(({from,to})=>({from,to}))
  const res=await handler(new Request('https://webfactory.test/.netlify/functions/marketplace-route',{method:'POST',headers:{'Content-Type':'application/json',Origin:'https://webfactory.test'},body:JSON.stringify({legs})}))
  assert.equal(res.status,200);assert.equal((await res.json()).routes.length,2);assert.deepEqual(calls,legs)
 }finally{
  globalThis.fetch=before.fetch
  for(const [name,value] of [['WF_ROUTING_OSRM_URL',before.url],['WF_ROUTING_TOKEN',before.token]])if(value===undefined)delete process.env[name];else process.env[name]=value
 }
})
