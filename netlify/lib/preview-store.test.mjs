import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildReview,keepPreviewSample,previewStore} from './preview-store.mjs';
import {createPreviewContinuityHandler} from '../functions/preview-continuity.mjs';
import {previewReview} from './preview-review.mjs';
const stores={open:name=>'site:'+name,openDeploy:name=>'deploy:'+name};
test('a pull request keeps its data between updates, apart from production and other reviews',()=>{
 assert.equal(previewStore('webfactory-client-sites','181',stores),'site:webfactory-preview-181-webfactory-client-sites');
 assert.notEqual(previewStore('webfactory-client-sites','182',stores),previewStore('webfactory-client-sites','181',stores));
 for(const review of ['','0','../x','181-x',undefined])assert.equal(previewStore('webfactory-client-sites',review,stores),'deploy:webfactory-client-sites');
 for(const name of ['sites','assets','commerce','events','backups','oauth'])assert(('webfactory-preview-999999999-webfactory-client-'+name).length<=64);
});
test('only a deploy preview build names a review, and the repository never does',async()=>{
 assert.equal(buildReview({CONTEXT:'deploy-preview',REVIEW_ID:'181'}),'181');
 for(const env of [{CONTEXT:'production',REVIEW_ID:'181'},{CONTEXT:'branch-deploy',REVIEW_ID:'181'},{CONTEXT:'deploy-preview'},{CONTEXT:'deploy-preview',REVIEW_ID:"1';x"}])assert.equal(buildReview(env),'');
 assert.equal(previewReview,'');
 assert.match(await readFile(new URL('../../plugins/preview-barber/index.js',import.meta.url),'utf8'),/export const onPreBuild/);
});
test('the sample business is copied once and never replaces what the owner did later',async()=>{
 const memory=()=>{
  const stores=new Map();
  return name=>{
   if(!stores.has(name)){
    const rows=new Map();
    stores.set(name,{rows,list:async({prefix=''}={})=>({blobs:[...rows.keys()].filter(k=>k.startsWith(prefix)).map(key=>({key}))}),
     getMetadata:async key=>rows.has(key)?{metadata:rows.get(key).metadata}:null,getWithMetadata:async key=>rows.get(key)??null,
     get:async key=>rows.get(key)?.data??null,set:async(key,data,{metadata,onlyIfNew}={})=>{if(!(onlyIfNew&&rows.has(key)))rows.set(key,{data,metadata})}});
   }
   return stores.get(name);
  };
 };
 const deploy=()=>{const open=memory();open('webfactory-client-sites').set('sites/shop.json','sample');open('webfactory-client-sites').set('slugs/shop.json','slug');open('webfactory-client-assets').set('photo','bytes',{metadata:{contentType:'image/webp'}});open('webfactory-client-commerce').set('shop/config.json','config');return open};
 const open=memory(),sites=open('webfactory-client-sites');
 assert.deepEqual(await keepPreviewSample({review:'',open,openDeploy:deploy()}),{lasting:false,copied:false});assert.equal(sites.rows.size,0);
 const first=await keepPreviewSample({review:'181',open,openDeploy:deploy()});assert.equal(first.copied,true);assert(first.since);
 assert.deepEqual([...sites.rows.keys()],['slugs/shop.json','sites/shop.json']);
 assert.equal(open('webfactory-client-assets').rows.get('photo').metadata.contentType,'image/webp');
 await sites.set('sites/shop.json','edited');await sites.set('marketplace/consumers/a.json','account');open('webfactory-client-assets').rows.delete('photo');
 assert.deepEqual(await keepPreviewSample({review:'181',open,openDeploy:deploy()}),{...first,copied:false});
 assert.equal(sites.rows.get('sites/shop.json').data,'edited');assert(sites.rows.has('marketplace/consumers/a.json'));
 assert.equal(open('webfactory-client-assets').rows.size,0,'What the owner removed stays removed');
});
test('continuity answers only in a deploy preview',async t=>{
 const previous=globalThis.Netlify;t.after(()=>{globalThis.Netlify=previous});
 const handler=createPreviewContinuityHandler(async()=>({copied:true})),call=(context,method='POST')=>{globalThis.Netlify={context:{deploy:{context}}};return handler(new Request('https://example.invalid/',{method})).then(r=>r.status)};
 assert.equal(await call('production'),404);assert.equal(await call('deploy-preview','GET'),405);assert.equal(await call('deploy-preview'),200);
});
