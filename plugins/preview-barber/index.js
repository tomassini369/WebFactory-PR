import {writeFile} from 'node:fs/promises';
import {buildReview} from '../../netlify/lib/preview-store.mjs';
import {seedMarketplacePreviewPush} from '../../scripts/seed-marketplace-preview-push.mjs';
import {seedMarketplacePreview} from '../../scripts/seed-marketplace-preview.mjs';
import {runPreviewBarberBuild} from '../../scripts/seed-preview-barber.mjs';

// Before the functions are bundled: they cannot read the pull request number at run time.
export const onPreBuild=()=>writeFile(new URL('../../netlify/lib/preview-review.mjs',import.meta.url),`export const previewReview='${buildReview(process.env)}';\n`);
// Netlify provides the Blobs context to plugin processes.
export const onPostBuild=async()=>{await runPreviewBarberBuild();await seedMarketplacePreview();await seedMarketplacePreviewPush();};
// Once the preview answers, it moves the sample into its lasting stores.
export const onSuccess=async()=>{
 if(!buildReview(process.env)||!process.env.DEPLOY_URL)return;
 for(let attempt=0;attempt<4;attempt++){
  try{
   const response=await fetch(new URL('/.netlify/functions/preview-continuity',process.env.DEPLOY_URL),{method:'POST',signal:AbortSignal.timeout(20000)});
   console.log('Preview continuity:',response.status,await response.text());
   if(response.ok)return;
  }catch(error){console.log('Preview continuity:',error.message)}
  await new Promise(resolve=>setTimeout(resolve,3000));
 }
};
