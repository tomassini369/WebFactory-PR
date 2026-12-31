import {getDeployStore,getStore} from '@netlify/blobs';
import {previewReview} from './preview-review.mjs';
const strong={consistency:'strong'};
const reviewNumber=/^[1-9]\d{0,8}$/;
/** Businesses, accounts and orders of one pull request's preview. They outlive each
 *  update of that preview and never share a name with a production store. */
export function previewStore(name,review=previewReview,{open=getStore,openDeploy=getDeployStore}={}){
 return reviewNumber.test(review)?open(`webfactory-preview-${review}-${name}`,strong):openDeploy(name,strong);
}
export const buildReview=env=>env.CONTEXT==='deploy-preview'&&reviewNumber.test(env.REVIEW_ID||'')?env.REVIEW_ID:'';

/** A build may only write to its own deploy. The first update copies the sample business
 *  it prepared there; later ones find it, with everything done since, and copy nothing. */
export async function keepPreviewSample({review=previewReview,open=name=>previewStore(name,review),openDeploy=name=>getDeployStore(name,strong)}={}){
 if(!reviewNumber.test(review))return {copied:false};
 const sample=openDeploy('webfactory-client-sites'),{blobs}=await sample.list({prefix:'sites/'});
 const records=blobs.map(({key})=>key),kept=open('webfactory-client-sites');
 if(!records.length)return {copied:false};
 for(const key of records)if(await kept.getMetadata(key))return {copied:false};
 // The business record goes last: until it exists, another attempt completes the copy.
 for(const name of ['webfactory-client-assets','webfactory-client-commerce','webfactory-client-sites']){
  const from=openDeploy(name),to=open(name),keys=(await from.list()).blobs.map(({key})=>key);
  keys.sort((a,b)=>Number(records.includes(a))-Number(records.includes(b)));
  for(const key of keys){
   const row=await from.getWithMetadata(key,{type:'arrayBuffer'});
   if(row)await to.set(key,row.data,{metadata:row.metadata,onlyIfNew:true});
  }
 }
 return {copied:true};
}
