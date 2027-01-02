import test from 'node:test';
import assert from 'node:assert/strict';
import {clientAccount,clientNeedsAttention,clientPage,clientPlan,trialDaysLeft} from '../../shared/client-directory.mjs';
import {createComplimentaryServicePlan,createSubscriptionRequiredServicePlan,createTrialServicePlan,siteEntitlement} from './subscription-billing.mjs';

const now=Date.parse('2026-12-30T12:00:00Z'),day=86400000;
test('the plans the platform creates read as the state they are in',()=>{
 const trial=createTrialServicePlan(new Date(now));
 assert.deepEqual([clientAccount(trial,now),clientPlan(trial,now),trialDaysLeft(trial,now),clientNeedsAttention(trial,now)],['trial','premium',14,false]);
 assert.deepEqual([trialDaysLeft(trial,now+11*day),clientNeedsAttention(trial,now+11*day)],[3,true]);
 assert.deepEqual([clientAccount(trial,now+14*day),trialDaysLeft(trial,now+14*day),clientNeedsAttention(trial,now+14*day)],['trial_ended',null,true]);
 const free=createComplimentaryServicePlan({},new Date(now));assert.deepEqual([clientAccount(free),clientPlan(free)],['free','free']);
 const revoked=createSubscriptionRequiredServicePlan({previousPlan:free},new Date(now));assert.deepEqual([clientAccount(revoked),clientPlan(revoked)],['none','none']);
});
test('no state that closes the page reads as up to date',()=>{
 for(const subscriptionStatus of ['active','trialing','past_due','unpaid','paused','canceled','incomplete','incomplete_expired','pending_activation','not_started','subscription_required','']){
  const plan={billingModel:'subscription',subscriptionStatus},state=clientAccount(plan,now),open=siteEntitlement({servicePlan:plan},now).public;
  assert.equal(['active','trial','free','ending'].includes(state),open&&subscriptionStatus!=='past_due',subscriptionStatus);
 }
 assert.equal(clientAccount({subscriptionStatus:'active',cancelAtPeriodEnd:true}),'ending');
 assert.equal(clientPlan({subscriptionStatus:'active'}),'general','Subscriptions from before the three plans');
});
test('an active page that visitors cannot open is offline',()=>{
 assert.equal(clientPage({status:'active',online:false}),'offline');assert.equal(clientPage({status:'active',online:true}),'active');
 assert.equal(clientPage({status:'setup_pending',online:true}),'setup_pending');assert.equal(clientPage({status:'deleted',online:false}),'deleted');
 assert.equal(clientPage({status:'draft',online:false}),'draft');
});
