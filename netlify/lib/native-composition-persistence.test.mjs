import test from 'node:test';
import assert from 'node:assert/strict';
import {writeSiteComposition,readSiteComposition,updateSiteComposition,publicSiteComposition,prepareCompositionForSave} from './native-composition-persistence.mjs';
import {sanitizeBuilderRequest} from './builder-request.mjs';

const base='northline-barber';
const design={templateSlug:base,style:'Modern',primary:'#123456',secondary:'#234567'};
const manifest=(baseTemplateSlug=base)=>({schemaVersion:1,revision:'native-sections-v1',baseTemplateSlug,selections:[
  {slot:'about',resourceId:'about-minimal-v1',sourceTemplateSlug:'balance-wellness'},
  {slot:'gallery',resourceId:'gallery-luxury-v1',sourceTemplateSlug:'isla-living'}
]});
const invalid=()=>({...manifest(),selections:[{slot:'about',resourceId:'about-minimal-v1',sourceTemplateSlug:'balance-wellness',html:'<script>alert(1)</script>'}]});
const order=composition=>({draftId:'fixture-composition-draft',orderData:{
  client:{name:'Fixture owner',email:'owner@example.invalid'},business:{name:'Fixture business',description:'Original text'},
  design:{...design,composition},features:{products:true,services:true,bookings:true},
  catalog:[{id:'original-product',name:'Original product',type:'product',price:12}],
  team:[],hours:{},payments:{methods:{inPerson:true},productPayment:'in_person'}
}});

test('canonical private save and public projection have only one authority',()=>{
 const input=manifest();input.selections.reverse();
 const saved=writeSiteComposition({...design,publishedComposition:{untrusted:true}},input);
 assert.deepEqual(saved,{...design,composition:manifest()});
 assert(Object.isFrozen(saved.composition));assert(Object.isFrozen(saved.composition.selections));
 assert.deepEqual(publicSiteComposition(saved),{...design,publishedComposition:manifest()});
 assert.deepEqual(publicSiteComposition({...design,publishedComposition:manifest()}),design);
 assert.deepEqual(readSiteComposition({...design,composition:invalid()}),design);
});
test('same base preserves, explicit null or empty resets, base change clears',()=>{
 const previous=writeSiteComposition(design,manifest());
 assert.deepEqual(updateSiteComposition({...previous,primary:'#000000'},{primary:'#000000'},previous),
  {...design,primary:'#000000',composition:manifest()});
 for(const composition of [null,{...manifest(),selections:[]}])assert.deepEqual(updateSiteComposition(previous,{composition},previous),design);
 const switched={...previous,templateSlug:'aura-beauty'};
 assert.deepEqual(updateSiteComposition(switched,{},previous),{...design,templateSlug:'aura-beauty'});
 assert.deepEqual(updateSiteComposition(switched,{composition:manifest('aura-beauty')},previous),{...design,templateSlug:'aura-beauty',composition:manifest('aura-beauty')});
 assert.throws(()=>updateSiteComposition(switched,{composition:manifest()},previous),{status:400});
});
test('canonical writer rejects invalid changes and safely drops historical corruption',()=>{
 const previous=writeSiteComposition(design,manifest());
 assert.throws(()=>prepareCompositionForSave({...design,composition:invalid()},previous),{status:400});
 assert.deepEqual(prepareCompositionForSave({...previous,templateSlug:'aura-beauty'},previous),{...design,templateSlug:'aura-beauty'});
 assert.throws(()=>prepareCompositionForSave({...previous,templateSlug:'aura-beauty',composition:invalid()},previous),{status:400});
 const corrupted={...design,composition:invalid()};
 assert.deepEqual(prepareCompositionForSave(corrupted,corrupted),design);
 assert.deepEqual(prepareCompositionForSave({...design,publishedComposition:manifest()}),design);
});
test('initial Builder order validates the composition without changing commerce or business facts',()=>{
 const baseline=sanitizeBuilderRequest(order(null));
 const composed=sanitizeBuilderRequest(order(manifest()));
 assert.deepEqual(composed.design.composition,manifest());
 const {composition,...baseDesign}=composed.design;
 assert.deepEqual({...composed,design:baseDesign},baseline);
 assert.equal(composed.business.description,'Original text');
 assert.equal(composed.catalog[0].price,12);
 assert.equal(composed.payments.methods.inPerson,true);
});
test('initial Builder order rejects invalid provenance and custom bases; ignores public-field injection',()=>{
 for(const bad of [invalid(),manifest('aura-beauty'),{...manifest(),revision:'unknown'}, {...manifest(),selections:[...manifest().selections,manifest().selections[0]]}])assert.throws(()=>sanitizeBuilderRequest(order(bad)),{status:400});
 const custom=order(manifest());custom.orderData.design.templateSlug='';
 assert.throws(()=>sanitizeBuilderRequest(custom),{status:400});
 const untrusted=order(null);untrusted.orderData.design.publishedComposition=manifest();
 const sanitized=sanitizeBuilderRequest(untrusted);
 assert.equal(sanitized.design.composition,undefined);assert.equal(sanitized.design.publishedComposition,undefined);
});
