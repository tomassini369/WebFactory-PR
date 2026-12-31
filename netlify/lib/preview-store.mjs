import {getDeployStore,getStore} from '@netlify/blobs';
import {previewReview} from './preview-review.mjs';
const strong={consistency:'strong'};
const reviewNumber=/^[1-9]\d{0,8}$/;
/** Businesses, accounts and orders of one pull request's preview. They outlive each
 *  update of that preview and never share a name with a production store. */
export function previewStore(name,review=previewReview,{open=getStore,openDeploy=getDeployStore}={}){
 return reviewNumber.test(review)?open(`webfactory-preview-${review}-${name}`,strong):openDeploy(name,strong);
}
/** The build and the functions of a preview must open the same stores. */
export const buildReview=env=>env.CONTEXT==='deploy-preview'&&reviewNumber.test(env.REVIEW_ID||'')?env.REVIEW_ID:'';
export const buildPreviewStore=name=>previewStore(name,buildReview(process.env));
