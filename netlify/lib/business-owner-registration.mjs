import crypto from 'node:crypto';
import {normalizeEmail,sitesForEmail,patchClientSite,getClientSite,clientSiteStore} from './client-store.mjs';
import {pendingOwner,claimVerifiedOwnerSites} from './business-owner-binding.mjs';
import {markNewBusinessMfaSetup} from './mfa-security.mjs';
export {pendingOwner} from './business-owner-binding.mjs';

const registrationKey=id=>'business-registration/'+crypto.createHash('sha256').update(String(id)).digest('hex')+'.json';
export async function rememberBusinessRegistration(user,site,store=clientSiteStore()){
 if(!user?.id||!pendingOwner(site,user.email))return false;
 const record=await store.setJSON(registrationKey(user.id),{siteId:site.siteId,email:normalizeEmail(user.email)},{onlyIfNew:true});
 return Boolean(record?.modified);
}
export async function isBusinessRegistration(user,store=clientSiteStore()){
 const record=user?.id&&await store.get(registrationKey(user.id),{type:'json'});
 return Boolean(record&&record.email===normalizeEmail(user.email));
}

// The verified Identity account is the only authority for claiming a pending
// owner membership. Neither a builder token nor an email submitted to a form
// can bind an Identity ID.
export async function bindVerifiedBusinessOwners(user){
 return claimVerifiedOwnerSites(user,{listSites:sitesForEmail,loadSite:getClientSite,patchSite:patchClientSite,prepareSecurity:markNewBusinessMfaSetup});
}
