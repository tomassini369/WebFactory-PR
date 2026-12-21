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
