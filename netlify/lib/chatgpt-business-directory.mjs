import {siteEntitlement} from './subscription-billing.mjs';

export const planFilters = ['complimentary','trial_ending_7d','trial_expired','cancelling','payment_retry','without_entitlement'];

function matchesPlan(filter, plan, entitlement, now) {
  switch (filter) {
    case 'complimentary': return entitlement.reason==='complimentary';
    case 'trial_ending_7d': {
      const ends=Date.parse(plan.trialEndsAt);
      return ['trial','trialing'].includes(plan.subscriptionStatus) &&
        entitlement.reason!=='complimentary' && ends>now && ends<=now+7*86400000;
    }
    case 'trial_expired': return entitlement.reason==='trial_expired';
    case 'cancelling': return plan.cancelAtPeriodEnd===true && entitlement.public &&
      ['subscription','payment_retry'].includes(entitlement.reason);
    case 'payment_retry': return entitlement.reason==='payment_retry';
    case 'without_entitlement': return !entitlement.public;
    default: return false;
  }
}

export async function businessDirectory(db,{query='',status,planFilter,limit=100,offset=0}={},now=Date.now()){
  const businesses=[],needle=query.trim().toLowerCase();
  let scanned=0;
  for await(const page of db.list({prefix:'sites/',paginate:true})){
    for(const {key} of page.blobs||[]){
      if(scanned<offset){scanned++;continue;}
      if(businesses.length>=limit||scanned>=offset+200)return {businesses,nextOffset:scanned};
      scanned++;
      if(!key.startsWith('sites/')||!key.endsWith('.json'))continue;
      const site=await db.get(key,{type:'json'});
      if(!site?.siteId||key!=='sites/'+site.siteId+'.json'||(status&&site.status!==status))continue;
      if(![site.siteId,site.business?.name,site.slug].some(v=>String(v||'').toLowerCase().includes(needle)))continue;
      const plan=site.servicePlan||{};
      const entitlement=planFilter?siteEntitlement(site,now):null;
      if(planFilter&&!matchesPlan(planFilter,plan,entitlement,now))continue;
      const row={siteId:site.siteId,name:site.business?.name,slug:site.slug,status:site.status,
        subscriptionStatus:plan.subscriptionStatus,billingModel:plan.billingModel,
        ownerEmail:site.members?.find(m=>m.role==='owner')?.email};
      if(planFilter)Object.assign(row,{
        entitled:entitlement.public,reason:entitlement.reason,source:'stored_plan',
        trialEndsAt:plan.trialEndsAt||null,currentPeriodEnd:plan.currentPeriodEnd||null,
        cancelAtPeriodEnd:plan.cancelAtPeriodEnd===true,
      });
      businesses.push(row);
    }
  }
  return {businesses,nextOffset:null};
}
