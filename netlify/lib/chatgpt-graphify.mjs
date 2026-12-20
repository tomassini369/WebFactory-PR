import {oauthError} from './chatgpt-oauth.mjs';

// One budget for the entire handshake and read. A sleeping Render instance
// can take longer than the old 25s budget just to accept initialize.
const DEFAULT_TIMEOUT_MS=42000;
const MIN_TIMEOUT_MS=5000;
const MAX_TIMEOUT_MS=45000;
const MAX_REMOTE_BODY=60000;
const PLATFORM_TOKEN_MAX=1600;
const TENANT_TOKEN_MAX=1000;
const DEFAULT_GRAPHIFY_MCP_URL='https://webfactory-graphify-prod.onrender.com/mcp';

function env(name){
 return String(globalThis.Netlify?.env?.get?.(name)??process.env?.[name]??'').trim();
}

export function graphifyRequestTimeoutMs(){
 const configured=Number(env('GRAPHIFY_MCP_TIMEOUT_MS'));
 if(!Number.isFinite(configured)||configured<=0)return DEFAULT_TIMEOUT_MS;
 return Math.max(MIN_TIMEOUT_MS,Math.min(MAX_TIMEOUT_MS,Math.round(configured)));
}

function endpointConfig(){
 const raw=env('GRAPHIFY_MCP_URL')||DEFAULT_GRAPHIFY_MCP_URL;
 if(!raw)return null;
 let url;
 try{url=new URL(raw);}catch{return null;}
 const local=['localhost','127.0.0.1','::1'].includes(url.hostname);
 if(url.protocol!=='https:'&&!local)return null;
 if(url.username||url.password||url.search||url.hash)return null;
 return {url:url.toString()};
}

export function graphifyAvailable({platform=false}={}){
 const base=endpointConfig();
 if(!base)return false;
 if(platform)return true;
 return env('GRAPHIFY_TENANT_CONTEXT_ENABLED')==='true'&&Boolean(env('GRAPHIFY_TENANT_PROJECT_ROOT'));
}

function safeSiteId(siteId){
 const value=String(siteId||'');
 if(!/^[A-Za-z0-9][A-Za-z0-9._-]{0,119}$/.test(value))throw oauthError('Graph context unavailable for this business.',400);
 return value;
}

export function graphifyProjectPath({platform=false,siteId}={}){
 if(platform)return env('GRAPHIFY_PLATFORM_PROJECT_PATH')||undefined;
 const root=env('GRAPHIFY_TENANT_PROJECT_ROOT').replace(/[\\/]+$/,'');
 if(!root)throw oauthError('Tenant graph context is not configured.',503);
 return root+'/'+safeSiteId(siteId);
}

export function shouldUseGraphify(question){
 const q=String(question||'').trim().toLowerCase();
 if(q.length<18)return false;
 const complex=[
  'why ','impact','depend','relation','architecture','flow','conflict','diagnos','troubleshoot','affected',
  'interact','analy','review how','trace','por qué','porque falla','impacto','depende','relación','arquitectura',
  'flujo','conflicto','diagnóst','diagnost','afecta','interact','analiza','analice','revisa cómo','rastre'
 ];
 if(complex.some(term=>q.includes(term)))return true;
 const systemTerms=['booking','calendar','oauth','stripe','inventory','employee','builder','template','portal','payment','email','mcp','tenant','reserva','calendario','inventario','empleado','pago','correo'];
 return systemTerms.filter(term=>q.includes(term)).length>=2;
}

const TRANSIENT_GRAPHIFY_STATUS=new Set([502,503,504]);
const RETRY_DELAYS_MS=[750,1500,2500,4000,5000];

const sleep=ms=>new Promise(resolve=>setTimeout(resolve,ms));

