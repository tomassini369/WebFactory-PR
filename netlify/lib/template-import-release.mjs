import {createHash} from 'node:crypto';
import {templateAdaptationDetail} from './template-import-adaptation.mjs';
import {templateReviewDetail} from './template-import-review.mjs';

// Administrative activation in quarantine, not public/runtime publication.
// One CAS-protected release record per archive. Every approval is pinned to
// one review and one immutable native adaptation. Only the authorized
// reader below projects active native designs for new draft selections.
// Imported code is never read or executed by the runtime.
const limit=20;
const actions=['approve','activate','deactivate','rollback','revoke'];
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const isId=value=>typeof value==='string'&&/^[a-f0-9]{64}$/.test(value);
const revision=value=>Number.isSafeInteger(value)&&value>=0&&value<Number.MAX_SAFE_INTEGER;
const key=id=>'releases/'+id+'.json';
const exact=(value,fields)=>value&&typeof value==='object'&&!Array.isArray(value)&&Object.keys(value).length===fields.length&&fields.every(k=>Object.hasOwn(value,k));
const ready=review=>review?.current.decision==='ready_for_conversion'&&review.current.reviewCompleted===true&&review.current.rights!=='unverified';
const empty=(id,rev=0,history=[])=>({schemaVersion:1,archiveId:id,revision:rev,reviewRevision:0,approvedVersions:[],activeVersion:null,rollbackVersion:null,history});

