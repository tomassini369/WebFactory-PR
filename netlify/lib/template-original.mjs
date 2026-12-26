import {createHash} from 'node:crypto';
import {PROJECT_LIMITS as limits} from '../../shared/template-project-zip.mjs';

// Private quarantine only. No tenant or public download endpoint. A complete
// original is committed by the matching archives/<source digest>.zip record.
const partKey=(id,n)=>'originals/'+id+'/'+n;
const check=ok=>{if(!ok)throw Object.assign(Error('Stored original integrity check failed.'),{status:409})};
const valid=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
export async function preserveOriginal(store,source,id){
 check(valid(id)&&source.size<=limits.sourceBytes);
 const hash=createHash('sha256');
 for(let offset=0,n=0;offset<source.size;offset+=limits.chunkBytes,n++){
  const data=await source.slice(offset,offset+limits.chunkBytes).arrayBuffer();
  const key=partKey(id,n);
  await store.set(key,data,{onlyIfNew:true});
  const stored=await store.getWithMetadata(key,{type:'arrayBuffer'});
  check(stored?.data instanceof ArrayBuffer&&stored.data.byteLength===data.byteLength);
  hash.update(new Uint8Array(stored.data));
 }
 check(hash.digest('hex')===id);
}

// Internal recovery and offline QA. Analysis copies and originals have
// separate identities, even if two builds differ only in their lockfiles.
export async function readOriginal(store,id,{verifyOnly=false}={}){
 check(valid(id));
 const metadata=(await store.getMetadata('archives/'+id+'.zip'))?.metadata;
 check(metadata?.sha256===id&&metadata.status==='quarantined');
 const size=metadata.sourceBytes??metadata.archiveBytes;
 check(Number.isSafeInteger(size)&&size>=22&&size<=limits.sourceBytes);
 const hash=createHash('sha256'),parts=[];
 const split=metadata.analysisSha256&&metadata.analysisSha256!==id;
 const step=split?limits.chunkBytes:size;
 for(let offset=0,n=0;offset<size;offset+=step,n++){
  const key=split?partKey(id,n):'archives/'+id+'.zip';
  const part=await store.getWithMetadata(key,{type:'arrayBuffer'});
  check(part?.data instanceof ArrayBuffer&&part.data.byteLength===Math.min(step,size-offset));
  hash.update(new Uint8Array(part.data));
  if(!verifyOnly)parts.push(new Blob([part.data]));
 }
 check(hash.digest('hex')===id);
 if(!verifyOnly)return new Blob(parts,{type:'application/zip'});
}
