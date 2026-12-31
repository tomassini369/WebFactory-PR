import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {buildReview,previewStore} from './preview-store.mjs';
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
