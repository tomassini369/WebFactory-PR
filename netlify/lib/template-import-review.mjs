import {createHash} from 'node:crypto';
import {PROJECT_LIMITS} from '../../shared/template-project-zip.mjs';
import {inspectTemplateArchive,IMPORT_LIMITS} from './template-import-archive.mjs';
import {TEMPLATE_CATALOG,FACTORY_STYLES,FACTORY_SECTIONS} from '../../shared/template-library.mjs';

const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
export const REVIEW_OPTIONS=Object.freeze({
 categories:Object.freeze([...new Set(Object.values(TEMPLATE_CATALOG).map(row=>row.category))]),
 styles:FACTORY_STYLES,
 sections:Object.freeze(['navigation','hero',...FACTORY_SECTIONS,'footer'])
});
const requiredFields=['revision','name','category','style','sections'];
const fields=[...requiredFields,'decision','note'];
const decisions=['needs_review','ready_for_conversion','rejected'];
export const isTemplateConfigured=review=>review?.current.decision==='ready_for_conversion'&&review.current.sections.length>0;
const archiveKey=id=>'archives/'+id+'.zip';
const reviewKey=id=>'reviews/'+id+'.json';
const validId=id=>typeof id==='string'&&/^[a-f0-9]{64}$/.test(id);
const secret=/(?:-----BEGIN [A-Z ]*PRIVATE KEY-----|sk_(?:live|test)_[a-z0-9]{12,}|sk-(?:proj-)?[a-z0-9_-]{20,}|gh[pousr]_[a-z0-9]{20,}|github_pat_[a-z0-9_]{20,}|AKIA[A-Z0-9]{16})/i;
function plainText(value,max,required=false){
 if(typeof value!=='string'||Buffer.byteLength(value)>max||/[\x00-\x1f\x7f<>]/.test(value)||secret.test(value))fail('Invalid template text.');
 const clean=value.trim();
 if(required&&!clean)fail('Complete the required template fields.');
 return clean;
}
export function normalizeTemplateReview(input){
 if(!input||typeof input!=='object'||Array.isArray(input)||Object.keys(input).some(k=>!fields.includes(k))||requiredFields.some(k=>!Object.hasOwn(input,k)))fail('Invalid configuration fields.');
 if(!Number.isSafeInteger(input.revision)||input.revision<0||input.revision>=Number.MAX_SAFE_INTEGER)fail('Invalid configuration revision.');
 // Older drafts and withdrawals stay inactive. A new configuration needs only
 // the technical mapping, with no statement about the origin of the source.
 const {decision='ready_for_conversion',note:rawNote=''}=input;
 if(!REVIEW_OPTIONS.categories.includes(input.category)||!REVIEW_OPTIONS.styles.includes(input.style)||!decisions.includes(decision))fail('Invalid template classification.');
 if(!Array.isArray(input.sections)||input.sections.length>REVIEW_OPTIONS.sections.length||new Set(input.sections).size!==input.sections.length||input.sections.some(value=>!REVIEW_OPTIONS.sections.includes(value)))fail('Invalid template sections.');
 const name=plainText(input.name,120,true),note=plainText(rawNote,1000);
 if(decision==='ready_for_conversion'&&!input.sections.length)fail('Select at least one section.');
 if(decision==='rejected'&&!note)fail('Record a rejection reason.');
 return {revision:input.revision,name,category:input.category,style:input.style,
  sections:REVIEW_OPTIONS.sections.filter(value=>input.sections.includes(value)),decision,note};
}

