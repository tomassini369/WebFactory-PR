import test from 'node:test';
import assert from 'node:assert/strict';
import {pendingOwner,verifiedOwnerMemberships} from './business-owner-binding.mjs';
const owner={email:'owner@example.invalid',role:'owner',pendingOwnerRegistration:true};
const employee={email:'employee@example.invalid',role:'employee',pendingOwnerRegistration:true};
const site={siteId:'business-unit-test',members:[owner,employee]};
const verified={id:'identity-fixture',email:'OWNER@example.invalid',confirmedAt:'2026-01-01'};
test('pending ownership binds only a confirmed matching Identity account and keeps other memberships',()=>{
 assert.equal(pendingOwner(site,verified.email),owner);
 assert.deepEqual(verifiedOwnerMemberships(site,verified),[{...owner,userId:verified.id,pendingOwnerRegistration:false},employee]);
 assert.equal(verifiedOwnerMemberships(site,{...verified,confirmedAt:undefined}),null);
 assert.equal(verifiedOwnerMemberships(site,{...verified,email:'employee@example.invalid'}),null);
 assert.equal(verifiedOwnerMemberships(site,{...verified,email:'unrelated@example.invalid'}),null);
 assert.equal(verifiedOwnerMemberships({...site,status:'deleted'},verified),null);
});
test('existing, revoked and suspended ownership cannot be rebound',()=>{
 for(const patch of [{userId:'previous-identity'},{revokedAt:'2026-01-01'},{suspendedAt:'2026-01-01'},{pendingOwnerRegistration:false}]){
  assert.equal(verifiedOwnerMemberships({...site,members:[{...owner,...patch}]},verified),null);
 }
});
