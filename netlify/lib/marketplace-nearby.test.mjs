import test from 'node:test'
import assert from 'node:assert/strict'
import {distanceMiles,nearbyDistance,nearbyLocations,rankNearby,promotionLocations,nearbyRadii,ALL_PUERTO_RICO,validVisitorPoint} from '../../shared/marketplace-nearby.mjs'
const point={lat:18.45,lng:-66.1},nearby={point,radius:5}
const near={id:'near',point:{lat:18.46,lng:-66.1}},far={id:'far',point:{lat:18.65,lng:-66.1}},address={id:'address'},outside={id:'outside',point:{lat:80,lng:20}}
test('distance is symmetric, finite, and measured in straight-line miles',()=>{
 assert.equal(distanceMiles(point,point),0)
 assert(Math.abs(distanceMiles(point,near.point)-.69)<.01)
 assert.equal(distanceMiles(point,far.point),distanceMiles(far.point,point))
 assert.equal(distanceMiles(point,{lat:NaN,lng:0}),Infinity)
 assert.equal(validVisitorPoint({lat:91,lng:0}),false)
 assert.deepEqual(nearbyRadii,[1,5,10,25,50,75,100,ALL_PUERTO_RICO])
})
test('only published valid Puerto Rico branches within radius are returned in nearest-first order',()=>{
 const all=[far,address,near,outside]
 assert.equal(nearbyLocations(all,null),all)
 assert.deepEqual(nearbyLocations(all,nearby).map(l=>l.id),['near'])
 assert.deepEqual(nearbyLocations(all,{point,radius:25}).map(l=>l.id),['near','far'])
 assert.equal(nearbyDistance([address,outside],nearby),Infinity)
 assert.equal(nearbyLocations([near],{point,radius:distanceMiles(point,near.point)}).length,1)
 assert.equal(nearbyLocations([near],{point,radius:distanceMiles(point,near.point)-.001}).length,0)
 assert.equal(all[2].distanceMiles,undefined,'Original directory point is not modified')
})
test('businesses and sponsored locations use the same radius and do not invent coordinates',()=>{
 const business={slug:'b',locations:[far,near]},external={slug:'x',locations:[address]},catalog={slug:'c',locations:[far]}
 const entries=[catalog,external,business]
 assert.deepEqual(rankNearby(entries,nearby,b=>b.locations).map(b=>b.slug),['b'])
 assert.deepEqual(rankNearby(entries,{point,radius:25},b=>b.locations).map(b=>b.slug),['b','c'])
 assert.equal(rankNearby(entries,null,b=>b.locations),entries)
 assert.deepEqual(promotionLocations({slug:'b'},entries),business.locations)
 assert.deepEqual(promotionLocations({slug:'b',locations:[address]},entries),[address])
 assert.deepEqual(promotionLocations({slug:'missing'},entries),[])
 assert.equal(rankNearby([{slug:'b'},{locations:[near],slug:'ad'},{slug:'missing'}],nearby,p=>promotionLocations(p,entries)).length,2)
})

test('whole island retains GPS but includes every published coordinate including Vieques and Culebra, never unlocated rows',()=>{
 const islands=[{id:'culebra',point:{lat:18.3,lng:-65.3}},{id:'vieques',point:{lat:18.12,lng:-65.45}},near,far,address,outside]
 const all={point:{lat:40,lng:-74},radius:ALL_PUERTO_RICO}
 assert.deepEqual(nearbyLocations(islands,all).map(l=>l.id).sort(),['culebra','far','near','vieques'])
 assert.deepEqual(rankNearby(islands,all,l=>[l]).map(l=>l.id).sort(),['culebra','far','near','vieques'])
})
