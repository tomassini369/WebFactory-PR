import {admin} from '@netlify/identity';
import {clientOAuthStore} from '../lib/client-store.mjs';
import {authenticateToken} from '../lib/chatgpt-oauth.mjs';
import {serveMcp} from '../lib/chatgpt-mcp.mjs';
const maxRequestBytes = 100_000;

async function exceedsRequestLimit(request) {
  if (Number(request.headers.get('content-length')) > maxRequestBytes) return true;
  if (!request.body) return false;
  const reader = request.clone().body.getReader();
  let size = 0;
  try {
    while (size <= maxRequestBytes) {
      const {done, value} = await reader.read();
      if (done) return false;
      size += value.byteLength;
    }
    void reader.cancel().catch(() => {});
    return true;
  } finally {
    reader.releaseLock();
  }
}

export default async (req,context)=>{
 const origin=new URL(req.url).origin,headers={'Cache-Control':'no-store'};
 try{
  const grant=await authenticateToken(clientOAuthStore(),req.headers.get('authorization'),origin);
  if(req.method!=='POST')return new Response(null,{status:405,headers:{...headers,Allow:'POST'}});
  if(await exceedsRequestLimit(req))return Response.json({error:'Request too large.'},{status:413,headers});
  const user=await admin.getUser(grant.userId);
  const response=await serveMcp(req,grant,user,context);
  response.headers.set('Cache-Control','no-store');return response;
 }catch(e){const status=e.status||503;if(status===401)headers['WWW-Authenticate']=`Bearer resource_metadata="${origin}/.well-known/oauth-protected-resource/mcp"`;return Response.json({error:status<500?e.message:'Connection unavailable. Try again from WebFactory.'},{status,headers});}
};
export const config={path:'/mcp',rateLimit:{windowLimit:120,windowSize:60,aggregateBy:['ip']}};
