import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeConsumerPhone,registrationContact} from './consumer-contact.mjs';
test('accepts a normalized phone, valid PR municipality, and PR territory',()=>{
 assert.deepEqual(registrationContact({phone:'(787) 555-0199',municipality:'Arecibo',territory:'PR'}),{phone:'+17875550199',municipality:'Arecibo',territory:'PR'});
 for(const patch of [{phone:''},{phone:'123'},{municipality:'Miami'},{territory:'US'},{phone:'<script>7875550199'}])assert.equal(registrationContact({phone:'7875550199',municipality:'Arecibo',territory:'PR',...patch}),null);
 assert.equal(normalizeConsumerPhone('+1 939 555 0123'),'+19395550123');
});
