import {test} from 'node:test';
import assert from 'node:assert/strict';
import handler,{changeCredential} from '../functions/marketplace-credentials.mjs';

const user={id:'qa',email:'owner@example.invalid',confirmedAt:'2026-12-01'};
const url='https://example.invalid/.netlify/identity';
const data={action:'email',password:'fixture only',value:'new@example.invalid'};
test('credential changes reject cross-origin requests and invalid input before sending',async()=>{
 const res=await handler(new Request('https://qa.example.invalid/auth',{method:'POST',headers:{origin:'https://other.example.invalid'}}));
 assert.equal(res.status,403);
 for(const patch of [{action:'roles'},{password:''},{value:'invalid'},{action:'password',value:'short'}]){
  await assert.rejects(changeCredential(user,{...data,...patch},url,assert.fail),{status:400});
 }
 await assert.rejects(changeCredential({...user,confirmedAt:null},data,url,assert.fail),{status:400});
});
test('email and password changes require a fresh password and the same identity',async()=>{
 for(const id of ['other','qa']){
  for(const [action,value,field] of [['password','test-long-password','password'],['email',data.value,'email'],['confirm-email','example-token','email_change_token']]){
   let writes=0;
   const send=async(endpoint,options)=>{
    if(endpoint===url+'/token'){
     assert.equal(options.body.get('username'),user.email);
     assert.equal(options.body.get('password'),data.password);
     return Response.json({access_token:'fixture'});
    }
    assert.equal(endpoint,url+'/user');
    assert.equal(options.headers.Authorization,'Bearer fixture');
    if(options.method==='PUT'){
     writes++;
     assert.deepEqual(JSON.parse(options.body),{[field]:value});
    }
    return Response.json({...user,id});
   };
   const result=changeCredential(user,{...data,action,value,roles:['admin']},url,send);
   if(id==='other')await assert.rejects(result,{status:400});
   else assert.deepEqual(await result,{ok:true,pending:action==='email'});
   assert.equal(writes,id==='qa'?1:0);
  }
 }
});

test('logout across devices requires correct identity and does not update credentials',async()=>{
 let revoked=0;
 const send=async(endpoint,options)=>{
  if(endpoint.endsWith('/token'))return Response.json({access_token:'fixture'});
  assert.equal(options.method,undefined);
  return Response.json(user);
 };
 await changeCredential(user,{...data,action:'sessions'},url,send,async()=>{revoked++});
 assert.equal(revoked,1);
});
