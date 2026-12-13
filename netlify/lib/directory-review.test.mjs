import assert from 'node:assert/strict';
import test from 'node:test';
import {reviewSiteFor,requireReviewRead} from './directory-review.mjs';
const env=new Map([['WEBFACTORY_REVIEW_USER_ID','demo-user'],['WEBFACTORY_REVIEW_DEMO_SITE_ID','demo-site']]);
test('review identity is opt-in and email alone cannot select the demo',()=>{
 const user={id:'demo-user',email:'demo@example.com'};
 assert.equal(reviewSiteFor(user,env),'demo-site');
 assert.equal(reviewSiteFor({...user,id:'another'},env),null);
 assert.equal(reviewSiteFor(user,new Map()),null);
 assert.throws(()=>reviewSiteFor({...user,roles:['admin']},env));
});
test('review grant cannot change tenant, gain write scope or use an owner capability',()=>{
 const grant={reviewOnly:true,siteId:'demo-site',scopes:['webfactory.read']};
 requireReviewRead(grant,'demo-site','demo-site','orders');
 for(const args of [[null,'demo-site','orders'],['demo-site','other','orders'],['demo-site','demo-site','orders',true],['demo-site','demo-site','orders',false,true]])assert.throws(()=>requireReviewRead(grant,...args));
 assert.throws(()=>requireReviewRead({...grant,scopes:[...grant.scopes,'webfactory.execute']},'demo-site','demo-site','orders'));
});
