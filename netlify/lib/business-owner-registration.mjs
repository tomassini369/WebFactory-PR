import crypto from 'node:crypto';
import {normalizeEmail,sitesForEmail,patchClientSite,getClientSite,clientSiteStore} from './client-store.mjs';
import {pendingOwner,verifiedOwnerMemberships} from './business-owner-binding.mjs';
export {pendingOwner} from './business-owner-binding.mjs';

const registrationKey=id=>'business-registration/'+crypto.createHash('sha256').update(String(id)).digest('hex')+'.json';
export async function rememberBusinessRegistration(user,site,store=clientSiteStore()){
 if(!user?.id||normalizeEmail(user.email)!==normalizeEmail(site.members?.find(member=>member.pendingOwnerRegistration&&member.role==='owner')?.email))return;
 await store.setJSON(registrationKey(user.id),{siteId:site.siteId,email:normalizeEmail(user.email)},{onlyIfNew:true});
}
export async function isBusinessRegistration(user,store=clientSiteStore()){
 const record=user?.id&&await store.get(registrationKey(user.id),{type:'json'});
 return Boolean(record&&record.email===normalizeEmail(user.email));
}

// The verified Identity account is the only authority for claiming a pending
// owner membership. Neither a builder token nor an email submitted to a form
// can bind an Identity ID.
export async function bindVerifiedBusinessOwners(user){
 if(!user?.id||!user.email||!(user.confirmedAt||user.confirmed_at))return false;
 let found=false;
 for(const site of await sitesForEmail(user.email)){
  const member=pendingOwner(site,user.email);
  if(!member||site.deletedAt||site.status==='deleted')continue;
  const fresh=await getClientSite(site.siteId);
  const members=verifiedOwnerMemberships(fresh,user);
  if(!members)continue;
  await patchClientSite(fresh.siteId,{members},{expectedRevision:fresh.revision});
  found=true;
 }
 return found;
}
