import test from 'node:test'
import assert from 'node:assert/strict'
import {createPromotionOrder} from '../../src/promotion-order.ts'

const posts = [{id:'x',category:'food'}, {id:'y',category:'beauty'}, {id:'z',category:'food'}, {id:'ad',sponsored:true}, {id:'ad2',sponsored:true}]
const ids = posts => posts.map(p => p.id)
test('sponsors lead and rotate per visit, refresh preserves order', () => {
  const visit = samples => createPromotionOrder(() => samples.shift())
  const rank = visit([.5,.1,.8,.7,.2,.4])
  const first = ids(rank(posts))
  assert.deepEqual(first,['ad2','ad','y','x','z'])
  assert.deepEqual(ids(rank([...posts].reverse())), first)
  assert.deepEqual(ids(rank([...posts,{id:'new'}])).filter(id=>id!=='new'),first)
  assert.deepEqual(ids(visit([.8,.4,.2,.1,.9])(posts)),['ad','ad2','z','y','x'])
})
test('saved and liked categories influence organic order while keeping exploration', () => {
  for(const key of ['likedPromotions','savedPromotions']){
    const rank=createPromotionOrder(()=>.5)
    assert.deepEqual(ids(rank(posts,{[key]:['x']})),['ad','ad2','x','z','y'])
  }
})
test('a returning visitor gets a different lead when another sponsor is eligible', () => {
  const samples=[.5,.1,.8,.2,.7]
  const rank=createPromotionOrder(()=>samples.shift(),'ad')
  assert.deepEqual(ids(rank(posts)).slice(0,2),['ad2','ad'])
  assert.deepEqual(ids(rank(posts)).slice(0,2),['ad2','ad'])
})
