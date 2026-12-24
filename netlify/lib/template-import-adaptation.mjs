import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import {getFactoryTemplateResources,getNativeTemplate,FACTORY_STYLES,TEMPLATE_LIBRARY_REVISION} from '../../shared/template-library.mjs';
import {getNativeCompositionCandidates,validateTemplateComposition,TEMPLATE_COMPOSITION_SCHEMA_VERSION,TEMPLATE_COMPOSITION_REVISION} from '../../shared/template-composition.mjs';
import {templateReviewDetail,REVIEW_OPTIONS} from './template-import-review.mjs';

// An adaptation is a manually mapped native recipe, not compiled source.
// The archive stays quarantined; only the server's approved-recipe reader
// may project an active, validated native design. No tenant writer or model
// reads source files. The only executable renderers are code-owned native ones.
const adapterRevision='native-adaptation-v1';
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const prefix=id=>'adaptations/'+id+'/';
const key=(id,version)=>prefix(id)+version+'.json';
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===fields.length&&fields.every(field=>Object.hasOwn(value,field));
const digest=value=>createHash('sha256').update(JSON.stringify(value)).digest('hex');
const ready=review=>review?.current.decision==='ready_for_conversion'&&review.current.reviewCompleted===true&&review.current.rights!=='unverified';

function buildRecipe(id,review,input) {
 if(!validId(id)||!exact(input,['reviewRevision','baseTemplateSlug','selections']))fail('Invalid adaptation fields.');
 if(!ready(review)||input.reviewRevision!==review.revision)fail('The current review must be ready for conversion. Reload before creating an adaptation.',409);
 const base=getNativeTemplate(input.baseTemplateSlug);
 if(!base||!Array.isArray(input.selections))fail('Select a native template and compatible sections.');
 const classified=review.current.sections;
 let composition;
 try{
  composition=validateTemplateComposition({
   schemaVersion:TEMPLATE_COMPOSITION_SCHEMA_VERSION,revision:TEMPLATE_COMPOSITION_REVISION,
   baseTemplateSlug:base.slug,selections:input.selections
  },base.slug);
 }catch{fail('Invalid native section selection.')}
 if(composition.selections.some(row=>!classified.includes(row.slot)))fail('Only reviewed sections can be mapped.');
 const mapped=composition.selections.map(row=>row.slot);
 return {
  schemaVersion:1,adapterRevision,nativeRegistryRevision:TEMPLATE_LIBRARY_REVISION,
  archiveId:id,reviewRevision:review.revision,name:review.current.name,category:review.current.category,
  reviewedSections:classified.slice(),mappedSections:mapped,unmappedSections:classified.filter(value=>!mapped.includes(value)),
  // Never infer commerce, images, copy, credentials or behavior from a template.
  design:{templateSlug:base.slug,style:review.current.style,templateOverrides:['style'],composition:composition.selections.length?composition:null},
  sourceBehavior:'not_imported'
 };
}

