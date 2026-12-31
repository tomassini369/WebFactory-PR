import {keepPreviewSample} from '../lib/preview-store.mjs';

// Takes no input and only fills an empty preview, so repeating it changes nothing.
export function createPreviewContinuityHandler(keep=keepPreviewSample){
 return async req=>{
  if(globalThis.Netlify?.context?.deploy?.context!=='deploy-preview')return new Response(null,{status:404});
  if(req.method!=='POST')return new Response(null,{status:405,headers:{Allow:'POST'}});
  try{return Response.json({ok:true,...await keep()},{headers:{'Cache-Control':'no-store'}})}
  catch(error){console.error('preview-continuity',error?.name);return Response.json({ok:false},{status:503})}
 };
}
export default createPreviewContinuityHandler();
export const config={rateLimit:{windowLimit:10,windowSize:60,aggregateBy:['ip']}};
