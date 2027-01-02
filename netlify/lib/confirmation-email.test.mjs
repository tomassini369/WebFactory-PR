import test from 'node:test';
import assert from 'node:assert/strict';
import {findIdentity,resendConfirmation} from './confirmation-email.mjs';
import {consumerRegistration} from './consumer-registration.mjs';
const url='https://identity.example/',email='ana@example.invalid';
const fake=(status=200)=>{const calls=[];return {calls,request:async(to,init)=>{calls.push({to,body:JSON.parse(init.body)});return new Response('{}',{status})}}};
test('only an existing unconfirmed account gets a new link',async()=>{
 for(const user of [null,{email,confirmedAt:'2026-12-01'}]){const f=fake();assert.equal(await resendConfirmation(email,url,{find:async()=>user,request:f.request}),false);assert.equal(f.calls.length,0,'An unknown address must never become an account');}
 const f=fake();assert.equal(await resendConfirmation(email,url,{find:async()=>({email}),request:f.request}),true);
 assert.equal(f.calls[0].to,'https://identity.example/signup');assert.deepEqual(Object.keys(f.calls[0].body).sort(),['email','password']);assert.equal(f.calls[0].body.email,email);
});
test('a confirmation that happened meanwhile is not a failure, a broken service is',async()=>{
 const find=async()=>({email});
 assert.equal(await resendConfirmation(email,url,{find,request:fake(400).request}),false);
 await assert.rejects(resendConfirmation(email,url,{find,request:fake(500).request}));
 await assert.rejects(resendConfirmation(email,'http://identity.example',{find,request:fake().request}));
});
test('finds an account past the first page',async()=>{
 const page=Array.from({length:100},(_,i)=>({email:`p${i}@example.invalid`}));
 assert.equal((await findIdentity(email,async({page:n})=>n===1?page:[{email:'Ana@Example.invalid',id:'x'}])).id,'x');
});
test('the answer is the same for every address and asks for no password or consent',async()=>{
 const sent=[],handler=consumerRegistration({resend:async to=>{sent.push(to)}});
 const ask=body=>handler(new Request('https://example.com/r',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:JSON.stringify({action:'resend',...body})}));
 const out=[];for(const body of [{email:' ANA@example.invalid '},{email:'nope'},{}]){const r=await ask(body);out.push([r.status,await r.text()]);}
 assert.deepEqual(new Set(out.map(String)).size,1);assert.equal(out[0][0],202);assert.deepEqual(sent,[email]);
 const down=consumerRegistration({resend:async()=>{throw new Error('down')}});
 assert.equal((await down(new Request('https://example.com/r',{method:'POST',headers:{Origin:'https://example.com','Content-Type':'application/json'},body:JSON.stringify({action:'resend',email})}))).status,503);
});
