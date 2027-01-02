import test from 'node:test';
import assert from 'node:assert/strict';
import {cleanModifiers,lineKey,modifierGroups,modifiersValid,pricedLine} from '../../shared/modifiers.mjs';
import {setProductOptions} from '../../shared/variants.mjs';
import {normalizeClientSection} from '../functions/client-admin.mjs';
import {estimatePosTotals,posLineLimit,posSoldOut} from '../../src/pos-domain.ts';
import {catalogPatch} from './chatgpt-merchant.mjs';
import {publicClientSite} from './client-store.mjs';
import {employeeSiteView} from './commercial-access.mjs';
import {displayDraft} from './customer-display.mjs';
import {inventoryFingerprint,inventoryLines} from './inventory-availability.mjs';
import {kioskCheckoutPayload} from './kiosk.mjs';
import {siteRoleCapabilities} from './client-auth.mjs';
import {createPracticeRuntime} from '../../src/training/practice-runtime.mjs';

const extras=[
 {id:'side',nameEs:'Acompañante',nameEn:'Side',min:1,max:1,options:[{id:'rice',nameEs:'Arroz',nameEn:'Rice',price:0},{id:'mofongo',nameEs:'Mofongo',nameEn:'Mofongo',price:3}]},
 {id:'add',nameEs:'Extras',nameEn:'Extras',min:0,max:2,options:[{id:'cheese',nameEs:'Queso',nameEn:'Cheese',price:1.5},{id:'no-onion',nameEs:'Sin cebolla',nameEn:'No onion',price:0},{id:'egg',nameEs:'Huevo',nameEn:'Egg',price:1}]}];
const plate={id:'plate',type:'product',name:'Steak',nameEn:'Steak',nameEs:'Bistec',description:'',price:12.1,active:true,inventory:5,trackInventory:true,taxable:true,modifiers:extras};
const soda={id:'soda',type:'product',name:'Soda',nameEn:'Soda',nameEs:'Refresco',description:'',price:2,active:true,inventory:null};
const save=(rows,site={catalog:[]})=>normalizeClientSection(site,'catalog',rows,{id:'u'},{role:'owner'});
const status=(code,run)=>assert.throws(run,error=>error.status===code);

