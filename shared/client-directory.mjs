import {membershipIds} from './membership-plans.mjs';
const DAY=86400000;
/** Where a store stands with its membership. Follows the same rules as siteEntitlement. */
export function clientAccount(row,now=Date.now()){
  const status=row?.subscriptionStatus||'';
  if(row?.billingModel==='complimentary'||status==='complimentary')return 'free';
  if(status==='active')return row.cancelAtPeriodEnd?'ending':'active';
  if(status==='trialing')return 'trial';
  if(status==='trial')return Date.parse(row.trialEndsAt||'')>now?'trial':'trial_ended';
  if(['past_due','unpaid'].includes(status))return 'past_due';
  if(['canceled','cancelled','incomplete_expired'].includes(status))return 'canceled';
  if(['pending_activation','incomplete'].includes(status))return 'pending';
  return status==='paused'?'paused':'none';
}
/** Whole days left in a trial, counting today; null when it is not known. */
export function trialDaysLeft(row,now=Date.now()){
  const left=Date.parse(row?.trialEndsAt||'')-now;
  return clientAccount(row,now)==='trial'&&left>0?Math.ceil(left/DAY):null;
}
export function clientPlan(row,now=Date.now()){
  const account=clientAccount(row,now);
  if(account==='free')return 'free';
  if(membershipIds.includes(row?.tier))return row.tier;
  // Stores that subscribed before the three plans existed have no level saved.
  return account==='none'?'none':'general';
}
/** An active page whose membership ended is saved as active, but visitors cannot open it. */
export function clientPage(row){
  return row?.online===false&&['active','preview','setup_pending','trial'].includes(row.status)?'offline':row?.status||'unknown';
}
export function clientNeedsAttention(row,now=Date.now()){
  const days=trialDaysLeft(row,now);
  return ['past_due','trial_ended'].includes(clientAccount(row,now))||days!==null&&days<=3;
}
