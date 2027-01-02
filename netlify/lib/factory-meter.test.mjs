import test from 'node:test'
import assert from 'node:assert/strict'
import {factoryMeter} from './factory-meter.mjs'
import {streamFactoryProposal} from './factory-provider-stream.mjs'

function fixture(){
 const rows=new Map()
 const store={
  async getWithMetadata(k){return structuredClone(rows.get(k))},
  async get(k){return structuredClone(rows.get(k)?.data)},
  async setJSON(k,data,options){
   const previous=rows.get(k)
   if(previous?previous.etag!==options.onlyIfMatch:!options.onlyIfNew)return {modified:false}
   rows.set(k,{data:structuredClone(data),etag:String(Number(previous?.etag||0)+1)})
   return {modified:true}
  }
 }
 let month='2026-12',clock=100
 return {meter:factoryMeter({open:()=>store,now:()=>clock,limit:k=>k==='claude'?1:null,period:()=>month}),
  advance(){clock+=1500;month='2027-01'},rows}
}
test('Factory request cap is atomic across simultaneous starts and separate by provider',async()=>{
 const {meter}=fixture()
 const both=await Promise.all([meter.begin('claude',true),meter.begin('claude',true)])
 assert.equal(both.filter(t=>t.blocked===429).length,1)
 const ticket=both.find(t=>t.finish)
 await ticket.finish(true,{credits:0.123,prompt:'private'})
 await ticket.finish(false)
 await (await meter.begin('openai')).finish(false)
 await meter.created()
 const s=await meter.summary()
 assert.equal(s.claude.credits,.123)
 assert.equal(s.claude.failed,0)
 assert.equal(s.claude.requests,1)
 assert.equal(s.openai.failed,1)
 assert.equal(s.openai.credits,null)
 assert.equal(s.sites,1)
 assert.equal(s.starts,1)
 assert(!JSON.stringify(s).includes('private'))
})
test('Factory completion remains in the month of the request',async()=>{
 const {meter,advance,rows}=fixture()
 const ticket=await meter.begin('claude')
 advance()
 await ticket.finish(true,{credits:0})
 assert.equal(rows.get('2026-12').data.claude.elapsed,1500)
 assert.equal(rows.get('2026-12').data.claude.estimated,1)
 assert.equal((await meter.summary()).claude.requests,0)
 assert(!(await meter.begin('claude')).blocked)
})
test('A configured cap fails closed when the meter is down, unconfigured access is preserved',async()=>{
 const open=()=>{throw Error('unavailable')}
 const meter=factoryMeter({open,limit:k=>k==='claude'?10:null})
 assert.equal(await meter.summary(),null)
 assert.equal((await meter.begin('claude')).blocked,503)
 assert.deepEqual(await meter.begin('openai'),{})
 assert.equal((await factoryMeter({open,limit:()=>NaN}).begin('claude')).blocked,503)
})
test('A partial stream counts as a failure without a fabricated estimate',async()=>{
 const {meter}=fixture()
 const ticket=await meter.begin('claude')
 const response=streamFactoryProposal([{type:'message_start',message:{model:'claude-sonnet-5',usage:{input_tokens:10,output_tokens:1}}}],{abort:new AbortController(),report:ticket.finish})
 assert.match(await response.text(),/FACTORY_FAILED/)
 const {claude}=await meter.summary()
 assert.equal(claude.failed,1)
 assert.equal(claude.credits,null)
 assert.equal(claude.pending,0)
})
