import {builderDraftAssetStore} from '../lib/builder-assets.mjs'
import {cleanupExpiredBuilderAssets} from '../lib/builder-draft-expiry.mjs'
export default async (_req,context)=>{
 if(context.deploy?.context!=='production'||!context.deploy?.published)return
 await cleanupExpiredBuilderAssets(builderDraftAssetStore())
}
export const config={schedule:'@hourly'}
