import test from 'node:test';
import assert from 'node:assert/strict';
import handler,{factoryReplyLocale} from '../functions/builder-ai.mjs';
import {readFactoryReply,provisionalFactoryReply,readFactoryEvents} from '../../shared/factory-stream.mjs';
import {streamFactoryProposal} from './factory-provider-stream.mjs';

const enc=new TextEncoder()
const data=event=>'event: '+event.type+'\r\ndata: '+JSON.stringify(event)+'\r\n\r\n'
function upstream(events,chunkSize=11){
  const bytes=enc.encode(events.map(data).join(''))
  let i=0
  return new Response(new ReadableStream({pull(controller){if(i>=bytes.length){controller.close();return}controller.enqueue(bytes.slice(i,i+chunkSize));i+=chunkSize}}),{headers:{'Content-Type':'text/event-stream'}})
}
const started={type:'message_start',message:{model:'fixture'}}
const end=[{type:'message_delta',delta:{stop_reason:'end_turn'}},{type:'message_stop'}]
const delta=text=>({type:'content_block_delta',delta:{type:'text_delta',text}})
const proposal={language:'es',reply:'¡Hola! ¿Qué prefieres? 🌊',business:{nameEn:'Fixture',nameEs:'Fixture'},design:{primary:'#112233'},features:{},catalog:[],team:[],policies:{},hours:{},payments:{}}
test('reply parser never exposes fields other than top-level language/reply, including split escapes',()=>{
  assert.equal(provisionalFactoryReply('{"business":{"reply":"secret"}}'),null)
  assert.deepEqual(provisionalFactoryReply('{"language":"es","reply":"Hola\\u00'),{language:'es',text:'Hola'})
  assert.deepEqual(provisionalFactoryReply('{"language":"es","reply":"Hola\\u00f1\\ntexto","business":{"email":"private"}}'),{language:'es',text:'Holañ\ntexto'})
  assert.equal(provisionalFactoryReply('{"language":"es","reply":"Hola\\q'),null)
})
test('provider sends genuine incremental reply and a single final validated result',async()=>{
  const raw=JSON.stringify(proposal)
  const events=[started,delta(raw.slice(0,38)),delta(raw.slice(38,60)),delta(raw.slice(60)),...end]
  const abort=new AbortController()
  let finished=0
  const reply=streamFactoryProposal(upstream(events,1),{abort,finish:value=>{finished++;return JSON.parse(value)}})
  const pieces=[]
  assert.deepEqual(await readFactoryReply(reply,value=>pieces.push(value.text)),proposal)
  assert.ok(pieces.length>=2)
  assert.equal(pieces.at(-1),proposal.reply)
  assert.equal(finished,1);assert.equal(abort.signal.aborted,true)
})
test('truncated/refused streams never emit a final proposal',async()=>{
  for(const terminal of [[],[{type:'message_delta',delta:{stop_reason:'max_tokens'}},{type:'message_stop'}],[{type:'message_delta',delta:{stop_reason:'refusal'}},{type:'message_stop'}]]){
    let calls=0
    const reply=streamFactoryProposal(upstream([started,delta(JSON.stringify(proposal)),...terminal]),{abort:new AbortController(),finish:()=>{calls++;return proposal}})
    await assert.rejects(readFactoryReply(reply),/FACTORY_FAILED/)
    assert.equal(calls,0)
  }
})
test('malformed SSE or truncated complete event fails closed',async()=>{
  const reply=new Response('data: {"type":"complete","proposal":{}}\n',{headers:{'Content-Type':'text/event-stream'}})
  await assert.rejects(readFactoryReply(reply))
})
test('legacy JSON deployments continue to work and errors have stable codes',async()=>{
  assert.deepEqual(await readFactoryReply(Response.json({ok:true,proposal})),proposal)
  await assert.rejects(readFactoryReply(Response.json({}, {status:503})),/FACTORY_UNAVAILABLE/)
  await assert.rejects(readFactoryReply(Response.json({}, {status:429})),/FACTORY_LIMIT/)
})
test('client cancellation propagates and a thinking delta is never displayed',async()=>{
  const abort=new AbortController()
  let upstreamCancelled=false
  const response=new Response(new ReadableStream({
    start(c){
      c.enqueue(enc.encode(data(started)+data({type:'content_block_delta',delta:{type:'thinking_delta',thinking:'internal text'}})+data(delta('{"language":"es","reply":"Hola'))))
      abort.signal.addEventListener('abort',()=>{upstreamCancelled=true;c.error(Error('aborted'))},{once:true})
    }
  }),{headers:{'Content-Type':'text/event-stream'}})
  const out=streamFactoryProposal(response,{abort,finish:()=>assert.fail('Cancelled proposal must not finish')})
  const reader=out.body.getReader()
  const first=new TextDecoder().decode((await reader.read()).value)
  assert.match(first,/Hola/);assert.doesNotMatch(first,/internal/)
  await reader.cancel()
  assert.equal(abort.signal.aborted,true)
  // Real fetch connects cancellation to this body through the abort signal.
  assert.equal(upstreamCancelled,true)
})
test('handler uses official SDK with injected Gateway credentials, bounded media, and sanitizer',async()=>{
  const previous={key:process.env.ANTHROPIC_API_KEY,base:process.env.ANTHROPIC_BASE_URL,gatewayKey:process.env.NETLIFY_AI_GATEWAY_KEY,gatewayUrl:process.env.NETLIFY_AI_GATEWAY_URL,fetch:globalThis.fetch}
  process.env.ANTHROPIC_API_KEY='fixture-not-a-real-key';process.env.ANTHROPIC_BASE_URL='https://gateway.invalid/anthropic';process.env.NETLIFY_AI_GATEWAY_KEY='fixture-gateway';process.env.NETLIFY_AI_GATEWAY_URL='https://gateway.invalid' 
  try{
    let calls=0
    globalThis.fetch=async(url,opts)=>{
      calls++;assert.equal(String(url),'https://gateway.invalid/anthropic/v1/messages');assert.equal(new Headers(opts.headers).get('authorization'),'Bearer fixture-not-a-real-key')
      const payload=JSON.parse(opts.body)
      assert.equal(payload.stream,true)
      assert.ok(opts.signal instanceof AbortSignal)
      const parts=payload.messages[0].content
      assert.equal(parts.filter(p=>p.type==='image').length,1)
      const ctx=JSON.parse(parts[0].text)
      assert.equal(ctx.conversation[0].text,'Hola')
      assert.equal(ctx.language,'es')
      assert.match(payload.system,/Use Spanish \(es\) for this response/)
      assert.equal(ctx.attachments[0].document,'Fixture CSV')
      assert.equal(ctx.current.business.email,'owner@example.invalid')
      assert.equal(ctx.current.business.password,undefined)
      assert.match(payload.system,/Never ask for credentials/)
      return upstream([started,delta(JSON.stringify({...proposal,business:{...proposal.business,password:'blocked'},features:{admin:true,bookings:true},payments:{stripe:{connected:true},methods:{inPerson:true}},mediaAssignments:[{index:1,target:'logo'}]})),...end])
    }
    const request=new Request('https://webfactory.invalid/api/builder-ai',{method:'POST',headers:{accept:'text/event-stream'},body:JSON.stringify({mode:'conversation',prompt:'Sí',history:[{role:'user',text:'Hola'}],current:{business:{email:'owner@example.invalid',password:'not allowed'}},attachments:[{name:'fixture.csv',document:'Fixture CSV',type:'text/csv'},{name:'fixture.jpeg',preview:'/9j/AA==',type:'image/jpeg'},{name:'bad.png',preview:'not-jpeg',type:'image/png'}]})})
    const result=await readFactoryReply(await handler(request))
    assert.equal(calls,1)
    assert.equal(result.business.password,undefined)
    assert.deepEqual(result.features,{bookings:true})
    assert.deepEqual(result.payments,{methods:{inPerson:true}})
    assert.deepEqual(result.mediaAssignments,[{index:1,target:'logo'}])
  }finally{
    globalThis.fetch=previous.fetch
    for(const [name,value] of [['ANTHROPIC_API_KEY',previous.key],['ANTHROPIC_BASE_URL',previous.base],['NETLIFY_AI_GATEWAY_KEY',previous.gatewayKey],['NETLIFY_AI_GATEWAY_URL',previous.gatewayUrl]])if(value===undefined)delete process.env[name];else process.env[name]=value
  }
})