async function loadArchive(store,id){
 if(!validId(id))fail('Invalid template import reference.');
 // The source is private. Never send it to the browser or evaluate it.
 const {data,metadata}=await store.getWithMetadata(archiveKey(id),{type:'arrayBuffer'})||{};
 if(!data)fail('Template import not found.',404);
 const project=metadata?.inspection==='project-zip-v2';
 if(!(data instanceof ArrayBuffer)||data.byteLength>(project?PROJECT_LIMITS:IMPORT_LIMITS).archiveBytes||metadata?.status!=='quarantined'||metadata?.sha256!==id||!['static-zip-v1','project-zip-v2'].includes(metadata?.inspection))fail('Import metadata unavailable.',503);
 if(metadata.analysisSha256!==undefined&&(!project||!validId(metadata.analysisSha256)||
    !Number.isSafeInteger(metadata.sourceBytes)||metadata.sourceBytes<22||metadata.sourceBytes>PROJECT_LIMITS.sourceBytes||
    !Number.isSafeInteger(metadata.sourceEntries)||metadata.sourceEntries<metadata.fileCount||metadata.sourceEntries>PROJECT_LIMITS.sourceEntries))fail('Stored archive integrity check failed.',409);
 let report;
 try{report=inspectTemplateArchive(new Uint8Array(data),{includeInventory:true,profile:project?'project':'static'})}catch{fail('Stored archive integrity check failed.',409)}
 const expected=project&&metadata.analysisSha256!==undefined?metadata.analysisSha256:id;
 if(report.sha256!==expected||report.archiveBytes!==metadata.archiveBytes||report.expandedBytes!==metadata.expandedBytes||report.entrypoint!==metadata.entrypoint||report.fileCount!==metadata.fileCount)fail('Stored archive integrity check failed.',409);
 return report;
}
async function loadRecord(store,id){
 const entry=await store.getWithMetadata(reviewKey(id),{type:'json'});
 if(!entry)return null;
 const row=entry.data;
 if(!entry.etag||row?.schemaVersion!==1||row.archiveId!==id||!Number.isSafeInteger(row.revision)||row.revision<1||row.current?.revision!==row.revision||!Array.isArray(row.history)||row.history.length>10)fail('Review record unavailable.',503);
 // An absent stored decision must never default to a configured template.
 const history=[row.current,...row.history];
 for(let i=0;i<history.length;i++){
  const item=history[i];
  if(!item||!decisions.includes(item.decision)||typeof item.note!=='string'||item.revision!==row.revision-i||!Number.isFinite(Date.parse(item.reviewedAt))||!validId(item.reviewerHash))fail('Review record unavailable.',503);
  try{normalizeTemplateReview(Object.fromEntries(fields.map(field=>[field,item[field]])))}catch{fail('Review record unavailable.',503)}
 }
 return entry;
}
function project(row){
 if(!row)return null;
 // Project only the configuration. Legacy records may contain sensitive
 // references that belong neither in the form nor in a new submission.
 const {revision,name,category,style,sections,decision,reviewedAt}=row.current;
 const current={revision,name,category,style,sections,decision,reviewedAt};
 return {revision:row.revision,current,history:row.history.map(item=>({revision:item.revision,decision:item.decision,reviewedAt:item.reviewedAt})),runtimeEligible:false};
}
export async function templateReviewDetail(store,id){
 const report=await loadArchive(store,id),previous=await loadRecord(store,id);
 return {id,inventory:report.inventory,review:project(previous?.data),options:REVIEW_OPTIONS,runtimeEligible:false};
}
export async function saveTemplateReview(store,id,input,actor,clock=Date.now){
 const review=normalizeTemplateReview(input);
 await loadArchive(store,id);
 const previous=await loadRecord(store,id);
 if(review.revision!==(previous?.data.revision||0))fail('Configuration changed. Reload before saving.',409);
 const revision=review.revision+1;
 const record={schemaVersion:1,archiveId:id,revision,current:{...review,revision,reviewedAt:new Date(clock()).toISOString(),reviewerHash:createHash('sha256').update(actor.id).digest('hex')},
  history:previous?[previous.data.current,...previous.data.history].slice(0,10):[]};
 const saved=await store.setJSON(reviewKey(id),record,previous?{onlyIfMatch:previous.etag}:{onlyIfNew:true});
 if(!saved.modified)fail('Configuration changed. Reload before saving.',409);
 return project(record);
}
