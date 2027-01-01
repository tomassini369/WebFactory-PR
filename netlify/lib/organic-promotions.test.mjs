import test from 'node:test';
import assert from 'node:assert/strict';
import {publicPromotion,validatePromotion} from './organic-promotions.mjs';
const site={siteId:'salon',slug:'salon',status:'active',servicePlan:{billingModel:'complimentary'},business:{name:'Salon'},features:{services:true},catalog:[{id:'cut',name:'Cut',type:'service',active:true,price:20}]};
const input={itemId:'cut',title:'Evening cut',terms:'By appointment',start:100,end:200,price:1};
test('only eligible, current offers use current public catalog prices',()=>{
 const offer=validatePromotion(site,input,90);
 assert.equal(offer.price,20);
 for(const now of [99,200]) assert.equal(publicPromotion(site,offer,now),null);
 assert.equal(publicPromotion(site,offer,100).itemId,'cut');
 assert.equal(publicPromotion(site,offer,100).start,offer.start);
 assert.equal(publicPromotion({...site,siteId:'other'},offer,110),null);
 assert.equal(publicPromotion({...site,status:'suspended'},offer,110),null);
 assert.equal(publicPromotion({...site,catalog:[]},offer,110),null);
 assert.equal(publicPromotion({...site,catalog:[{...site.catalog[0],price:25}]},offer,110),null);
 assert.equal(publicPromotion(site,{...offer,withdrawn:true},110),null);
 assert.equal(validatePromotion(site,{...input,end:80},90),null);
});

import {serviceFields,serviceCoverageLabel} from '../../shared/service-mode.mjs'
test('online offers show their actual scope and retain municipality matches without a storefront',()=>{
 const offer=validatePromotion(site,input,90)
 for(const internationalService of [false,true]){
  const fields=serviceFields({serviceMode:'online',internationalService})
  const current=publicPromotion({...site,business:{...site.business,...fields,address:'PRIVATE ADDRESS'}},offer,110)
  assert.equal(current.serviceMunicipalities.length,78)
  assert.equal(current.municipalities.length,0)
  assert(!JSON.stringify(current).includes('PRIVATE ADDRESS'))
  assert.equal(serviceCoverageLabel(current,true),'Online · '+(internationalService?'Internacional':'Todo Puerto Rico'))
  assert.equal(serviceCoverageLabel(current,false),'Online · '+(internationalService?'Worldwide':'All Puerto Rico'))
 }
})
test('compact cards keep full home visit coverage available on detail',()=>{
 const area=serviceFields({serviceMode:'hybrid',serviceMunicipalities:['Ponce','San Juan','Caguas','Guaynabo']})
 assert.equal(serviceCoverageLabel(area,true,true),'A domicilio · Ponce, San Juan y 2 más')
 assert.equal(serviceCoverageLabel(area,false),'Home visits · Ponce, San Juan, Caguas, Guaynabo')
})
