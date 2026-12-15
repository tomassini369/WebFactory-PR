import {test} from 'node:test'
import assert from 'node:assert/strict'
import {prepareTransfer,resumeTransfer} from './member-email-change.mjs'

const user={id:'qa',email:'example@example.invalid'}
const target='new@example.invalid'
function fixture(){
 const records=new Map()
 const store={get:async k=>records.get(k),setJSON:async(k,v)=>{records.set(k,v);return {modified:true}},delete:async k=>records.delete(k)}
 const sites=['owner','employee'].map((role,siteId)=>({siteId,revision:1,members:[{role,email:user.email}]}))
 const api={
  sitesForEmail:async email=>sites.filter(s=>s.members.some(m=>m.email===email)),
  getClientSite:async id=>sites[id],
  patchClientSite:async(id,patch,{expectedRevision})=>{
   assert.equal(sites[id].revision,expectedRevision)
   Object.assign(sites[id],patch);sites[id].revision++
  },
  clientSiteStore:()=>store,repairMemberIndex:async()=>{}
 }
 return {sites,api,store}
}
test('an interrupted transfer resumes without overwriting current roles',async()=>{
 const {sites,api,store}=fixture()
 await prepareTransfer(user,target,store,api)
 const changed={...user,email:target}
 await assert.rejects(resumeTransfer(changed,store,{...api,repairMemberIndex:async()=>{throw Error('interrupted')}}),/interrupted/)
 assert.equal(sites[0].members[0].email,target)
 assert.equal(sites[1].members[0].email,user.email)
 sites[1].members[0].role='manager'
 await resumeTransfer(changed,store,api)
 await resumeTransfer(changed,store,api)
 assert.deepEqual(sites.map(s=>s.members),['owner','manager'].map(role=>[{email:target,userId:user.id,role}]))
})
test('another identity cannot claim a transfer and removed memberships stay removed',async()=>{
 const {sites,api,store}=fixture()
 await prepareTransfer(user,target,store,api)
 await resumeTransfer({id:'other',email:target},store,api)
 assert.equal(sites[0].members[0].email,user.email)
 sites[1].members=[]
 await resumeTransfer({...user,email:target},store,api)
 assert.deepEqual(sites[1].members,[])
})
test('reject conflicting identities and existing destination memberships',async()=>{
 const {sites,api,store}=fixture()
 sites[0].members[0].userId='other'
 await assert.rejects(prepareTransfer(user,target,store,api),{status:409})
 sites[0].members[0].email=target
 await assert.rejects(prepareTransfer(user,target,store,api),{status:409})
})
