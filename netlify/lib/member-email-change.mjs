import {indexAuthExpiry} from './auth-expiry.mjs'
import {getClientSite,patchClientSite,sitesForEmail} from './client-store.mjs'
import {repairMemberIndex} from './member-index.mjs'
import {clientSiteStore} from './client-store.mjs'
import {mfaStore,userPrefix} from './mfa-security.mjs'
import {withBookingLock} from './booking-lock.mjs'
const defaults={getClientSite,patchClientSite,sitesForEmail,repairMemberIndex,clientSiteStore}
const normalize=value=>String(value||'').trim().toLowerCase()
const conflict=()=>{throw Object.assign(new Error('Membership changed'),{status:409})}
const journal=user=>userPrefix(user)+'member-email-transfer.json'

// Only bind an existing membership after Identity has authenticated its current owner.
export async function prepareTransfer(user,target,store=mfaStore(),{sitesForEmail,patchClientSite}=defaults){
 const source=normalize(user.email)
 if(!user.id||!source||!target||target===source)conflict()
 if((await sitesForEmail(target)).length)conflict()
 const sites=await sitesForEmail(source)
 const ids=[]
 for(const site of sites){
  const matches=site.members.filter(m=>normalize(m.email)===source)
  if(matches.length!==1||site.members.some(m=>normalize(m.email)===target))conflict()
  const member=matches[0]
  if(member.userId&&member.userId!==user.id)conflict()
  if(!member.userId){
   await patchClientSite(site.siteId,{members:site.members.map(m=>m===member?{...m,userId:user.id}:m)},{expectedRevision:site.revision})
  }
  ids.push(site.siteId)
 }
 const expiresAt=Date.now()+7*86400000
 await indexAuthExpiry(store,journal(user),expiresAt)
 await store.setJSON(journal(user),{source,target,ids,userId:user.id,expiresAt})
}

// A fresh provider login can resume a partially completed transfer. Never recreate
// deleted memberships or copy roles from the journal.
export async function resumeTransfer(user,store=mfaStore(),{getClientSite,patchClientSite,repairMemberIndex,clientSiteStore}=defaults){
 const key=journal(user)
 const pending=await store.get(key,{type:'json'})
 if(!pending||pending.target!==normalize(user.email)||pending.userId!==user.id)return
 await withBookingLock(store,userPrefix(user)+'email-transfer-lock',async()=>{
  const record=await store.get(key,{type:'json'})
  if(!record||record.expiresAt<=Date.now()||record.userId!==user.id||record.target!==normalize(user.email))return
  for(const id of record.ids){
   const site=await getClientSite(id)
   if(!site||site.deletedAt||site.status==='deleted')continue
   const member=site.members.find(m=>m.userId===user.id&&normalize(m.email)===record.source)
   if(member){
    if(site.members.some(m=>normalize(m.email)===record.target))conflict()
    await patchClientSite(id,{members:site.members.map(m=>m===member?{...m,email:record.target}:m)},{expectedRevision:site.revision||0})
   }
   await repairMemberIndex(clientSiteStore(),id,record.target)
   await repairMemberIndex(clientSiteStore(),id,record.source)
  }
  await store.delete(key)
 })
}
