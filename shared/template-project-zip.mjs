// Shared preflight and server derivation. The original is archived privately.
// Skipped entries are omitted only from the non-executable review copy.
const MiB=1024*1024;
export const PROJECT_LIMITS=Object.freeze({sourceBytes:250*MiB,sourceEntries:25000,archiveBytes:64*MiB,expandedBytes:128*MiB,fileBytes:32*MiB,entries:2000,pathBytes:180,ratio:100,inspectionMs:15000,chunkBytes:3*MiB});
const fail=message=>{throw new Error(message)};
const malformed=()=>fail('Malformed or unsupported ZIP archive.');
const limited=()=>fail('The project exceeds the template import limits.');
const decode=new TextDecoder('utf-8',{fatal:true}),encode=new TextEncoder();
const ignoredDir=new Set(['node_modules','__macosx','.git','.vite','.next','.cache','__pycache__','coverage']);
const ignoredName=/^(?:\.ds_store|\.gitignore|\.gitattributes|package-lock\.json|yarn\.lock|pnpm-lock\.yaml|npm-shrinkwrap\.json|(?:vite|webpack|rollup|babel|postcss|tailwind|eslint|prettier|next|nuxt|astro|svelte|ts|js)config(?:[.-].*)?|(?:vite|webpack|rollup|babel|postcss|tailwind|eslint|prettier|next|nuxt|astro|svelte)\.config(?:\..*)?)$/i;
const validTypes=new Set(['html','htm','css','js','mjs','jsx','ts','tsx','json','txt','md','png','jpg','jpeg','gif','webp','avif','svg','woff','woff2']);
const secret=/^(?:\.?(?:env|credentials?|secrets?)(?:[._-].*)?|id_rsa(?:\..*)?|id_ed25519(?:\..*)?|.*\.(?:pem|key|p12|pfx))$/i;
const view=bytes=>new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
const read=async(blob,offset,len)=>{
 if(!Number.isSafeInteger(offset)||!Number.isSafeInteger(len)||offset<0||len<0||offset+len>blob.size)malformed();
 const bytes=new Uint8Array(await blob.slice(offset,offset+len).arrayBuffer());
 if(bytes.length!==len)malformed();return bytes;
};
const u16=(b,o)=>view(b).getUint16(o,true),u32=(b,o)=>view(b).getUint32(o,true);
const w16=(b,o,n)=>view(b).setUint16(o,n,true),w32=(b,o,n)=>view(b).setUint32(o,n,true);
const equivalent=(a,b)=>a.length===b.length&&a.every((v,i)=>v===b[i]);
function pathInfo(bytes){
 let path;try{path=decode.decode(bytes)}catch{malformed()}
 if(!path||path.startsWith('/')||path.includes('\\')||path.includes(':')||path.includes('//')||/[\x00-\x1f\x7f]/.test(path))fail('Unsafe archive path.');
 const directory=path.endsWith('/'),parts=(directory?path.slice(0,-1):path).split('/');
 if(parts.some(p=>!p||p==='.'||p==='..'||p.trim()!==p))fail('Unsafe archive path.');
 const lower=parts.map(p=>p.toLowerCase()),leaf=lower.at(-1);
 // Originals retain ignored paths too. Reject private files even inside
 // dependency folders, while allowing library modules such as vite/env.mjs.
 if(lower.some(p=>/^(?:\.env(?:[._-].*)?|\.(?:npmrc|netrc|pypirc)|id_(?:rsa|ed25519)(?:\..*)?|.*\.(?:pem|p12|pfx|key))$/.test(p)))fail('Remove binary text or possible secrets before importing.');
 if(lower.some(p=>ignoredDir.has(p)))return {skip:true};
 if(parts.some(p=>secret.test(p)))fail('Remove binary text or possible secrets before importing.');
 if(directory||ignoredName.test(leaf)||leaf.startsWith('._'))return {skip:true};
 if(bytes.length>PROJECT_LIMITS.pathBytes||!/^[a-zA-Z0-9_./ -]+$/.test(path)||parts.some(p=>p.startsWith('.')||p.endsWith('.')))fail('Unsafe or unsupported archive path.');
 if(!validTypes.has(leaf.split('.').at(-1))||!leaf.includes('.'))fail('Unsupported template file type.');
 return {path,skip:false};
}
export async function prepareTemplateProject(blob,{signal,onProgress=()=>{}}={}){
 const limits=PROJECT_LIMITS;
 if(!(blob instanceof Blob)||blob.size<22||blob.size>limits.sourceBytes)limited();
 const check=()=>signal?.throwIfAborted();
 const end=await read(blob,blob.size-22,22);
 if(u32(end,0)!==0x06054b50||u16(end,4)||u16(end,6)||u16(end,20))malformed();
 const count=u16(end,10),size=u32(end,12),offset=u32(end,16);
 if(!count||count!==u16(end,8)||count>limits.sourceEntries||size>16*MiB||offset+size!==blob.size-22)limited();
 const central=await read(blob,offset,size),records=[],paths=new Set(),names=new Set();
 let cursor=0,expanded=0,skipped=0;
 for(let i=0;i<count;i++){
  check();if(cursor+46>central.length||u32(central,cursor)!==0x02014b50)malformed();
  const flags=u16(central,cursor+8),method=u16(central,cursor+10),crc=u32(central,cursor+16),compressed=u32(central,cursor+20),raw=u32(central,cursor+24),nl=u16(central,cursor+28),xl=u16(central,cursor+30),cl=u16(central,cursor+32),attrs=u32(central,cursor+38),local=u32(central,cursor+42),next=cursor+46+nl+xl+cl;
  if(!nl||next>central.length||local>=offset||u16(central,cursor+34)||flags&~0x080e||![0,8].includes(method))malformed();
  const name=central.subarray(cursor+46,cursor+46+nl),info=pathInfo(name);
  if(info.skip){skipped++;cursor=next;continue}
  const kind=(attrs>>>16)&0xf000;
  if((kind&&kind!==0x8000)||(attrs&0x10))fail('Links and special files are not accepted.');
  if(paths.has(info.path.toLowerCase()))fail('Duplicate archive paths.');
  paths.add(info.path.toLowerCase());
  if(names.has(local)||raw>limits.fileBytes||raw>Math.max(1024,compressed*limits.ratio)||(expanded+=raw)>limits.expandedBytes||records.length>=limits.entries)limited();
  if(method===0&&raw!==compressed)malformed();
   names.add(local);records.push({name,local,flags,method,crc,compressed,raw});cursor=next;
 }
 if(cursor!==central.length||!records.length)malformed();
 // No expansion: reconstruct conventional local/central records and copy only
 // the compressed payloads for retained files. The server verifies CRC, sizes,
 // ratio, central/local offsets and every retained text/asset independently.
 const locals=[],centrals=[];let position=0,checked=0,centralBytes=0,priorEnd=0;
 for(const r of records.sort((a,b)=>a.local-b.local)){
  check();const fixed=await read(blob,r.local,30);
  if(u32(fixed,0)!==0x04034b50||u16(fixed,6)!==r.flags||u16(fixed,8)!==r.method||u16(fixed,26)!==r.name.length)malformed();
  const localName=await read(blob,r.local+30,r.name.length);
  if(!equivalent(localName,r.name))malformed();
  const start=r.local+30+r.name.length+u16(fixed,28),finish=start+r.compressed;
  if(r.local<priorEnd||finish>offset)malformed();priorEnd=finish;
  const descriptor=Boolean(r.flags&8);
  for(const [at,expected] of [[14,r.crc],[18,r.compressed],[22,r.raw]]){const actual=u32(fixed,at);if(actual!==expected&&(!descriptor||actual!==0))malformed()}
  const name=encode.encode(decode.decode(r.name)),lh=new Uint8Array(30),ch=new Uint8Array(46);
  w32(lh,0,0x04034b50);w16(lh,4,20);w16(lh,6,0x800);w16(lh,8,r.method);w32(lh,14,r.crc);w32(lh,18,r.compressed);w32(lh,22,r.raw);w16(lh,26,name.length);
  w32(ch,0,0x02014b50);w16(ch,4,0x314);w16(ch,6,20);w16(ch,8,0x800);w16(ch,10,r.method);w32(ch,16,r.crc);w32(ch,20,r.compressed);w32(ch,24,r.raw);w16(ch,28,name.length);w32(ch,38,0x81a40000);w32(ch,42,position);
  locals.push(lh,name,blob.slice(start,finish));centrals.push(ch,name);position+=30+name.length+r.compressed;centralBytes+=46+name.length;
  if(position+centralBytes+22>limits.archiveBytes)limited();
  if(++checked%32===0)onProgress(checked/records.length);
 }
 const footer=new Uint8Array(22);w32(footer,0,0x06054b50);w16(footer,8,records.length);w16(footer,10,records.length);w32(footer,12,centralBytes);w32(footer,16,position);
 check();onProgress(1);return {archive:new Blob([...locals,...centrals,footer],{type:'application/zip'}),skipped,retained:records.length,sourceEntries:count};
}
