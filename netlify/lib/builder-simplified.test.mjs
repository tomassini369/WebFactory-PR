import test from 'node:test';
import assert from 'node:assert/strict';
import {sanitizeFactoryProposal} from '../functions/builder-ai.mjs';

test('Factory AI allows business draft facts and rejects unrelated account fields',()=>{
 const proposal=sanitizeFactoryProposal({business:{nameEn:'Sample',email:'owner@example.invalid',password:'must not appear',phone:'787-555-0100'},hours:{Monday:{enabled:true,open:'09:00',close:'17:00'},Tuesday:{enabled:true,open:'17:00',close:'09:00'},Unknown:{enabled:true,open:'00:00',close:'23:59'}},payments:{methods:{stripe:true,ath:'yes'},bookingPayment:'deposit',bookingDepositPercent:20,stripe:{secret:'not allowed'}},policies:{privacy:'Editable draft',terms:'Terms',refund:'Refunds'},features:{bookings:false,admin:true,cart:'false'},questions:['Confirm cancellations']});
 assert.equal(proposal.business.email,'owner@example.invalid');
 assert.equal(proposal.business.password,undefined);
 assert.deepEqual(proposal.hours,{Lunes:{enabled:true,open:'09:00',close:'17:00'}});
 assert.deepEqual(proposal.payments,{methods:{stripe:true},bookingPayment:'deposit',bookingDepositPercent:20});
 assert.deepEqual(proposal.features,{bookings:false});
 assert.equal(proposal.policies.refund,'Refunds');
 assert.deepEqual(proposal.questions,['Confirm cancellations']);
});
test('missing operational facts stay missing rather than inventing payment or policy choices',()=>{
 const proposal=sanitizeFactoryProposal({business:{email:'invalid'},payments:{bookingDepositPercent:99},policies:{privacy:{unsafe:true}},questions:[null,12,'What are your actual return rules?']});
 assert.equal(proposal.business.email,undefined);
 assert.deepEqual(proposal.hours,{});
 assert.deepEqual(proposal.payments,{methods:{}});
 assert.deepEqual(proposal.policies,{});
 assert.deepEqual(proposal.questions,['What are your actual return rules?']);
});
