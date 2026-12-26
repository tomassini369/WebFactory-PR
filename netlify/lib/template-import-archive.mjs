import {createHash} from 'node:crypto';
import {crc32,inflateRawSync} from 'node:zlib';
import {performance} from 'node:perf_hooks';
import {PROJECT_LIMITS} from '../../shared/template-project-zip.mjs';

// Intentionally support a small, conventional static-site ZIP format. None of
// these bytes are executed, extracted to disk, rendered or served to a browser.
export const IMPORT_LIMITS=Object.freeze({
 archiveBytes:3*1024*1024,expandedBytes:12*1024*1024,fileBytes:4*1024*1024,
 entries:150,ratio:100,pathBytes:180,inspectionMs:1500
});
const types=Object.freeze({
 html:'pages',htm:'pages',css:'styles',js:'scripts',mjs:'scripts',
 json:'data',txt:'documents',md:'documents',
 png:'images',jpg:'images',jpeg:'images',gif:'images',webp:'images',avif:'images',svg:'images',
 woff:'fonts',woff2:'fonts'
});
const textExtensions=new Set(['html','htm','css','js','mjs','json','txt','md','svg']);
const runtimeText=new Set(['html','htm','css','js','mjs','json','svg']);
const deniedNames=/^(?:node_modules|__macosx|__pycache__|vendor|\.{1,2}|env(?:\..*)?|credentials?(?:[._-].*)?|secrets?(?:[._-].*)?|id_rsa(?:\..*)?|id_ed25519(?:\..*)?|package(?:-lock)?\.json|npm-shrinkwrap\.json|composer\.json|(?:vite|webpack|rollup|babel|postcss|tailwind|eslint|prettier|next|nuxt|astro|svelte|ts|js)config(?:[.-].*)?|(?:vite|webpack|rollup|babel|postcss|tailwind|eslint|prettier|next|nuxt|astro|svelte)\.config(?:\..*)?|(?:service-worker|sw|worker)\.(?:js|mjs))$/i;
const possibleSecret=/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|(?:sk_(?:live|test)_[a-z0-9]{12,}|sk-(?:proj-)?[a-z0-9_-]{20,}|gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{20,}|AKIA[A-Z0-9]{16})|(?:api[_-]?key|client[_-]?secret|access[_-]?token|password)\s*["']?\s*[:=]\s*["'][^"'\s]{12,}["'])/i;
// This is a conservative intake screen, NOT a JS/HTML sanitizer or proof of
// safe code. Computed/obfuscated requests may evade it. Quarantine remains
// non-executable even after this check; later conversion MUST isolate network.
const remoteReference=/(?:https?|wss?):\/\/|(?:src|href|action|poster)\s*=\s*["']\s*\/\/|url\(\s*["']?\s*\/\/|\b(?:fetch|XMLHttpRequest|WebSocket|EventSource|sendBeacon|importScripts)\s*\(/i;
const decoder=new TextDecoder('utf-8',{fatal:true});
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const malformed=()=>fail('Malformed or unsupported ZIP archive.');
const limit=()=>fail('The ZIP exceeds the template import limits.',413);
const u16=(b,o)=>{if(o<0||o+2>b.length)malformed();return b.readUInt16LE(o)};
const u32=(b,o)=>{if(o<0||o+4>b.length)malformed();return b.readUInt32LE(o)};
function utf8(b){try{return decoder.decode(b)}catch{malformed()}}

function entryPath(bytes,limits,project) {
 if(!bytes.length||bytes.length>limits.pathBytes)limit();
 const path=utf8(bytes);
 if(!/^[a-zA-Z0-9_./ -]+$/.test(path)||path.startsWith('/')||path.includes('//'))fail('Unsafe archive path.');
 const directory=path.endsWith('/');
 const parts=(directory?path.slice(0,-1):path).split('/');
 if(parts.some(part=>!part||part.startsWith('.')||part.endsWith('.')||part.trim()!==part||(deniedNames.test(part)&&!(project&&part.toLowerCase()==='package.json'))||/^(?:con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part)))fail('Unsafe or unsupported archive path.');
 const ext=parts.at(-1).split('.').at(-1).toLowerCase();
 if(!directory&&(!parts.at(-1).includes('.')||!Object.hasOwn(types,ext)&&!(project&&['jsx','ts','tsx'].includes(ext))))fail('Unsupported template file type.');
 return {path,directory,ext,canonical:parts.join('/').toLowerCase()};
}

// Only innocuous timestamp/UID metadata is accepted; alternate names,
// ZIP64, encryption and link metadata are not supported.
function extraFields(bytes) {
 let cursor=0;
 while(cursor<bytes.length){
  if(cursor+4>bytes.length)malformed();
  const kind=u16(bytes,cursor),size=u16(bytes,cursor+2);
  if(![0x5455,0x7875,0x000a].includes(kind)||cursor+4+size>bytes.length)malformed();
  cursor+=4+size;
 }
}
const signalPatterns=Object.freeze({
 cssAnimation:/@(?:-webkit-)?keyframes\b|\banimation(?:-[a-z-]+)?\s*:/i,
 cssTransition:/\btransition(?:-[a-z-]+)?\s*:/i,
 scrollMotion:/\b(?:scroll-timeline|view-timeline|animation-timeline|IntersectionObserver|scrollIntoView)\b/i,
 scriptMotion:/\b(?:requestAnimationFrame|animate)\s*\(/i,
 domEvents:/\baddEventListener\s*\(|\bon(?:click|input|change|submit|scroll|pointerdown)\s*=/i,
 svgAnimation:/<(?:animate|animateTransform|animateMotion)\b/i,
 formMarkup:/<form\b/i
});
function checkText(bytes,ext,includeInventory=false,project=false) {
 const sourceType=project&&['jsx','ts','tsx'].includes(ext);
 if(!textExtensions.has(ext)&&!sourceType)return [];
 const source=utf8(bytes);
 if(source.includes('\0')||possibleSecret.test(source))fail('Remove binary text or possible secrets before importing.');
 // SVG commonly has a standard inert XML namespace. Strip that literal
 // only for inspection, never alter or execute the source archive.
 const scanned=ext==='svg'?source.replaceAll('http://www.w3.org/2000/svg','').replaceAll('http://www.w3.org/1999/xlink',''):source;
 const runtime=runtimeText.has(ext)||sourceType;
 const network=runtime&&remoteReference.test(scanned);
 if(network&&!project)fail('Remove external URLs and network calls before importing.');
 return includeInventory&&runtime?[...Object.keys(signalPatterns).filter(key=>signalPatterns[key].test(scanned)),...(network?['networkReference']:[])]:[];
}

/**
 * Validate the central directory, local records, declared expansion and
 * checksums in memory under strict bounds. Return metadata only.
 */
export function inspectTemplateArchive(value,{includeInventory=false,profile='static'}={}) {
 if(!['static','project'].includes(profile))malformed();
 const project=profile==='project',limits=project?PROJECT_LIMITS:IMPORT_LIMITS;
 if(!(value instanceof Uint8Array))malformed();
 const bytes=Buffer.from(value.buffer,value.byteOffset,value.byteLength);
 if(bytes.length>limits.archiveBytes)limit();
 if(bytes.length<22)malformed();
 const started=performance.now();
 const checkTime=()=>{if(performance.now()-started>limits.inspectionMs)limit()};
 // No archive comments, split disks, ZIP64 or trailing data.
 const end=bytes.length-22;
 if(u32(bytes,end)!==0x06054b50||u16(bytes,end+4)||u16(bytes,end+6)||u16(bytes,end+20))malformed();
 const entries=u16(bytes,end+10),centralSize=u32(bytes,end+12),centralOffset=u32(bytes,end+16);
 if(entries!==u16(bytes,end+8)||!entries)malformed();
 if(entries>limits.entries)limit();
 if(centralOffset+centralSize!==end||centralOffset>=end)malformed();
 const records=[],paths=new Map(),counts={pages:0,styles:0,scripts:0,data:0,documents:0,images:0,fonts:0};
 let cursor=centralOffset,total=0,fileCount=0;
 for(let i=0;i<entries;i++){
  checkTime();
  if(cursor+46>end||u32(bytes,cursor)!==0x02014b50)malformed();
  const flags=u16(bytes,cursor+8),method=u16(bytes,cursor+10),crc=u32(bytes,cursor+16);
  const compressed=u32(bytes,cursor+20),expanded=u32(bytes,cursor+24),nameLength=u16(bytes,cursor+28),extraLength=u16(bytes,cursor+30),commentLength=u16(bytes,cursor+32);
  const attributes=u32(bytes,cursor+38),localOffset=u32(bytes,cursor+42);
  const next=cursor+46+nameLength+extraLength+commentLength;
  if(next>end||commentLength||u16(bytes,cursor+34)||flags&~0x080e||![0,8].includes(method)||localOffset>=centralOffset)malformed();
  const name=bytes.subarray(cursor+46,cursor+46+nameLength),entry=entryPath(name,limits,project);
  extraFields(bytes.subarray(cursor+46+nameLength,next));
  const unixType=(attributes>>>16)&0xf000;
  if((unixType&&unixType!==(entry.directory?0x4000:0x8000))||(!entry.directory&&(attributes&0x10)))fail('Links and special files are not accepted.');
  if(paths.has(entry.canonical))fail('Duplicate archive paths.');
  paths.set(entry.canonical,entry.directory);
  if(entry.directory&&(expanded!==0||crc!==0))malformed();
  if(expanded>limits.fileBytes||expanded>Math.max(1024,compressed*limits.ratio)||(total+=expanded)>limits.expandedBytes)limit();
  if(method===0&&compressed!==expanded)malformed();
  if(!entry.directory){fileCount++;counts[types[entry.ext]||'scripts']++}
  records.push({...entry,name,flags,method,crc,compressed,expanded,localOffset});
  cursor=next;
 }
 if(cursor!==end||!fileCount)malformed();
 // A file cannot also be the parent of another entry.
 for(const {canonical} of records){
  const parts=canonical.split('/');
  for(let i=1;i<parts.length;i++)if(paths.get(parts.slice(0,i).join('/'))===false)fail('Conflicting archive paths.');
 }
 // A root index, or a single wrapping folder with an index, is required.
 const entrypoints=records.filter(r=>!r.directory&&/^(?:[^/]+\/)?index\.html?$/i.test(r.path));
 const roots=entrypoints.filter(r=>!r.path.includes('/'));
 if(roots.length>1)fail('Use only one root index page.');
 const root=roots[0];
 const entrypoint=root|| (entrypoints.length===1?entrypoints[0]:null);
 if(!entrypoint)fail('Include a root index.html (or one enclosing folder).');
 // If a wrapper is used, require the entire archive to belong to it.
 if(!root){const folder=entrypoint.path.split('/')[0]+'/';if(records.some(r=>!r.path.startsWith(folder)))fail('Use a single enclosing template folder.')}
 const inventory=[];
 let offset=0;
 for(const r of records.sort((a,b)=>a.localOffset-b.localOffset)){
  checkTime();
  if(r.localOffset!==offset||offset+30>centralOffset||u32(bytes,offset)!==0x04034b50)malformed();
  if(u16(bytes,offset+6)!==r.flags||u16(bytes,offset+8)!==r.method)malformed();
  const localCrc=u32(bytes,offset+14),localCompressed=u32(bytes,offset+18),localExpanded=u32(bytes,offset+22);
  const descriptor=Boolean(r.flags&8);
  if([ [localCrc,r.crc],[localCompressed,r.compressed],[localExpanded,r.expanded] ].some(([actual,expected])=>actual!==expected&&(!descriptor||actual!==0)))malformed();
  const nameLength=u16(bytes,offset+26),extraLength=u16(bytes,offset+28);
  const dataStart=offset+30+nameLength+extraLength,dataEnd=dataStart+r.compressed;
  if(dataEnd>centralOffset||nameLength!==r.name.length||!bytes.subarray(offset+30,offset+30+nameLength).equals(r.name))malformed();
  extraFields(bytes.subarray(offset+30+nameLength,dataStart));
  const data=bytes.subarray(dataStart,dataEnd);
  let expanded;
  if(r.method===0)expanded=data;
  else {
   try{
    const result=inflateRawSync(data,{maxOutputLength:Math.max(1,r.expanded),info:true});
    if(result.engine.bytesWritten!==data.length)malformed();
    expanded=result.buffer;
   }catch{malformed()}
  }
  if(expanded.length!==r.expanded||crc32(expanded)!==r.crc)malformed();
  if(!r.directory){
   const signals=checkText(expanded,r.ext,includeInventory,project);
   if(includeInventory)inventory.push(Object.freeze({path:r.path,kind:types[r.ext]||'scripts',bytes:r.expanded,signals:Object.freeze(signals)}));
  }
  offset=dataEnd;
  if(descriptor){
   // Standard signed data descriptor only, no ZIP64 descriptor.
   if(offset+16>centralOffset||u32(bytes,offset)!==0x08074b50||u32(bytes,offset+4)!==r.crc||u32(bytes,offset+8)!==r.compressed||u32(bytes,offset+12)!==r.expanded)malformed();
   offset+=16;
  }
 }
 checkTime();
 if(offset!==centralOffset)malformed();
 return Object.freeze({
  sha256:createHash('sha256').update(bytes).digest('hex'),
  archiveBytes:bytes.length,expandedBytes:total,fileCount,entrypoint:entrypoint.path,
  counts:Object.freeze(counts),inspection:project?'project-zip-v2':'static-zip-v1',
  ...(includeInventory?{inventory:Object.freeze(inventory.sort((a,b)=>a.path.localeCompare(b.path)))}:{})
 });
}
