import test from 'node:test';
import assert from 'node:assert/strict';
import {createMessagesHandler} from '../functions/marketplace-messages.mjs';
import {CONSUMER_POLICY_VERSION} from './consumer-policy.mjs';

const now=Date.UTC(2026,11,17);
const prefix='marketplace-chat/shop/threads/';
const id=i=>i.toString(16).padStart(64,'0');

function fixture(size,role='owner',hidden=0){
  const reads=[];
  const db={
    async *list(options){
      assert.equal(options.prefix,prefix);
      for(let n=0;n<size;n+=64){
        yield {blobs:Array.from({length:Math.min(64,size-n)},(_,i)=>({key:prefix+id(n+i)+'.json'}))};
      }
    },
    async get(key){
      const index=parseInt(key.slice(prefix.length,-5),16);
      reads.push(index);
      if(index<hidden)return null;
      return {siteId:index===100?'other':'shop',id:id(index),authorKey:'profile-'+index,epoch:1,
        updatedAt:index===101?now-9*86400000:now-index,
        messages:[{sender:'consumer',sent:now-index,text:'hello'}]};
    },
    async setJSON(key){assert.ok(key.startsWith('marketplace-chat-index/'));},
  };
  const handler=createMessagesHandler({
    clock:()=>now,store:()=>db,
    accessSite:async()=>({site:{siteId:'shop'},membership:{role}}),
    profileStore:()=>({get:async key=>({name:key,status:'active',reviewEpoch:1,consent:{version:CONSUMER_POLICY_VERSION}})}),
  });
  const page=offset=>handler(new Request('https://qa.invalid/.netlify/functions/marketplace-messages?scope=owner&siteId=shop&inboxOffset='+offset));
  return {page,reads};
}

test('owner inbox continues across pages without exposing expired or foreign conversations',async()=>{
  const {page,reads}=fixture(103);
  const first=await (await page(0)).json();
  assert.equal(first.conversations.length,100);
  assert.equal(first.nextOffset,100);
  assert.equal(reads.length,100);
  const last=await (await page(first.nextOffset)).json();
  assert.deepEqual(last.conversations.map(row=>[row.name,row.unread]),[['profile-102',1]]);
  assert.equal(last.nextOffset,null);
  assert.equal(last.truncated,false);
  assert.equal(reads.length,103);
});

test('empty scan windows advance and exact full pages terminate',async()=>{
  const {page}=fixture(2001,'owner',2000);
  const first=await (await page(0)).json();
  assert.deepEqual(first.conversations,[]);
  assert.equal(first.nextOffset,2000);
  assert.equal((await (await page(first.nextOffset)).json()).conversations.length,1);
  assert.equal((await (await fixture(100).page(0)).json()).nextOffset,null);
});

test('employee and invalid offset requests fail before reading a thread',async()=>{
  const denied=fixture(2,'employee');
  assert.equal((await denied.page(0)).status,403);
  assert.equal(denied.reads.length,0);
  const owner=fixture(2);
  for(const offset of [-1,1.5,'invalid'])assert.equal((await owner.page(offset)).status,400);
  assert.equal(owner.reads.length,0);
});
