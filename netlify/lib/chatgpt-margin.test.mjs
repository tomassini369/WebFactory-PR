import test from 'node:test';
import assert from 'node:assert/strict';
import {registerCatalog} from './chatgpt-catalog.mjs';
import {z} from 'zod';
import {previewMargins} from './chatgpt-margin.mjs';

const prices = [
  {itemId:'a',previous:12,price:9},
  {itemId:'b',previous:10,price:0},
  {itemId:'c',previous:0.05,price:0.03},
];

test('gross margin is based on the selected sale price and can be negative',()=>{
  const original=structuredClone(prices);
  assert.deepEqual(previewMargins(prices,[{itemId:'a',costCents:1000}]),[{
    itemId:'a',
    previous:{grossProfitCents:200,grossMarginPercent:16.67},
    proposed:{grossProfitCents:-100,grossMarginPercent:-11.11},
  }]);
  assert.deepEqual(prices,original);
});

test('keep exact cents, distinguish free items from zero cost and skip omitted items',()=>{
  const [small,free]=previewMargins(prices,[{itemId:'c',costCents:2},{itemId:'b',costCents:0}]);
  assert.deepEqual(small.proposed,{grossProfitCents:1,grossMarginPercent:33.33});
  assert.equal(free.previous.grossMarginPercent,100);
  assert.deepEqual(free.proposed,{grossProfitCents:0,grossMarginPercent:null});
});

test('reject duplicate or unselected IDs and invalid costs',()=>{
  const a={itemId:'a',costCents:100};
  for(const costs of [[a,a],[a,{...a,itemId:'missing'}],...[-1,0.1,NaN,100000001].map(costCents=>[{...a,costCents}])]){
    assert.throws(()=>previewMargins(prices,costs),{status:400});
  }
});

test('scope price simulations to authorized items and keep unit costs out of changes',async()=>{
  let run;
  const site={revision:2,catalog:[{id:'a',type:'product',price:12},{id:'b',type:'product',price:10,active:false},{id:'s',type:'service',price:15}]};
  registerCatalog({siteId:z.string(),access:async (a,cap)=>{assert.equal(cap,'catalog');if(a.siteId!=='qa') throw Error('denied');return {site}},tool:(name,desc,schema,fn)=>{if(name==='wf_preview_prices')run=async args=>fn(schema.parse(args))}});
  const args={siteId:'qa',type:'product',percent:-25};
  const baseline=await run(args);
  assert.deepEqual(baseline,{revision:2,prices:[{itemId:'a',previous:12,price:9}],changes:[{itemId:'a',fields:{price:9}}]});
  const input={...args,unitCosts:[{itemId:'a',costCents:1000}]};
  const result=await run(input);
  assert.deepEqual(result.changes,baseline.changes);assert.equal(result.margins[0].proposed.grossProfitCents,-100);
  for(const id of ['b','s','foreign'])await assert.rejects(run({...args,unitCosts:[{itemId:id,costCents:100}]}));
  await assert.rejects(run({...input,siteId:'other'}),/denied/);
  assert.equal((await run({...input,percent:-100})).margins[0].proposed.grossMarginPercent,null);
  assert.equal(site.catalog[0].price,12);
  const onlyB=await run({...args,includeInactive:true,itemIds:['b']});
  assert.deepEqual(onlyB.changes,[{itemId:'b',fields:{price:7.5}}]);
  for (const itemIds of [['s'],['a','a'],['a','b'],['a','foreign'],[]])await assert.rejects(run({...args,itemIds}));
  await assert.rejects(run({...input,includeInactive:true,itemIds:['b']}));
});