async function postMcp(config,body,sessionId,authorization,deadline,{allowEmpty=false}={}){
 if(!/^Bearer [^\s]+$/.test(String(authorization||'')))throw oauthError('Graph context authorization is unavailable.',401);


 let attempt=0;
 let lastError=null;

 while(Date.now()<deadline){
  const remaining=Math.max(1,deadline-Date.now());
  const controller=new AbortController();
  const perAttemptTimeout=Math.min(body.method==='initialize'?32000:8000,remaining);
  const timer=setTimeout(()=>controller.abort(),perAttemptTimeout);

  try{
   const headers={
    'Content-Type':'application/json',
    'Accept':'application/json, text/event-stream',
    'Authorization':authorization
   };
   if(sessionId)headers['mcp-session-id']=sessionId;

   const response=await fetch(config.url,{method:'POST',headers,body:JSON.stringify(body),signal:controller.signal});
   const text=await response.text();

   if(!response.ok){
    if(TRANSIENT_GRAPHIFY_STATUS.has(response.status)){
     lastError=oauthError('Graph context service is unavailable.',502);
    }else{
     // Do not resend a rejected grant or a malformed request.
     throw oauthError('Graph context service rejected the request.',502);
    }
   }else{
    if(text.length>MAX_REMOTE_BODY)throw oauthError('Graph context response exceeded the safe limit.',502);
    if(!text){
     if(allowEmpty)return {response,payload:null};
     throw oauthError('Graph context returned an empty response.',502);
    }
    let payload;
    try{payload=JSON.parse(text);}catch{throw oauthError('Graph context returned an invalid response.',502);}
    if(payload?.error)throw oauthError('Graph context service rejected the request.',502);
    return {response,payload};
   }
  }catch(error){
   // HTTP 502/503/504 are handled above. Locally generated 502s (including
   // invalid payloads and denied requests) are terminal, not network failures.
   if(error?.status)throw error;
   if(error?.name==='AbortError')lastError=oauthError('Graph context service timed out.',504);
   else lastError=oauthError('Graph context service is unavailable.',502);
  }finally{
   clearTimeout(timer);
  }

  const remainingAfter=deadline-Date.now();
  if(remainingAfter<=500)break;
  const delay=Math.min(RETRY_DELAYS_MS[Math.min(attempt,RETRY_DELAYS_MS.length-1)],Math.max(0,remainingAfter-250));
  attempt+=1;
  if(delay>0)await sleep(delay);
 }

 const failure=lastError||oauthError('Graph context service timed out.',504);
 throw Object.assign(failure,{code:'GRAPH_TEMPORARILY_UNAVAILABLE'});
}

export async function queryGraphContext({question,mode='bfs',depth=2,tokenBudget,platform=false,siteId,authorization}={}){
 const config=endpointConfig();
 if(!config)throw oauthError('Graph context is not configured.',503);
 const normalized=String(question||'').trim();
 if(!normalized)throw oauthError('A graph context question is required.',400);
 if(normalized.length>800)throw oauthError('Graph context question is too long.',400);
 if(!shouldUseGraphify(normalized)){
  return {used:false,reason:'direct_tools_preferred',message:'Use WebFactory direct read/write tools for this simple request. Graph context was intentionally skipped to reduce unnecessary work.'};
 }
 const max=platform?PLATFORM_TOKEN_MAX:TENANT_TOKEN_MAX;
 const budget=Math.max(200,Math.min(max,Number(tokenBudget)||Math.min(max,platform?1200:800)));
 const graphDepth=Math.max(1,Math.min(4,Number(depth)||2));
 const graphMode=mode==='dfs'?'dfs':'bfs';
 const projectPath=graphifyProjectPath({platform,siteId});

 const deadline=Date.now()+graphifyRequestTimeoutMs();
 const init=await postMcp(config,{
  jsonrpc:'2.0',id:1,method:'initialize',
  params:{protocolVersion:'2025-03-26',capabilities:{},clientInfo:{name:'webfactory-graph-gateway',version:'1.0.0'}}
 },'',authorization,deadline);
 const sessionId=init.response.headers.get('mcp-session-id')||'';
 await postMcp(config,{jsonrpc:'2.0',method:'notifications/initialized'},sessionId,authorization,deadline,{allowEmpty:true});
 const argumentsValue={question:normalized,mode:graphMode,depth:graphDepth,token_budget:budget};
 if(projectPath)argumentsValue.project_path=projectPath;
 const call=await postMcp(config,{
  jsonrpc:'2.0',id:2,method:'tools/call',
  params:{name:'query_graph',arguments:argumentsValue}
 },sessionId,authorization,deadline);
 const result=call.payload?.result;
 if(result?.isError)throw oauthError('Graph context could not answer this request.',502);
 const text=(result?.content||[]).filter(x=>x?.type==='text').map(x=>String(x.text||'')).join('\n').trim();
 if(!text)throw oauthError('Graph context returned no usable context.',502);
 return {
  used:true,
  scope:platform?'platform-code':'tenant-context',
  mode:graphMode,
  depth:graphDepth,
  tokenBudget:budget,
  context:text.slice(0,24000)
 };
}
