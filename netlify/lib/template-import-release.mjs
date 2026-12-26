import {createHash} from 'node:crypto';
import {templateAdaptationDetail} from './template-import-adaptation.mjs';
import {templateReviewDetail,isTemplateConfigured} from './template-import-review.mjs';

// A private catalog switch points to one immutable native adaptation.
// Every read checks the current configuration. ZIP code is never executed.
const limit=20;
const actions=['activate','deactivate','rollback'];
const historicalActions=[...actions,'approve','revoke'];
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const isId=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const revision=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;
const key=id=>'releases/'+id+'.json';
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===fields.length&&fields.every(k=>Object.hasOwn(value,k));
const empty=(id,rev=0,history=[])=>({schemaVersion:2,archiveId:id,revision:rev,reviewRevision:0,activeVersion:null,rollbackVersion:null,history});

async function readRecord(store,id){
 const entry=await store.getWithMetadata(key(id),{type:'json'});
 if(!entry)return null;
 const r=entry.data;
 // Verify legacy pointers against their original list without converting an
 // old approval into an activation. New writes retain only the two pointers.
 const legacy=r?.schemaVersion===1;
 const keys=['schemaVersion','archiveId','revision','reviewRevision','activeVersion','rollbackVersion','history'];
 if(legacy)keys.push('approvedVersions');
 if(!entry.etag||!exact(r,keys)||!legacy&&r.schemaVersion!==2||
  r.archiveId!==id||!revision(r.revision)||r.revision===0||!revision(r.reviewRevision)||r.reviewRevision===0||
  legacy&&(!Array.isArray(r.approvedVersions)||r.approvedVersions.length>limit||new Set(r.approvedVersions).size!==r.approvedVersions.length||!r.approvedVersions.every(isId))||
  ![r.activeVersion,r.rollbackVersion].every(v=>v===null||isId(v)&&(!legacy||r.approvedVersions.includes(v)))||
  r.rollbackVersion!==null&&(r.activeVersion===null||r.activeVersion===r.rollbackVersion)||
  !Array.isArray(r.history)||r.history.length!==Math.min(r.revision,limit))fail('Release record unavailable.',503);
 for(let i=0;i<r.history.length;i++){
  const event=r.history[i];
  if(!exact(event,['action','version','revision','reviewRevision','changedAt','actorHash'])||
   !historicalActions.includes(event.action)||!isId(event.version)||event.revision!==r.revision-i||
   !revision(event.reviewRevision)||event.reviewRevision===0||event.reviewRevision>r.reviewRevision||
   !Number.isFinite(Date.parse(event.changedAt))||!isId(event.actorHash))fail('Release record unavailable.',503);
 }
 const last=r.history[0];
 if(last.reviewRevision!==r.reviewRevision||!legacy&&(!actions.includes(last.action)||
  (last.action==='deactivate'?r.activeVersion!==null:r.activeVersion!==last.version)))fail('Release record unavailable.',503);
 return entry;
}
async function candidate(store,id,version,reviewRevision){
 const {adaptation}=await templateAdaptationDetail(store,id,version);
 if(!adaptation.currentReview||adaptation.recipe.reviewRevision!==reviewRevision)fail('Template configuration changed. Reload before activation.',409);
 return adaptation;
}
// Never return a superseded selection. Recheck both pointers on every read.
async function project(store,id,record,review){
 const r=record||empty(id);
 const current=Boolean(isTemplateConfigured(review)&&review.revision===r.reviewRevision);
 if(current){
  for(const version of [r.activeVersion,r.rollbackVersion].filter(Boolean)){
   try{await candidate(store,id,version,r.reviewRevision)}
   catch(error){if(error.status===409)return project(store,id,r,null);throw error}
  }
  // Detect revocation during the candidate reads as well.
  const newest=(await templateReviewDetail(store,id)).review;
  if(!isTemplateConfigured(newest)||newest.revision!==r.reviewRevision)return project(store,id,r,newest);
 }
 return {
  revision:r.revision,reviewRevision:review?.revision??0,ready:Boolean(isTemplateConfigured(review)),stale:r.revision>0&&!current,
  activeVersion:current?r.activeVersion:null,rollbackVersion:current?r.rollbackVersion:null,
  history:r.history.filter(event=>actions.includes(event.action)).map(({actorHash,...event})=>event),runtimeEligible:false
 };
}
export async function templateReleaseDetail(store,id){
 const {review}=await templateReviewDetail(store,id);
 return {id,release:await project(store,id,(await readRecord(store,id))?.data,review)};
}
export async function changeTemplateRelease(store,id,input,actor,clock=Date.now){
 if(!exact(input,['action','version','revision','reviewRevision'])||!actions.includes(input.action)||!isId(input.version)||
  !revision(input.revision)||!revision(input.reviewRevision))fail('Invalid version action.');
 const {review}=await templateReviewDetail(store,id);
 if(!isTemplateConfigured(review)||review.revision!==input.reviewRevision)fail('Configuration changed. Reload and try again.',409);
 const previous=await readRecord(store,id),old=previous?.data||empty(id);
 if(old.revision!==input.revision)fail('Catalog changed. Reload and try again.',409);
 if(old.revision>=Number.MAX_SAFE_INTEGER-1)fail('Release revision limit reached.',409);
 const next=empty(id,old.revision,old.history),version=input.version;
 if(old.reviewRevision===review.revision){
  next.activeVersion=old.activeVersion;
  next.rollbackVersion=old.rollbackVersion;
 }
 // Deactivation must still work if a stored candidate has become corrupt.
 if(input.action==='deactivate'){
  if(next.activeVersion!==version)fail('Select the currently active version.',409);
  next.activeVersion=null;next.rollbackVersion=null;
 }else{
  if(input.action==='rollback'&&next.rollbackVersion!==version)fail('No matching rollback version.',409);
  await candidate(store,id,version,review.revision);
  if(next.activeVersion===version)fail('This version is already active.',409);
  if(next.activeVersion)await candidate(store,id,next.activeVersion,review.revision);
  next.rollbackVersion=next.activeVersion;next.activeVersion=version;
 }
 const latest=(await templateReviewDetail(store,id)).review;
 if(!isTemplateConfigured(latest)||latest.revision!==review.revision)fail('Configuration changed. Reload and try again.',409);
 next.reviewRevision=review.revision;next.revision=old.revision+1;
 next.history=[{action:input.action,version,revision:next.revision,reviewRevision:review.revision,changedAt:new Date(clock()).toISOString(),actorHash:createHash('sha256').update(actor.id).digest('hex')},...old.history].slice(0,limit);
 const saved=await store.setJSON(key(id),next,previous?{onlyIfMatch:previous.etag}:{onlyIfNew:true});
 if(!saved.modified)fail('Catalog changed. Reload and try again.',409);
 // Re-read so a concurrent change of configuration makes this switch stale.
 return (await templateReleaseDetail(store,id)).release;
}

// The private release record is the only authority for NEW selections.
// Re-read both the exact archive review and the CAS pointer. Return only a
// validated, code-owned design, never review text, source files or identities.
export async function readActiveNativeTemplate(store,id,expectedVersion=null){
 if(!isId(id)||expectedVersion!==null&&!isId(expectedVersion))return null;
 const initial=(await readRecord(store,id))?.data;
 if(!initial?.activeVersion||expectedVersion!==null&&initial.activeVersion!==expectedVersion)return null;
 let adaptation;
 try{adaptation=await candidate(store,id,initial.activeVersion,initial.reviewRevision)}
 catch(error){if([404,409].includes(error.status))return null;throw error}
 const latestReview=(await templateReviewDetail(store,id)).review;
 if(!isTemplateConfigured(latestReview)||latestReview.revision!==initial.reviewRevision)return null;
 const newest=(await readRecord(store,id))?.data;
 if(!newest||newest.revision!==initial.revision||newest.activeVersion!==initial.activeVersion)return null;
 return {archiveId:id,version:adaptation.id,category:adaptation.recipe.category,design:adaptation.recipe.design};
}
