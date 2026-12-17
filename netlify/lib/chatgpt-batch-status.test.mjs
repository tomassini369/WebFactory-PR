import test from 'node:test';
import assert from 'node:assert/strict';
import {inspectBatchTimes} from './chatgpt-batch-status.mjs';

const start='2026-12-23T10:00:00-04:00';
const move=transactionId=>({transactionId,start});
const booking=transactionId=>({
  siteId:'shop',kind:'booking',transactionId,start:'2026-12-23T14:00:00Z',
  status:'confirmed',customer:{name:'private'},calendarToken:'private',
});

test('compare instants across offsets without exposing booking details or inferring delivery',async()=>{
  const rows=[booking('a'),{...booking('b'),start:'2026-12-23T14:30:00Z',calendarSyncPending:true},
    {...booking('c'),status:'cancelled'}];
  const results=await inspectBatchTimes('shop',rows.map(r=>move(r.transactionId)),async id=>rows.find(r=>r.transactionId===id));
  assert.deepEqual(results,[
    {transactionId:'a',state:'matches_requested_time',calendarPending:false},
    {transactionId:'b',state:'different_time',calendarPending:true},
    {transactionId:'c',state:'not_confirmed'},
  ]);
});

test('unavailable records give no tenant details and a failed read does not hide other results',async()=>{
  const rows={a:{...booking('a'),siteId:'other'},b:booking('wrong'),c:{...booking('c'),kind:'order'},e:booking('e')};
  const ids=['a','b','c','d','e'];
  const results=await inspectBatchTimes('shop',ids.map(move),async id=>{
    if(id==='d')throw new Error('private provider error');
    return rows[id];
  });
  assert.deepEqual(results.slice(0,4),ids.slice(0,4).map(transactionId=>({transactionId,state:'unavailable'})));
  assert.equal(results[4].state,'matches_requested_time');
});

test('missing or malformed booking time cannot match a requested time',async()=>{
  for(const row of [null,{...booking('a'),start:'invalid'},{...booking('a'),start:null}]){
    assert.deepEqual(await inspectBatchTimes('shop',[move('a')],async()=>row),[{transactionId:'a',state:'unavailable'}]);
  }
});
