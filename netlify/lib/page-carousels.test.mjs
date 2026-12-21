import test from 'node:test'
import assert from 'node:assert/strict'
import {orderedRows,publicCarousels,updateCarousels,eligibleMembers} from '../../shared/page-carousels.mjs'
const catalog=Array.from({length:11},(_,i)=>({id:'p'+i,type:'product'}))
const employees=['A','B'].map(id=>({id,name:id,serviceIds:['s'],active:true}))
const site={catalog,employees,business:{}}
test('automatic three, manual ten, empty selection and automatic reset',()=>{
  assert.deepEqual(orderedRows(catalog,undefined,3),catalog.slice(0,3))
  const featured=catalog.slice(1).reverse().map(item=>item.id)
  const carousels=updateCarousels(site,{featured})
  const next={...site,business:{carousels}}
  assert.deepEqual(publicCarousels(next).featured,featured)
  assert.deepEqual(updateCarousels(next,{featured:null}),{})
  assert.deepEqual(orderedRows(catalog,[],3),[])
  assert.equal(catalog.length,11)
})
test('reject duplicates, foreign records, disabled products and over-capacity',()=>{
  for(const featured of [['p0','p0'],['other'],catalog.map(x=>x.id)])
    assert.throws(()=>updateCarousels(site,{featured}))
  assert.throws(()=>updateCarousels({...site,features:{products:false}},{featured:['p1']}))
  assert.throws(()=>updateCarousels(site,{team:['other']}))
})
test('presentation does not mutate booking eligibility or bypass basic membership',()=>{
  const before=structuredClone(site)
  const carousels=updateCarousels(site,{team:['B']})
  const next={...site,business:{carousels}}
  assert.deepEqual(publicCarousels(next).team,['B'])
  assert.deepEqual(eligibleMembers(next),employees)
  const basic={...next,servicePlan:{tier:'basic'}}
  assert.deepEqual(publicCarousels(basic).team,[])
  assert.throws(()=>updateCarousels(basic,{team:['B']}))
  assert.deepEqual(site,before)
})
