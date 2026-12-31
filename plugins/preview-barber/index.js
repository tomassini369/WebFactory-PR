import {writeFile} from 'node:fs/promises';
import {buildReview} from '../../netlify/lib/preview-store.mjs';
import {seedMarketplacePreviewPush} from '../../scripts/seed-marketplace-preview-push.mjs';
import {seedMarketplacePreview} from '../../scripts/seed-marketplace-preview.mjs';
import {runPreviewBarberBuild} from '../../scripts/seed-preview-barber.mjs';

// Before the functions are bundled: they cannot read the pull request number at run time.
export const onPreBuild=()=>writeFile(new URL('../../netlify/lib/preview-review.mjs',import.meta.url),`export const previewReview='${buildReview(process.env)}';\n`);
// Netlify provides the Blobs context to plugin processes.
export const onPostBuild=async()=>{await runPreviewBarberBuild();await seedMarketplacePreview();await seedMarketplacePreviewPush();};
