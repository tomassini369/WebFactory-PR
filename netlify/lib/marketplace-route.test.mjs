import test from 'node:test'
import assert from 'node:assert/strict'
import {ferryTerminals,routeItinerary,routeNavigation,islandFor,ferryOfficialUrl} from '../../shared/marketplace-route.mjs'
const mainland={lat:18.32,lng:-65.65},culebra={lat:18.31,lng:-65.29},vieques={lat:18.12,lng:-65.47}
test('routes to Culebra and Vieques stop at official terminals before and after the ferry',()=>{
 for(const [point,island] of [[culebra,'culebra'],[vieques,'vieques']]){
  const route=routeItinerary(mainland,point)
  assert.deepEqual(route.legs.map(l=>l.kind),['road','ferry','road'])
  assert.deepEqual(route.legs[0].to,ferryTerminals.mainland.point)
  assert.deepEqual(route.legs[1].to,ferryTerminals[island].point)
  assert.deepEqual(route.legs[2].to,point)
  assert(route.legs.filter(l=>l.kind==='road').every(leg=>islandFor(leg.from)!==null&&islandFor(leg.from)===islandFor(leg.to)))
  for(const link of routeNavigation(route.legs[0].to)){assert(decodeURIComponent(link.url).includes('18.2299683,-65.6183551'));assert(!decodeURIComponent(link.url).includes(point.lat+','+point.lng))}
  assert.match(ferryOfficialUrl(island),new RegExp('ceiba-'+island))
 }
})
test('same island uses only road; island-to-island uses Ceiba transfer; outside GPS not routed',()=>{
 assert.deepEqual(routeItinerary(mainland,{lat:18.45,lng:-66.1}).legs.map(l=>l.kind),['road'])
 assert.deepEqual(routeItinerary(vieques,culebra).legs.map(l=>l.kind),['road','ferry','ferry','road'])
 assert.equal(routeItinerary({lat:40,lng:-74},culebra),null)
 assert.equal(islandFor(null),null)
 assert.notEqual(islandFor(mainland),islandFor(culebra))
})
test('external navigation sends the selected destination only to all three providers',()=>{
 const destination={lat:18.318,lng:-65.275}
 const providers=routeNavigation(destination)
 assert.deepEqual(providers.map(p=>p.provider),['google','waze','apple'])
 for(const {url} of providers){
  const parsed=new URL(url)
  assert(!parsed.searchParams.has('origin'));assert(!parsed.searchParams.has('saddr'))
  assert(decodeURIComponent(url).includes('18.318,-65.275'))
 }
 assert.equal(new URL(providers[0].url).searchParams.get('dir_action'),'navigate')
 assert.equal(new URL(providers[1].url).searchParams.get('navigate'),'yes')
 assert.equal(new URL(providers[2].url).searchParams.get('dirflg'),'d')
})
