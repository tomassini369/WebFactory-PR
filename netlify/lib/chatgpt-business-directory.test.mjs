import test from 'node:test';
import assert from 'node:assert/strict';
import {businessDirectory} from './chatgpt-business-directory.mjs';

const now=Date.UTC(2026,11,17,12);
const end=days=>new Date(now+days*86400000).toISOString();
const site=(siteId,servicePlan)=>({siteId,status:'published',business:{name:'Studio '+siteId},servicePlan});
function store(sites){
  const rows=new Map(sites.map(row=>['sites/'+row.siteId+'.json',row]));
  return {
    async *list({prefix}){
      assert.equal(prefix,'sites/');
      const blobs=[...rows.keys()].map(key=>({key}));
      yield {blobs:blobs.slice(0,90)};
      yield {blobs:blobs.slice(90)};
    },
    async get(key){return rows.get(key)},
  };
}

test('classify stored plans, including trial boundaries and cancellation at renewal',async()=>{
  const db=store([
    site('free',{billingModel:'complimentary',subscriptionStatus:'trial',trialEndsAt:end(1)}),
    site('expired',{subscriptionStatus:'trial',trialEndsAt:end(0)}),
    site('soon',{subscriptionStatus:'trial',trialEndsAt:end(7)}),
    site('later',{subscriptionStatus:'trial',trialEndsAt:end(8)}),
    site('retry',{subscriptionStatus:'past_due'}),
    site('cancel',{subscriptionStatus:'active',cancelAtPeriodEnd:true}),
    site('none',{}),
  ]);
  for(const [planFilter,expected] of Object.entries({
    complimentary:['free'],trial_expired:['expired'],trial_ending_7d:['soon'],
    payment_retry:['retry'],cancelling:['cancel'],without_entitlement:['expired','none'],
  })){
    const result=await businessDirectory(db,{planFilter},now);
    assert.deepEqual(result.businesses.map(row=>row.siteId),expected);
    assert.ok(result.businesses.every(row=>row.source==='stored_plan'));
  }
  const original=await businessDirectory(db,{query:'STUDIO SOON'},now);
  assert.equal(original.businesses.length,1);
  assert.equal('source' in original.businesses[0],false);
});

test('follow empty windows and combine status, plan and text without exposing billing identifiers',async()=>{
  const rows=Array.from({length:200},(_,i)=>site(String(i),{}));
  const db=store([...rows,site('qa',{subscriptionStatus:'complimentary',customerId:'private'})]);
  const options={planFilter:'complimentary',query:'qa',status:'published'};
  const first=await businessDirectory(db,options,now);
  assert.deepEqual(first,{businesses:[],nextOffset:200});
  const last=await businessDirectory(db,{...options,offset:first.nextOffset},now);
  assert.equal(last.businesses[0].siteId,'qa');
  assert.equal(last.nextOffset,null);
  assert.ok(!JSON.stringify(last).includes('private'));
  assert.deepEqual((await businessDirectory(db,{...options,offset:200,status:'draft'},now)).businesses,[]);
});