test('the server names and prices each choice from the catalog, never from the request',()=>{
 assert.deepEqual(pricedLine(plate,{modifiers:['cheese','mofongo'],price:1,unitAmount:1},'es'),{name:'Bistec (Mofongo, Queso)',unitAmount:1660,baseName:'Bistec',modifiers:[{id:'mofongo',name:'Mofongo',unitAmount:300},{id:'cheese',name:'Queso',unitAmount:150}]});
 assert.deepEqual(pricedLine(soda,{}),{name:'Soda',unitAmount:200});
 status(400,()=>pricedLine(plate,{}));status(400,()=>pricedLine(plate,{modifiers:'rice'}));status(400,()=>pricedLine(plate,{modifiers:[{id:'rice'}]}));
 status(409,()=>pricedLine(plate,{modifiers:['rice','mofongo']}));status(409,()=>pricedLine(plate,{modifiers:['rice','rice']}));
 status(409,()=>pricedLine(plate,{modifiers:['rice','cheese','no-onion','egg']}));status(409,()=>pricedLine(plate,{modifiers:['rice','gone']}));status(409,()=>pricedLine(soda,{modifiers:['cheese']}));
});
test('an unavailable option is not offered and never blocks a sale',()=>{
 const item={...plate,modifiers:[{...extras[0],options:extras[0].options.map(option=>({...option,active:false}))},{...extras[1],min:2,options:extras[1].options.map((option,index)=>({...option,active:index<1}))}]};
 assert.deepEqual(modifierGroups(item).map(group=>[group.id,group.min,group.max]),[['add',1,1]]);assert(modifiersValid(item,['cheese']));assert(!modifiersValid(item,['cheese','rice']));
 assert.deepEqual(modifierGroups({...plate,requiresAppointment:true}),[]);
});
test('saving keeps valid extras and rejects the rest',()=>{
 const [saved]=save([{...plate,modifiers:[{...extras[0],nameEs:' <b>Acompañante ',hidden:1},extras[1]]}]);
 assert.equal(saved.modifiers[0].nameEs,'b Acompañante');assert.equal(saved.modifiers[0].hidden,undefined);assert.deepEqual(saved.modifiers[1],extras[1]);
 assert.equal(save([{...plate,modifiers:[]}],{catalog:[saved]})[0].modifiers,undefined);
 for(const change of [{min:3},{max:-1},{min:2,max:1},{options:[]},{nameEs:'',nameEn:''},{id:'side'},{options:[{id:'x',nameEs:'x',price:-1}]},{options:[{id:'x',nameEs:'x',price:'a'}]},{options:[{id:'x',nameEs:'',price:1}]},{options:[{id:'rice',nameEs:'x',price:1}]},{options:Array.from({length:21},(_,n)=>({id:'n'+n,nameEs:'n',price:0}))}])
  status(400,()=>save([{...plate,modifiers:[extras[0],{...extras[1],...change}]}]));
 status(400,()=>cleanModifiers({...plate,modifiers:Array.from({length:11},()=>extras[0])}));status(400,()=>cleanModifiers({...plate,modifiers:{}}));
});
test('every size of a product keeps its extras, and an assistant price change does not remove them',()=>{
 const rows=save(setProductOptions([plate],'plate',[{name:'Size',values:['S','L']}],()=>'large'));assert.deepEqual(rows.map(row=>row.modifiers.length),[2,2]);
 const site={siteId:'s',revision:1,catalog:rows};
 assert.deepEqual(catalogPatch(site,{revision:1,changes:[{itemId:'large',fields:{price:15}}]},{id:'u'},{role:'owner'}).catalog.map(row=>[row.price,row.modifiers.length]),[[12.1,2],[15,2]]);
 assert.deepEqual(publicClientSite({...site,slug:'s',status:'active',business:{},features:{},employees:[]}).catalog[0].modifiers,extras);
 assert.equal(employeeSiteView({...site,business:{}},{role:'staff',permissions:{pos:true}}).catalog[0].modifiers.length,2);
});
test('one stock for the same plate with different extras',()=>{
 const items=[{id:'plate',quantity:2,modifiers:['rice']},{id:'soda',quantity:1},{id:'plate',quantity:1,modifiers:[{id:'mofongo',name:'Mofongo',unitAmount:300}]}];
 assert.deepEqual(inventoryLines(items),[{id:'plate',quantity:3},{id:'soda',quantity:1}]);assert.equal(inventoryFingerprint(items),inventoryFingerprint([{id:'soda',quantity:1},{id:'plate',quantity:3}]));
 assert.throws(()=>inventoryLines([items[0],{...items[0],quantity:1}]));assert.equal(lineKey({id:'a',modifiers:['y','x']}),lineKey({id:'a',modifiers:['x','y']}));
 const cart=[{id:'plate',quantity:3,modifiers:['rice']},{id:'plate',quantity:1,modifiers:['mofongo']}];
 assert.equal(posLineLimit(plate,cart,cart[0]),4);assert.equal(posLineLimit(plate,cart,cart[1]),2);assert(!posSoldOut(plate,cart));assert(posSoldOut({...plate,inventory:4},cart));
 const totals=estimatePosTotals([plate],cart,0,0,{enabled:false});assert.equal(totals.subtotal,3*1210+1510);assert(!totals.invalid);
 assert(estimatePosTotals([{...plate,inventory:3}],cart,0,0).invalid);assert(estimatePosTotals([plate],[{id:'plate',quantity:1}],0,0).invalid,'A required choice is missing');
});
test('the kiosk, the customer screen and practice accept two versions of one plate',async()=>{
 const items=[{id:'plate',quantity:1,modifiers:['rice']},{id:'plate',quantity:1,modifiers:['mofongo','cheese']}],site={siteId:'s',catalog:[plate],business:{},taxConfig:{enabled:false},paymentRules:{productPayment:'in_person',methods:{inPerson:true}}};
 const draft=displayDraft(site,{role:'owner'},{items});assert.deepEqual(draft.items.map(item=>[item.nameEs,item.unitAmount]),[['Bistec (Arroz)',1210],['Bistec (Mofongo, Queso)',1660]]);
 assert.throws(()=>displayDraft(site,{role:'owner'},{items:[items[0],items[0]]}));
 const ask=extra=>kioskCheckoutPayload(site,{locationId:''},{items,customer:{name:'QA',email:'qa@example.invalid'},paymentProvider:'in_person',lang:'es',...extra});
 assert.deepEqual(ask({}).items,[items[0],{...items[1],modifiers:['mofongo','cheese']}]);
 assert.throws(()=>ask({items:[{id:'plate',quantity:1}]}));assert.throws(()=>ask({items:items.map(line=>({...line,quantity:3}))}),/inventory|existencias|disponible|stock/i);
 const practice=createPracticeRuntime({role:'owner',capabilities:siteRoleCapabilities('owner'),operations:{cashierEnabled:true,displayEnabled:true}});practice.site.catalog.push(structuredClone(plate));
 const sold=await practice.fetch('/.netlify/functions/client-pos-sale-idempotent',{method:'POST',body:JSON.stringify({siteId:practice.siteId,saleAttemptId:'practice-extras-1',paymentMethod:'cash',items,discountCents:0,tipCents:0})});
 assert.equal(sold.status,200);assert.equal(practice.snapshot().receipts[0].subtotal,1210+1660);
});
