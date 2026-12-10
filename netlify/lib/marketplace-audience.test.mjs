import test from 'node:test';
import assert from 'node:assert/strict';
import {audienceWeek,audienceReport,linkedVisit} from './marketplace-audience.mjs';
function store(rows){
 return {get:async k=>rows[k],setJSON:async(k,v)=>{rows[k]??=v},list:async function*({prefix}){yield {blobs:Object.keys(rows).filter(k=>k.startsWith(prefix)).map(key=>({key}))}}};
}
test('weeks start Sunday at midnight in Puerto Rico, including across years',()=>{
 const sat=Date.parse('2027-01-03T03:59Z');
 assert.equal(audienceWeek(sat)[6],'2027-01-02');
 assert.equal(audienceWeek(sat+60000)[0],'2027-01-03');
 assert.equal(audienceWeek(sat+60000,true)[0],'2026-12-27');
});
test('counts only owned confirmed transactions, eligible social totals and owned promotions',async()=>{
 const day='2026-12-10',base='a/marketplace-audience/'+day+'/',site={siteId:'a',slug:'shop',catalog:[{id:'cut',name:'Cut'}]},promo='p-shop%2Fcut';
 const event={kind:'visits',source:'promotion',promotion:promo},transaction={siteId:'a',kind:'order',status:'confirmed',channel:'storefront',marketplaceOrigin:{promotion:promo},locationName:'Arecibo'};
 const db=store({'marketplace/organic/a/cut':{siteId:'a',itemId:'cut',title:'Cut'},[base+'visit']:event,['b/marketplace-audience/'+day+'/visit']:event,
  [base+'1']:{kind:'checkout',transactionId:'1'},[base+'2']:{kind:'checkout',transactionId:'2'},[base+'3']:{kind:'checkout',transactionId:'3'},
  'a/transactions/1.json':transaction,'a/transactions/2.json':{...transaction,status:'payment_pending'},'a/transactions/3.json':{...transaction,siteId:'b'}});
 const profile={status:'active',following:['shop'],favorites:['shop'],likedPromotions:[promo,'p-other'],audienceFollows:[{site:'a',day,saved:true,count:1}]};
 const report=await audienceReport(db,store({'marketplace/consumers/1':profile,'marketplace/consumers/2':{...profile,status:'minor_review'}}),site,false,Date.parse(day+'T12:00Z'));
 assert.deepEqual([report.followers,report.favorites,report.totals.visits,report.totals.gained,report.totals.orders],[1,1,1,1,1]);
 assert.equal(report.promotions.length,1);assert.equal(report.promotions[0].likes,1);assert.equal(report.locations[0].orders,1);
 assert.equal(await linkedVisit(db,'b','invalid'),null);
});
