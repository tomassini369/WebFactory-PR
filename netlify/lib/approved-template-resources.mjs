import {getNativeTemplate} from '../../shared/template-library.mjs';
import {isDeepStrictEqual} from 'node:util';
import {readSiteComposition} from './native-composition-persistence.mjs';
import {templateImportStore} from './template-import-store.mjs';
import {readActiveNativeTemplate} from './template-import-release.mjs';

// Rollout boundary: isolated Deploy Previews may exercise selection; the
// production runtime requires an explicit future enablement. No uploads or
// administrative operations are exposed through this reader.
export function approvedTemplateRecipesEnabled(){
 const mode=globalThis.Netlify?.context?.deploy?.context;
 const configured=globalThis.Netlify?.env?.get('WEBFACTORY_APPROVED_TEMPLATE_RECIPES')??process.env.WEBFACTORY_APPROVED_TEMPLATE_RECIPES;
 return configured==='false'?false:mode==='deploy-preview'||mode==='production'&&configured==='true';
}
const referencePattern=/^native:([a-f0-9]{64}):([a-f0-9]{64})$/;
export const isApprovedRecipeReference=reference=>typeof reference==='string'&&referencePattern.test(reference);
const fail=(message,status=400)=>{throw Object.assign(new Error(message),{status})};
const options=({enabled=approvedTemplateRecipesEnabled(),getStore=templateImportStore}={})=>({enabled,getStore});
function project(row){
 const base=getNativeTemplate(row.design.templateSlug);
 if(!base)fail('Approved native recipe unavailable.',503);
 return {
  reference:'native:'+row.archiveId+':'+row.version,
  name:base.name,category:row.category,templateSlug:base.slug,style:row.design.style,
  sections:(row.design.composition?.selections||[]).map(({slot,resourceId,sourceTemplateSlug})=>({slot,resourceId,sourceTemplateSlug})),
  design:row.design,sourceBehavior:'not_imported'
 };
}
export async function listApprovedTemplateRecipes({offset=0,category=''}={},deps={}){
 const {enabled,getStore}=options(deps);
 if(!Number.isInteger(offset)||offset<0||offset>1000||typeof category!=='string'||category.length>80)fail('Invalid recipe search.');
 if(!enabled)return {enabled:false,recipes:[],nextOffset:null,unavailable:false};
 const store=getStore(),recipes=[];let index=0,scanned=0,checked=0,unavailable=false;
 const pageResult=nextOffset=>({enabled:true,recipes,nextOffset,unavailable});
 for await(const page of store.list({prefix:'releases/',paginate:true})){
  for(const blob of page.blobs||[]){
   if(index<offset){index++;continue}
   // Bound expensive ZIP integrity checks and metadata scans per request.
   if(index>=1000)return pageResult(null);
   if(scanned>=24||checked>=8)return pageResult(index);
   index++;scanned++;
   const match=/^releases\/([a-f0-9]{64})\.json$/.exec(blob.key);
   if(!match)continue;
   checked++;
   try{
    const row=await readActiveNativeTemplate(store,match[1]);
    if(row&&(!category||row.category===category))recipes.push(project(row));
   }catch{unavailable=true}
  }
 }
 return pageResult(null);
}
export async function resolveApprovedTemplateRecipe(reference,deps={}){
 const {enabled,getStore}=options(deps),match=typeof reference==='string'&&referencePattern.exec(reference);
 if(!match)fail('Invalid approved recipe reference.');
 if(!enabled)fail('Approved template recipes are not available on this deployment.',409);
 const row=await readActiveNativeTemplate(getStore(),match[1],match[2]);
 if(!row)fail('This template recipe is no longer active. Refresh the catalog.',409);
 return project(row);
}

// Compact model-facing descriptors intentionally exclude administrator names,
// notes, raw archive manifests and any business or commerce settings.
export function describeApprovedTemplateRecipe(row){
 return {reference:row.reference,name:row.name,category:row.category,templateSlug:row.templateSlug,style:row.style,sections:row.sections};
}
export async function selectOfferedTemplateRecipe(decoded,offered,{resolve=resolveApprovedTemplateRecipe}={}){
 if(!decoded||typeof decoded!=='object'||Array.isArray(decoded))return null;
 if(!Object.hasOwn(decoded,'recipeRef')||decoded.recipeRef===null||decoded.recipeRef==='')return null;
 if(!isApprovedRecipeReference(decoded.recipeRef)||!offered.some(row=>row.reference===decoded.recipeRef))fail('Factory AI selected a recipe outside the offered catalog.',409);
 // Do not trust an LLM's design fields or the offered snapshot after a long
 // model call: resolve the same exact candidate again against current approval.
 const selected=await resolve(decoded.recipeRef);
 if(selected.reference!==decoded.recipeRef)fail('Approved recipe changed.',409);
 return selected;
}

// Existing MCP preview tool supplies the already-authorized tenant site.
// This projection is read-only and does not include mutable business data.
export async function previewApprovedTemplateRecipe(site,reference,deps={}){
 const selected=await resolveApprovedTemplateRecipe(reference,deps);
 const before=readSiteComposition(site.design||{});
 const changes=['templateSlug','style','composition'].flatMap(field=>{
  const previous=before[field]??null,next=selected.design[field]??null;
  return isDeepStrictEqual(previous,next)?[]:[{section:'design',field,before:previous,after:next}];
 });
 return {revision:site.revision,recipeRef:selected.reference,design:selected.design,changes,previewOnly:true,sourceBehavior:'not_imported'};
}
