import {templateImportStore} from '../lib/template-import-store.mjs';
import {cleanupExpiredProjectUploads} from '../lib/template-project-upload.mjs';
export default async (_req,context)=>{
 if(context.deploy?.context!=='production'||!context.deploy?.published)return;
 await cleanupExpiredProjectUploads(templateImportStore());
};
export const config={schedule:'@hourly'};
