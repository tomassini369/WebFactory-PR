import test from 'node:test'
import assert from 'node:assert/strict'
import {createCommerceAdminHandler} from '../functions/client-commerce-admin.mjs'
import {employeeCommerceRecord} from './commercial-access.mjs'
import {updateKitchen} from '../../shared/kitchen-stations.mjs'

function fixture(){
 const site={siteId:'cafe',business:{locations:[{id:'west'},{id:'east'}]}}
 const member={role:'employee',permissions:{kitchen:true},locationIds:['west']}
 const order={siteId:'cafe',transactionId:'sale',locationId:'west',kind:'order',status:'confirmed',paymentStatus:'paid',queueNumber:'Q7',customer:{email:'private@example.invalid'},items:[{name:'Coffee',quantity:1},{name:'Coffee',quantity:1}]}
 const rows=new Map([['cafe/orders/sale.json',order],['cafe/transactions/sale.json',order]])
 const store={get:async k=>rows.get(k),setJSON:async(k,v,opts)=>{
  if(opts?.onlyIfNew&&rows.has(k))return {modified:false}
  rows.set(k,v);return {modified:true}
 },delete:async k=>rows.delete(k)}
 const handler=createCommerceAdminHandler({authorizeCapability:async(id,cap)=>{
  assert.equal(id,'cafe')
  if(member.role==='employee')assert.equal(cap,'kitchen')
  return {site,user:{id:'cook'},membership:member}
 },getStore:()=>store})
 const send=async fields=>handler(new Request('https://test.invalid/api',{method:'POST',headers:{origin:'https://test.invalid','Content-Type':'application/json'},body:JSON.stringify({siteId:'cafe',transactionId:'sale',kind:'order',action:'kitchen_status',...fields})}))
 const current=()=>rows.get('cafe/orders/sale.json')
 const edit=(action,index,station)=>send({kitchenEdit:{action,index,station,version:current().kitchenWork?.version??0,expected:current().kitchenStatus||'received'}})
 return {member,rows,send,current,edit}
}

test('Kitchen stations keep duplicate lines distinct, protect dispatch and update the existing sale',async()=>{
 const {member,rows,send,current,edit}=fixture()
 const split=await edit('split')
 assert.equal(split.status,200)
 const {record}=await split.json()
 assert.equal(record.kitchenWork.lines.length,2)
 assert.equal(record.customer.email,undefined)
 assert.equal(employeeCommerceRecord(current(),{role:'employee',permissions:{orders:true}}).kitchenWork,undefined)
 assert.equal((await edit('assign',1,'drinks')).status,200)
 assert.equal(current().kitchenWork.lines[0].station,'kitchen')
 assert.equal(current().kitchenWork.lines[1].station,'drinks')
 assert.equal((await edit('advance',0)).status,200)
 assert.equal((await edit('advance',0)).status,200)
 assert.equal(current().kitchenStatus,'preparing')
 for(const kitchenStatus of ['ready','completed','received'])assert.equal((await send({kitchenStatus})).status,409)
 member.role='owner'
 for(const action of ['complete','fulfillment_status'])assert.equal((await send({action,kitchenStatus:'ready'})).status,409)
 member.role='employee'
 await edit('advance',1);await edit('advance',1)
 assert.equal(current().kitchenStatus,'ready')
 await edit('reopen',0)
 assert.equal((await send({kitchenStatus:'completed'})).status,409)
 await edit('advance',0)
 assert.equal((await send({kitchenStatus:'completed'})).status,200)
 assert.equal((await edit('reopen',0)).status,409)
 assert.equal(rows.get('cafe/transactions/sale.json').kitchenStatus,'completed')
 assert.equal(current().queueNumber,'Q7')
})
test('Kitchen rejects stale edits, invalid stations, invalid line IDs and unassigned staff',async()=>{
 const {member,current,edit,send}=fixture()
 member.locationIds=['east']
 assert.equal((await edit('split')).status,403)
 member.locationIds=['west']
 await edit('split')
 assert.equal((await edit('assign',0,'__proto__')).status,400)
 assert.equal((await edit('advance',-1)).status,400)
 assert.equal((await edit('advance',2)).status,400)
 await edit('assign',0,'grill')
 assert.equal((await send({kitchenEdit:{action:'advance',index:0,version:1,expected:'received'}})).status,409)
 assert.equal(current().kitchenWork.version,2)
 assert.equal(current().kitchenWork.lines[0].state,'received')
 current().paymentStatus='refunded'
 assert.equal((await edit('advance',0)).status,409)
})
test('Whole ticket updates remain compatible when stations are not in use',()=>{
 assert.equal(updateKitchen({kitchenStatus:'preparing'},{kitchenStatus:'completed'}).kitchenStatus,'completed')
})
