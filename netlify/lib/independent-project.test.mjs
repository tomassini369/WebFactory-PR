import test from 'node:test'
import assert from 'node:assert/strict'
import {serveMcp} from './chatgpt-mcp.mjs'
import {registerIndependent} from './independent-project.mjs'

const grant={id:'test',userId:'1',email:'qa@example.invalid',platform:true,siteId:'',scopes:['webfactory.read','webfactory.execute']}
const selected={repository:'example/studio',revision:'a'.repeat(40)}
async function rpc(method,params={},g=grant){
 const request=new Request('https://example.invalid/mcp',{method:'POST',headers:{'content-type':'application/json',accept:'application/json, text/event-stream'},body:JSON.stringify({jsonrpc:'2.0',id:1,method,params})})
 const response=await serveMcp(request,g,{id:g.userId,email:g.email,roles:['admin']})
 return (await response.json()).result
}
test('real MCP registration and workspace boundary',async()=>{
 const result=await rpc('tools/list')
 assert.ok(result.tools.some(t=>t.name==='wf_project_design'))
 const readonly=await rpc('tools/list',{}, {...grant,scopes:['webfactory.read']})
 assert.ok(!readonly.tools.some(t=>t.name==='wf_project_design'))
 const select=await rpc('tools/call',{name:'wf_project_select',arguments:selected})
 const {contextId}=JSON.parse(select.content[0].text)
 assert.match(contextId,/^[a-f0-9]{64}$/)
 const changed=await rpc('tools/call',{name:'wf_project_reference',arguments:{...selected,revision:'b'.repeat(40),contextId,reference:{source:'stitch'}}})
 assert.ok(changed.isError)
})
function setup(g=grant,provider=async()=>({structuredContent:{name:'projects/42'}})){
 const data=new Map(), handlers={}
 const store=()=>({get:async key=>data.get(key),setJSON:async(key,value,opts)=>{
   if(opts?.onlyIfNew&&data.has(key))return {modified:false}
   data.set(key,value)
   return {modified:true}
 }})
 registerIndependent({grant:g,store,admin:async()=>{},provider,catalog:{search:async input=>input},tool:(name,desc,schema,fn)=>{handlers[name]=async args=>fn(schema.parse(args))}})
 return handlers
}
test('no tools for tenant or missing read grant',()=>{
 for(const g of [{...grant,platform:false},{...grant,scopes:['webfactory.execute']}])assert.deepEqual(setup(g),{})
})
test('reject platform, injected URL, client provider ID, mismatched repo or grant',async()=>{
 const t=setup()
 for(const repository of ['tomassini369/WebFactory-PR','https://github.com/org/repo','a/../b','a/b.git'])await assert.rejects(t.wf_project_select({...selected,repository}))
 const {contextId}=await t.wf_project_select(selected)
 const args={...selected,contextId,reference:{source:'shadcn_search',query:'card'}}
 assert.equal((await t.wf_project_reference(args)).result.query,'card')
 await assert.rejects(t.wf_project_reference({...args,repository:'other/studio'}))
 await assert.rejects(t.wf_project_reference({...args,reference:{source:'stitch',projectId:'42'}}))
 await assert.rejects(setup({...grant,id:'different'}).wf_project_reference(args))
})
test('Stitch creates once and scopes reads and generation to linked ID',async()=>{
 const calls=[]
 const t=setup(grant,async input=>{calls.push(input);return {content:[{type:'text',text:'{"name":"projects/42"}'}]}})
 const args={...selected,contextId:(await t.wf_project_select(selected)).contextId}
 const create={...args,design:{action:'create',title:'Demo'},requestId:crypto.randomUUID()}
 await t.wf_project_design(create)
 assert.ok((await t.wf_project_design(create)).replayed)
 await t.wf_project_reference({...args,reference:{source:'stitch'}})
 await t.wf_project_design({...args,design:{action:'generate',prompt:'sample',deviceType:'MOBILE'},requestId:crypto.randomUUID()})
 assert.deepEqual(calls.map(c=>c.args.projectId),[undefined,'42','42'])
 const other={...selected,repository:'example/other'}
 await assert.rejects(t.wf_project_reference({...other,contextId:(await t.wf_project_select(other)).contextId,reference:{source:'stitch'}}))
 await t.wf_project_reference({...args,reference:{source:'21st',query:'cards'}})
 assert.equal(calls.at(-1).write,false)
})
test('uncertain write cannot silently duplicate a project',async()=>{
 let n=0
 const t=setup(grant,async()=>{n++;throw Error('timeout')})
 const args={...selected,contextId:(await t.wf_project_select(selected)).contextId,requestId:crypto.randomUUID(),design:{action:'create',title:'Demo'}}
 await assert.rejects(t.wf_project_design(args))
 await assert.rejects(t.wf_project_design(args))
 assert.equal(n,1)
})
