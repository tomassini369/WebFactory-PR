import {authorizeSiteUser} from './client-auth.mjs';
import {siteEntitlement} from './subscription-billing.mjs';
import {membershipAllowsCapability} from '../../shared/membership-plans.mjs';
import {createHash} from 'node:crypto';

export function reportOwner(site,user){
  const denied=()=>Object.assign(new Error('Report unavailable.'),{status:403});
  if(!user?.id||!site?.siteId||Date.parse(user.banned_until||'')>Date.now())throw denied();
  const {membership}=authorizeSiteUser(user,site,['owner']);
  if(membership.role!=='owner'||!membershipAllowsCapability(site,'analytics')||!siteEntitlement(site).public)throw denied();
  return 'portal:'+createHash('sha256').update(JSON.stringify([site.siteId,user.id])).digest('hex');
}

export const intervals=['daily','weekly','monthly'];