test('gateway misconfiguration never calls a direct Anthropic endpoint',async()=>{
  const names=['ANTHROPIC_API_KEY','ANTHROPIC_BASE_URL','NETLIFY_AI_GATEWAY_KEY','NETLIFY_AI_GATEWAY_URL']
  const previous=Object.fromEntries(names.map(k=>[k,process.env[k]]))
  const priorFetch=globalThis.fetch
  try{
    globalThis.fetch=()=>assert.fail('Invalid gateway config must not make a network call')
    const request=()=>new Request('https://webfactory.invalid/api/builder-ai',{method:'POST',body:JSON.stringify({mode:'conversation',prompt:'Hola'})})
    process.env.ANTHROPIC_API_KEY='fixture';process.env.NETLIFY_AI_GATEWAY_KEY='fixture-gateway';process.env.NETLIFY_AI_GATEWAY_URL='https://gateway.invalid'
    for(const base of ['https://api.anthropic.com','https://other.invalid','http://gateway.invalid','']){
      process.env.ANTHROPIC_BASE_URL=base
      assert.equal((await handler(request())).status,503)
    }
    process.env.ANTHROPIC_BASE_URL='https://gateway.invalid/anthropic';delete process.env.NETLIFY_AI_GATEWAY_KEY
    assert.equal((await handler(request())).status,503)
  }finally{
    globalThis.fetch=priorFetch
    for(const [key,value] of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})

test('official SDK preserves JSON editor responses and does not retry billed calls on 429',async()=>{
  const names=['ANTHROPIC_API_KEY','ANTHROPIC_BASE_URL','NETLIFY_AI_GATEWAY_KEY','NETLIFY_AI_GATEWAY_URL']
  const previous=Object.fromEntries(names.map(k=>[k,process.env[k]]))
  const priorFetch=globalThis.fetch
  try{
    process.env.ANTHROPIC_API_KEY='fixture';process.env.NETLIFY_AI_GATEWAY_KEY='fixture-gateway';process.env.NETLIFY_AI_GATEWAY_URL='https://gateway.invalid';process.env.ANTHROPIC_BASE_URL='https://gateway.invalid/anthropic'
    let calls=0, limited=false
    globalThis.fetch=async(url,opts)=>{
      calls++
      assert.equal(String(url),'https://gateway.invalid/anthropic/v1/messages')
      assert.ok(!JSON.parse(opts.body).stream)
      return limited?Response.json({type:'error',error:{type:'rate_limit_error',message:'fixture'}},{status:429}):Response.json({model:'fixture',stop_reason:'end_turn',content:[{type:'text',text:JSON.stringify(proposal)}]})
    }
    const request=()=>new Request('https://webfactory.invalid/api/builder-ai',{method:'POST',body:JSON.stringify({prompt:'Create a sample café'})})
    const res=await handler(request());assert.equal(res.status,200);assert.equal((await res.json()).proposal.business.nameEn,'Fixture')
    limited=true;assert.equal((await handler(request())).status,429);assert.equal(calls,2)
  }finally{
    globalThis.fetch=priorFetch
    for(const [key,value] of Object.entries(previous))if(value===undefined)delete process.env[key];else process.env[key]=value
  }
})


test('stream awaits asynchronous recipe authorization before emitting the final proposal',async()=>{
 const raw=JSON.stringify(proposal);
 const out=streamFactoryProposal(upstream([started,delta(raw),...end]),{abort:new AbortController(),finish:async()=>{await new Promise(resolve=>setTimeout(resolve,5));return {...proposal,approvedTemplateRecipe:'fixture'}}});
 assert.equal((await readFactoryReply(out)).approvedTemplateRecipe,'fixture');
 const denied=streamFactoryProposal(upstream([started,delta(raw),...end]),{abort:new AbortController(),finish:async()=>{throw Error('Release withdrawn')}});
 await assert.rejects(readFactoryReply(denied));
});

test('latest clear input or explicit language wins, neutral replies use active language',()=>{
 for(const text of ['Sí','¡Hola!','Quiero crear una página','Responde en español'])assert.equal(factoryReplyLocale(text,'en'),'es')
 for(const text of ['I want a shop','Hello','Yes','Respóndeme en inglés'])assert.equal(factoryReplyLocale(text,'es'),'en')
 for(const text of ['OK','No','787-555-0000','https://example.invalid','foo@example.invalid']){
  for(const lang of ['es','en'])assert.equal(factoryReplyLocale(text,lang),lang)
 }
 assert.equal(factoryReplyLocale('OK','untrusted'),'en')
})
test('internal costs stay off the wire and wrong-language partial text is suppressed',async t=>{
 const previous=globalThis.Netlify
 globalThis.Netlify={context:{deploy:{context:'production'}}}
 t.after(()=>{globalThis.Netlify=previous})
 const reports=[]
 const log=t.mock.method(console,'info',()=>{})
 const first={type:'message_start',message:{model:'claude-sonnet-5',usage:{input_tokens:5000,output_tokens:813}}}
 const stream=streamFactoryProposal(upstream([first,delta(JSON.stringify({...proposal,language:'en',reply:'Wrong language'})),...end]),{abort:new AbortController(),requiredLanguage:'es',finish:()=>proposal,report:(ok,estimate)=>reports.push({ok,estimate})})
 const body=await stream.text()
 assert.doesNotMatch(body,/Wrong language|estimate|tokens|credits/i)
 assert.match(body,/Hola/)
 assert.equal(log.mock.calls.length,0)
 assert.equal(reports.length,1)
 assert.equal(reports[0].ok,true)
 assert.equal(reports[0].estimate.tokens,5813)
})
