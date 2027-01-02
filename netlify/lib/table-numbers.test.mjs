import test from 'node:test';
import assert from 'node:assert/strict';
import {PDFDocument} from 'pdf-lib';
import {goesToKitchen,normalizeTables,orderTable,tableCount,tableName,tablePath} from '../../shared/tables.mjs';
import {normalizeClientSection} from '../functions/client-admin.mjs';
import {createTableCodesHandler} from '../functions/client-table-codes.mjs';
import {publicClientSite} from './client-store.mjs';
import {employeeSiteView} from './commercial-access.mjs';
import {kioskCheckoutPayload} from './kiosk.mjs';
import {createReceiptRecord} from './webfactory-v3-domain.mjs';
import {renderCommerceEmail} from './commerce-email-template.mjs';
import {renderTableCodes} from './table-qr-pdf.mjs';

const site={siteId:'s',slug:'s',status:'active',revision:1,business:{name:'QA'},features:{},employees:[],catalog:[{id:'soda',type:'product',name:'Soda',price:2,active:true}],taxConfig:{enabled:false},settings:{tables:{enabled:true,count:8}},paymentRules:{productPayment:'in_person',methods:{inPerson:true}}};
const off={...site,settings:{tables:{enabled:false,count:8}}};
const status=(code,run)=>assert.throws(run,error=>error.status===code);

test('only a table the business has can be chosen',()=>{
 for(const empty of [undefined,null,'',0])assert.equal(orderTable(site,empty),undefined);
 assert.equal(orderTable(site,8),8);
 for(const wrong of [9,-1,1.5,'3',{},[3],true,NaN])status(409,()=>orderTable(site,wrong));
 status(409,()=>orderTable(off,1));assert.equal(tableCount(off),0);assert.equal(tableCount({}),0);
 assert.equal(tableName(5,'es'),'Mesa 5');assert.equal(tableName(undefined,'es'),'');assert.equal(tablePath('a b',5,'x&y'),'/sites/a%20b?mesa=5&sucursal=x%26y');
 assert.equal(goesToKitchen(false,{tableNumber:2}),true);assert.equal(goesToKitchen(false,{}),false);assert.equal(goesToKitchen(true,{}),true);
});
test('settings save a whole number of tables and other changes keep it',()=>{
 const save=(value,from=site)=>normalizeClientSection(from,'settings',value,{id:'u'},{role:'owner'});
 assert.deepEqual(save({tables:{enabled:true,count:12,extra:1}}).tables,{enabled:true,count:12});assert.deepEqual(save({locale:'es'}).tables,{enabled:true,count:8});
 for(const wrong of [null,{},{enabled:true,count:0},{enabled:true,count:201},{enabled:true,count:2.5},{enabled:'yes',count:2}])status(400,()=>normalizeTables(wrong));
});
test('the page, staff and kiosk know the tables only while the service is on',()=>{
 assert.deepEqual(publicClientSite(site).settings.tables,{enabled:true,count:8});assert.equal(publicClientSite(off).settings.tables,undefined);
 const staff=permissions=>employeeSiteView(site,{role:'staff',permissions}).settings.tables;assert.deepEqual(staff({pos:true}),{enabled:true,count:8});assert.equal(staff({}),undefined);
 const ask=(tableNumber,at=site)=>kioskCheckoutPayload(at,{locationId:''},{items:[{id:'soda',quantity:1}],customer:{name:'QA',email:'qa@example.invalid'},paymentProvider:'in_person',lang:'es',tableNumber});
 assert.equal(ask(3).tableNumber,3);assert.equal('tableNumber' in ask(undefined),false);status(409,()=>ask(9));status(409,()=>ask(3,off));
});
test('the receipt and the emails name the table',()=>{
 const record={siteId:'s',transactionId:'t',items:[],amountTotal:200,paymentStatus:'paid',customer:{name:'QA',email:'qa@example.invalid'},language:'es'};
 assert.equal(createReceiptRecord({siteId:'s',transaction:{...record,tableNumber:4}}).tableNumber,4);assert.equal('tableNumber' in createReceiptRecord({siteId:'s',transaction:record}),false);
 for(const options of [{},{audience:'business'},{receipt:true}]){assert.match(renderCommerceEmail(site,{...record,tableNumber:4},options).text,/Mesa: 4/);assert.doesNotMatch(renderCommerceEmail(site,record,options).text,/Mesa/)}
});
test('the QR sheet has every table, and only whoever manages settings can get it',async()=>{
 const pages=async count=>(await PDFDocument.load(await renderTableCodes({origin:'https://example.invalid',slug:'s',name:'Café Ñandú 🍽',count}))).getPageCount();
 assert.deepEqual([await pages(1),await pages(6),await pages(7),await pages(200)],[1,1,2,34]);
 const asked=[],branches={...site,business:{name:'QA',locations:[{id:'a',name:'Norte'},{id:'b',name:'Sur'},{id:'c',name:'Vieja',active:false}]}};let current=branches;
 const handler=createTableCodesHandler({authorize:async(id,capability)=>{asked.push([id,capability]);return {site:current}},render:async input=>{asked.push([input.location?.id,input.count,input.lang]);return new Uint8Array([1])}});
 const get=(query,method='GET')=>handler(new Request('https://example.invalid/.netlify/functions/client-table-codes?siteId=s'+query,{method}));
 const done=await get('&locationId=b&lang=en');assert.equal(done.status,200);assert.equal(done.headers.get('content-type'),'application/pdf');assert.match(done.headers.get('cache-control'),/no-store/);assert.deepEqual(asked,[['s','settings'],['b',8,'en']]);
 assert.equal((await get('')).status,400);assert.equal((await get('&locationId=c')).status,400);assert.equal((await get('','POST')).status,405);current=site;assert.equal((await get('')).status,200);current=off;assert.equal((await get('')).status,409);
 assert.equal((await createTableCodesHandler({authorize:async()=>{throw Object.assign(new Error('No'),{status:403})}})(new Request('https://example.invalid/?siteId=s'))).status,403);
});
