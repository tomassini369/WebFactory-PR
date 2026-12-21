import {activeMembership} from './commercial-access.mjs';
const normalizeEmail=value=>typeof value==='string'?value.trim().toLowerCase():'';
export function pendingOwner(site,email){
 const target=normalizeEmail(email);
 if(!target||!site||site.deletedAt||site.status==='deleted')return undefined;
 return (site.members||[]).find(member=>member.role==='owner'&&activeMembership(member)&&member.pendingOwnerRegistration===true&&!member.userId&&normalizeEmail(member.email)===target);
}
export function verifiedOwnerMemberships(site,user){
 if(!user?.id||!(user.confirmedAt||user.confirmed_at))return null;
 const pending=pendingOwner(site,user.email);
 if(!pending)return null;
 return site.members.map(member=>member===pending?{...member,userId:user.id,pendingOwnerRegistration:false}:member);
}

export function boundOwner(site,user){
 if(!user?.id||!site||site.deletedAt||site.status==='deleted')return false;
 return (site.members||[]).some(member=>member.role==='owner'&&activeMembership(member)&&!member.pendingOwnerRegistration&&member.userId===user.id&&normalizeEmail(member.email)===normalizeEmail(user.email));
}

// Retry a stale revision once using authoritative membership, without rebinding
// a different identity. Prepare account security before granting ownership.
export async function claimVerifiedOwnerSites(user,{listSites,loadSite,patchSite,prepareSecurity}){
 if(!user?.id||!normalizeEmail(user.email)||!(user.confirmedAt||user.confirmed_at))return false;
 let found=false;
 for(const candidate of await listSites(user.email)){
  if(!pendingOwner(candidate,user.email)&&!boundOwner(candidate,user))continue;
  for(let attempt=0;attempt<2;attempt++){
   const fresh=await loadSite(candidate.siteId);
   if(boundOwner(fresh,user)){found=true;break;}
   const members=verifiedOwnerMemberships(fresh,user);
   if(!members)break;
   await prepareSecurity(user);
   try{
    await patchSite(fresh.siteId,{members},{expectedRevision:fresh.revision});
    found=true;break;
   }catch(error){if(error?.status!==409||attempt===1)throw error;}
  }
 }
 return found;
}