async function readRecord(store,id){
 const entry=await store.getWithMetadata(key(id),{type:'json'});
 if(!entry)return null;
 const r=entry.data;
 if(!entry.etag||!exact(r,['schemaVersion','archiveId','revision','reviewRevision','approvedVersions','activeVersion','rollbackVersion','history'])||
  r.schemaVersion!==1||r.archiveId!==id||!revision(r.revision)||r.revision===0||!revision(r.reviewRevision)||r.reviewRevision===0||
  !Array.isArray(r.approvedVersions)||r.approvedVersions.length>limit||new Set(r.approvedVersions).size!==r.approvedVersions.length||!r.approvedVersions.every(isId)||
  ![r.activeVersion,r.rollbackVersion].every(v=>v===null||r.approvedVersions.includes(v))||
  r.rollbackVersion!==null&&(r.activeVersion===null||r.activeVersion===r.rollbackVersion)||
  !Array.isArray(r.history)||r.history.length!==Math.min(r.revision,limit))fail('Release record unavailable.',503);
 for(let i=0;i<r.history.length;i++){
  const event=r.history[i];
  if(!exact(event,['action','version','revision','reviewRevision','changedAt','actorHash'])||
   !actions.includes(event.action)||!isId(event.version)||event.revision!==r.revision-i||
   !revision(event.reviewRevision)||event.reviewRevision===0||event.reviewRevision>r.reviewRevision||
   !Number.isFinite(Date.parse(event.changedAt))||!isId(event.actorHash))fail('Release record unavailable.',503);
 }
 if(r.history[0].reviewRevision!==r.reviewRevision)fail('Release record unavailable.',503);
 return entry;
}
async function candidate(store,id,version,reviewRevision){
 const {adaptation}=await templateAdaptationDetail(store,id,version);
 if(!adaptation.currentReview||adaptation.recipe.reviewRevision!==reviewRevision)fail('Adaptation review changed. Reload before deciding.',409);
 return adaptation;
}
// Never return active or approved selections from a withdrawn or superseded
// review. Validate the exact active and rollback candidates on every read.
async function project(store,id,record,review){
 const r=record||empty(id);
 const current=Boolean(ready(review)&&review.revision===r.reviewRevision);
 if(current){
  for(const version of [r.activeVersion,r.rollbackVersion].filter(Boolean)){
   try{await candidate(store,id,version,r.reviewRevision)}
   catch(error){if(error.status===409)return project(store,id,r,null);throw error}
  }
  // Detect revocation during the candidate reads as well.
  const newest=(await templateReviewDetail(store,id)).review;
  if(!ready(newest)||newest.revision!==r.reviewRevision)return project(store,id,r,newest);
 }
 return {
  revision:r.revision,reviewRevision:review?.revision??0,ready:Boolean(ready(review)),stale:r.revision>0&&!current,
  approvedVersions:current?r.approvedVersions:[],activeVersion:current?r.activeVersion:null,rollbackVersion:current?r.rollbackVersion:null,
  history:r.history.map(({actorHash,...event})=>event),runtimeEligible:false
 };
}
export async function templateReleaseDetail(store,id){
 const {review}=await templateReviewDetail(store,id);
 return {id,release:await project(store,id,(await readRecord(store,id))?.data,review)};
}
export async function changeTemplateRelease(store,id,input,actor,clock=Date.now){
 if(!exact(input,['action','version','revision','reviewRevision','confirmed'])||!actions.includes(input.action)||!isId(input.version)||
  !revision(input.revision)||!revision(input.reviewRevision)||input.confirmed!==true)fail('Confirm an exact release action.');
 const {review}=await templateReviewDetail(store,id);
 if(!ready(review)||review.revision!==input.reviewRevision)fail('Review changed. Reload before deciding.',409);
 const previous=await readRecord(store,id),old=previous?.data||empty(id);
 if(old.revision!==input.revision)fail('Release changed. Reload before deciding.',409);
 if(old.revision>=Number.MAX_SAFE_INTEGER-1)fail('Release revision limit reached.',409);
 // Old approvals never carry forward to a new rights/classification review.
 const next=old.reviewRevision===review.revision?{...old,approvedVersions:old.approvedVersions.slice()}:empty(id,old.revision,old.history);
 const approved=next.approvedVersions,version=input.version;
 // Deactivation/revocation must remain possible even if a candidate becomes
 // corrupt; all operations granting permission validate the immutable recipe.
 if(['approve','activate','rollback'].includes(input.action))await candidate(store,id,version,review.revision);
 switch(input.action){
  case 'approve':
   if(approved.includes(version))fail('This version is already approved.',409);
   if(approved.length>=limit)fail('Revoke an unused approval before approving another version.',409);
   approved.push(version);break;
  case 'activate':
   if(!approved.includes(version)||next.activeVersion===version)fail('Select a different approved version.',409);
   if(next.activeVersion)await candidate(store,id,next.activeVersion,review.revision);
   next.rollbackVersion=next.activeVersion;next.activeVersion=version;break;
  case 'rollback':
   if(!next.activeVersion||next.rollbackVersion!==version||!approved.includes(version))fail('No matching approved rollback version.',409);
   await candidate(store,id,next.activeVersion,review.revision);
   next.rollbackVersion=next.activeVersion;next.activeVersion=version;break;
  case 'deactivate':
   if(next.activeVersion!==version)fail('Select the currently active version.',409);
   next.activeVersion=null;next.rollbackVersion=null;break;
  case 'revoke':
   if(!approved.includes(version))fail('Select an approved version.',409);
   next.approvedVersions=approved.filter(v=>v!==version);
   if(next.activeVersion===version){next.activeVersion=null;next.rollbackVersion=null}
   if(next.rollbackVersion===version)next.rollbackVersion=null;break;
 }
 const latest=(await templateReviewDetail(store,id)).review;
 if(!ready(latest)||latest.revision!==review.revision)fail('Review changed. Reload before deciding.',409);
 next.reviewRevision=review.revision;next.revision=old.revision+1;
 next.history=[{action:input.action,version,revision:next.revision,reviewRevision:review.revision,changedAt:new Date(clock()).toISOString(),actorHash:createHash('sha256').update(actor.id).digest('hex')},...old.history].slice(0,limit);
 const saved=await store.setJSON(key(id),next,previous?{onlyIfMatch:previous.etag}:{onlyIfNew:true});
 if(!saved.modified)fail('Release changed. Reload before deciding.',409);
 // Another review may win after the CAS. Re-read; effective approval is
 // always determined by the current rights decision, not by the old record.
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
 if(!ready(latestReview)||latestReview.revision!==initial.reviewRevision)return null;
 const newest=(await readRecord(store,id))?.data;
 if(!newest||newest.revision!==initial.revision||newest.activeVersion!==initial.activeVersion)return null;
 return {archiveId:id,version:adaptation.id,category:adaptation.recipe.category,design:adaptation.recipe.design};
}