function validateRecord(id,version,record){
 const recipe=record?.recipe;
 if(!validId(version)||!exact(record,['id','recipe','createdAt','actorHash'])||record.id!==version||!validId(record.actorHash)||!Number.isFinite(Date.parse(record.createdAt))||
  !exact(recipe,['schemaVersion','adapterRevision','nativeRegistryRevision','archiveId','reviewRevision','name','category','reviewedSections','mappedSections','unmappedSections','design','sourceBehavior'])||
  recipe.archiveId!==id||recipe.schemaVersion!==1||recipe.adapterRevision!==adapterRevision||recipe.nativeRegistryRevision!==TEMPLATE_LIBRARY_REVISION||
  !Number.isSafeInteger(recipe.reviewRevision)||recipe.reviewRevision<1||typeof recipe.name!=='string'||!recipe.name||Buffer.byteLength(recipe.name)>120||
  !REVIEW_OPTIONS.categories.includes(recipe.category)||!Array.isArray(recipe.reviewedSections)||!recipe.reviewedSections.length||
  new Set(recipe.reviewedSections).size!==recipe.reviewedSections.length||recipe.reviewedSections.some(section=>!REVIEW_OPTIONS.sections.includes(section))||
  !exact(recipe.design,['templateSlug','style','templateOverrides','composition'])||!FACTORY_STYLES.includes(recipe.design.style))fail('Adaptation record unavailable.',503);
 // Rebuild from the pinned review classification and exact native manifest;
 // reject extra/mutated fields, rather than executing or projecting them.
 const pinned={revision:recipe.reviewRevision,current:{name:recipe.name,category:recipe.category,style:recipe.design.style,sections:recipe.reviewedSections,decision:'ready_for_conversion',reviewCompleted:true,rights:'owned'}};
 let canonical;
 try{canonical=buildRecipe(id,pinned,{reviewRevision:recipe.reviewRevision,baseTemplateSlug:recipe.design.templateSlug,selections:recipe.design.composition?.selections??[]})}catch{fail('Adaptation record unavailable.',503)}
 if(!isDeepStrictEqual(canonical,recipe)||digest(canonical)!==version)fail('Adaptation record unavailable.',503);
 return record;
}
function project(record,review){
 const currentReview=ready(review)&&review.revision===record.recipe.reviewRevision;
 return {id:record.id,recipe:record.recipe,createdAt:record.createdAt,currentReview:Boolean(currentReview),runtimeEligible:false};
}
async function readVersion(store,id,version){
 if(!validId(version))fail('Invalid adaptation reference.');
 const entry=await store.getWithMetadata(key(id,version),{type:'json'});
 return entry?validateRecord(id,version,entry.data):null;
}
export async function templateAdaptationDetail(store,id,version=null){
 const detail=await templateReviewDetail(store,id),review=detail.review;
 if(version!==null){
  const record=await readVersion(store,id,version);
  if(!record)fail('Adaptation not found.',404);
  return {id,adaptation:project(record,review),runtimeEligible:false};
 }
 const versions=[];let truncated=false,scanned=0;
 outer:for await(const page of store.list({prefix:prefix(id),paginate:true})){
  for(const blob of page.blobs||[]){
   if(++scanned>50){truncated=true;break outer}
   const name=blob.key.slice(prefix(id).length);
   if(!blob.key.startsWith(prefix(id))||!/^([a-f0-9]{64})\.json$/.test(name))continue;
   if(versions.length===20){truncated=true;break outer}
   versions.push(name.slice(0,-5));
  }
 }
 const rows=[];
 for(let i=0;i<versions.length;i+=8){
  const batch=await Promise.all(versions.slice(i,i+8).map(async version=>{
   const record=await readVersion(store,id,version);
   return record?project(record,review):null;
  }));
  rows.push(...batch.filter(Boolean));
 }
 const resources=getNativeCompositionCandidates().resources.filter(resource=>review?.current.sections.includes(resource.slot));
 return {id,reviewRevision:review?.revision??0,ready:Boolean(ready(review)),adaptations:rows.sort((a,b)=>b.createdAt.localeCompare(a.createdAt)||a.id.localeCompare(b.id)),truncated,
  options:{bases:getFactoryTemplateResources().templates.map(({slug,category,name,defaultStyle})=>({slug,category,name,defaultStyle})),resources},
  runtimeEligible:false};
}

export async function createTemplateAdaptation(store,id,input,actor,clock=Date.now){
 const detail=await templateReviewDetail(store,id);
 const recipe=buildRecipe(id,detail.review,input),version=digest(recipe);
 const present=await readVersion(store,id,version);
 if(present)return {duplicate:true,adaptation:project(present,(await templateReviewDetail(store,id)).review)};
 const record={id:version,recipe,createdAt:new Date(clock()).toISOString(),actorHash:createHash('sha256').update(actor.id).digest('hex')};
 const saved=await store.setJSON(key(id,version),record,{onlyIfNew:true});
 const result=saved.modified?record:await readVersion(store,id,version);
 if(!result)fail('Adaptation could not be confirmed. Retry the request.',503);
 // A concurrent review change makes the immutable recipe stale, but can
 // never activate it. Recheck when returning the candidate and at every read.
 const latest=await templateReviewDetail(store,id);
 return {duplicate:!saved.modified,adaptation:project(result,latest.review)};
}
