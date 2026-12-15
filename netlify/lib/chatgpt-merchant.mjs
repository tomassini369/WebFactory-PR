import {z} from 'zod';
import {oauthError,hash} from './chatgpt-oauth.mjs';
import {normalizeClientSection} from '../functions/client-admin.mjs';

const id=z.string().min(1).max(120);
const revision=z.number().int().nonnegative();
export const destination=z.discriminatedUnion('kind',[
 z.object({kind:z.literal('catalog'),itemId:id}).strict(),
 z.object({kind:z.literal('employee'),employeeId:id}).strict(),
 z.object({kind:z.literal('logo')}).strict(),
 z.object({kind:z.literal('cover')}).strict(),
 z.object({kind:z.literal('gallery'),index:z.number().int().min(0).max(99).optional()}).strict()
]);
export const imageFields=z.object({target:destination,uploadId:z.string().uuid(),revision}).strict();
export const mediaCapability=kind=>kind==='employee'?'employees':kind==='catalog'?'catalog':'website';
export const mediaKey=(siteId,uploadId,team)=>'sites/'+siteId+'/'+(team?'team/':'mcp-')+uploadId+'.webp';

function checkRevision(site,input){
 if(site.revision!==input.revision)throw oauthError('Refresh business revision before editing.',409);
}
function unique(rows,id){
 const matches=rows.filter(x=>x.id===id);
 if(matches.length!==1)throw oauthError('Unavailable or ambiguous record.',409);
 return matches[0];
}
export function imagePatch(site,input){
 checkRevision(site,input);
 const {target:t,uploadId}=input;
 const key=mediaKey(site.siteId,uploadId,t.kind==='employee');
 if(t.kind==='catalog'||t.kind==='employee'){
  const catalog=t.kind==='catalog', field=catalog?'catalog':'employees';
  const rows=site[field]||[],row=unique(rows,catalog?t.itemId:t.employeeId);
  if(rows.length>500)throw oauthError('Image change exceeds verified snapshot limit.',413);
  return {[field]:rows.map(x=>x===row?{...x,[catalog?'imageAssetKey':'photoAssetKey']:key}:x)};
 }
 const business={...site.business};
 if(t.kind==='gallery'){
  const keys=[...(business.galleryAssetKeys||[])];
  if(t.index===undefined&&keys.length<100)keys.push(key);
  else if(t.index!==undefined&&t.index<keys.length)keys[t.index]=key;
  else throw oauthError('Invalid gallery position or full gallery.',409);
  business.galleryAssetKeys=keys;
 }else business[t.kind==='logo'?'logoAssetKey':'heroAssetKey']=key;
 return {business};
}

const localized={nameEn:z.string().trim().min(1).max(220).optional(),nameEs:z.string().max(220).optional(),
 descriptionEn:z.string().max(6000).optional(),descriptionEs:z.string().max(6000).optional()};
export const batchFields=z.object({revision,changes:z.array(z.object({itemId:id,fields:z.object({
 ...localized,active:z.boolean().optional(),price:z.number().nonnegative().max(1000000).multipleOf(.01).optional()
}).strict()}).strict()).min(1).max(100)}).strict();
export function catalogPatch(site,input,user,membership){
 checkRevision(site,input);
 const catalog=site.catalog||[],changes=new Map();
 if(catalog.length>500)throw oauthError('Catalog exceeds verified snapshot limit.',413);
 for(const {itemId,fields} of input.changes){
  if(changes.has(itemId)||!Object.keys(fields).length)throw oauthError('Duplicate or empty edit.');
  const item=unique(catalog,itemId);
  const normalized=normalizeClientSection(site,'catalog',[{...item,...fields}],user,membership)[0];
  if(!normalized||normalized.id!==itemId)throw oauthError('Invalid catalog edit.');
  const next={...item};
  for(const key of Object.keys(fields))next[key]=normalized[key];
  if(fields.nameEn!==undefined)next.name=normalized.name;
  if(fields.descriptionEn!==undefined)next.description=normalized.description;
  changes.set(itemId,next);
 }
 return {catalog:catalog.map(x=>changes.get(x.id)||x)};
}

export function reportPage(report,{offset=0,limit=50,snapshot}){
 const fingerprint=hash(JSON.stringify(report));
 if(offset&&snapshot!==fingerprint)throw oauthError('Report changed. Restart from the first page.',409);
 const counts={},page={};let more=false;
 for(const [key,value] of Object.entries(report)){
  if(!Array.isArray(value)){page[key]=value;continue;}
  counts[key]=value.length;
  page[key]=value.slice(offset,offset+limit);
  if(value.length>offset+limit)more=true;
 }
 return {report:page,counts,snapshot:fingerprint,nextOffset:more?offset+limit:null,rowLimit:limit};
}
