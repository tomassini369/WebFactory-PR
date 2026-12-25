import {assertSameOrigin,requirePlatformAdmin} from '../lib/client-auth.mjs';
import {templateImportStore} from '../lib/template-import-store.mjs';
import {processProjectUpload} from '../lib/template-project-upload.mjs';
export default async req=>{
 if(req.method!=='POST')return;
 assertSameOrigin(req);const actor=await requirePlatformAdmin();
 if(typeof actor?.id!=='string'||!actor.id)return;
 const id=new URL(req.url).searchParams.get('id');
 await processProjectUpload(templateImportStore(),actor,id);
};
export const config={rateLimit:{windowLimit:12,windowSize:60,aggregateBy:['ip']}};
