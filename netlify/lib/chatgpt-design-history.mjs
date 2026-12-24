import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { getNativeTemplate } from '../../shared/template-library.mjs';
import { getNativeCompositionCandidates,validateTemplateComposition } from '../../shared/template-composition.mjs';
import { normalizeTemplateOverrides } from '../../shared/template-overrides.mjs';
import { writeSiteComposition } from './native-composition-persistence.mjs';
import { factoryDesignOptions } from '../functions/builder-ai.mjs';
import { clientOAuthStore } from './client-store.mjs';
import { previewApprovedTemplateRecipe } from './approved-template-resources.mjs';
import { hash, key, oauthError } from './chatgpt-oauth.mjs';

const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const candidates=getNativeCompositionCandidates();
const nativeComposition=z.object({
  schemaVersion:z.literal(candidates.schemaVersion),revision:z.literal(candidates.revision),
  baseTemplateSlug:z.enum(factoryDesignOptions.templates),
  selections:z.array(z.object({
    slot:z.enum(candidates.slots),resourceId:z.enum(candidates.resources.map(resource=>resource.id)),
    sourceTemplateSlug:z.enum(factoryDesignOptions.templates)
  }).strict()).max(candidates.slots.length)
}).strict();
const theme = z.object({
  templateSlug:z.enum(['',...factoryDesignOptions.templates]),
  style:z.enum(factoryDesignOptions.styles),
  primary:color, secondary:color,
  // Optional for legacy clients. New history always projects both fields,
  // including null/empty to distinguish reset from omission.
  templateOverrides:z.array(z.enum(['style','primary','secondary'])).max(3).optional(),
  composition:nativeComposition.nullable().optional(),
}).strict();
const actionId=z.string().regex(/^[a-f0-9-]{36}$/);
export const restoreFields=z.object({revision:z.number().int().nonnegative(),actionId,design:theme}).strict();

function project(d) {
  if (!d) return null;
  const parsed=theme.safeParse({templateSlug:d.templateSlug ?? '',style:d.style ?? 'Modern',
    primary:d.primary ?? '#0B1529',secondary:d.secondary ?? '#3C86F6'});
  if(!parsed.success)return null;
  try{
    const composition=validateTemplateComposition(d.composition,parsed.data.templateSlug);
    return {...parsed.data,templateOverrides:normalizeTemplateOverrides(d.templateOverrides),
      composition:composition?.selections.length?composition:null};
  }catch{return null}

}

async function historyItem(db,grant,user,site,id) {
  if (grant.platform || !actionId.safeParse(id).success) return null;
  const p=await db.get(key('proposals',id),{type:'json'});
  if (!p || p.id!==id || p.userId!==user.id || p.grantId!==grant.id || p.siteId!==site.siteId ||
      p.status!=='executed' || p.result?.verified!==true || p.result?.proposalId!==id ||
      p.result.siteId!==site.siteId || p.result.userId!==user.id || p.result.action!==p.operation ||
      !isDeepStrictEqual(p.result.before,p.currentState) || !isDeepStrictEqual(p.result.after,p.proposedState) ||
      !['update_design','redesign','restore_design'].includes(p.operation)) return null;
  const before=project(p.currentState?.design),after=project(p.proposedState?.design);
  if (!before || !after || isDeepStrictEqual(before,after)) return null;
  return {actionId:id,finishedAt:p.finishedAt,before,after};
}

export async function checkRestore(grant,user,site,input,membership) {
  if(grant.platform||grant.siteId!==site?.siteId||membership?.role!=='owner'||!grant.scopes.includes('webfactory.execute'))
    throw oauthError('Business owner Execute authorization required.',403);
  if(!['active','trialing','trial','complimentary'].includes(site.servicePlan?.subscriptionStatus))
    throw oauthError('An active plan is required to restore a design.',403);
  const entry=await historyItem(clientOAuthStore(),grant,user,site,input.actionId);
  const current=project(site.design),requested=theme.safeParse(input.design);
  if(!entry||!current||!requested.success||site.revision!==input.revision)
    throw oauthError('Design history unavailable or changed.',409);
  // Legacy four-field callers may only omit fields that are empty in both
  // snapshots. Never interpret omission as consent to remove a variant.
  for(const field of ['composition','templateOverrides']){
    if(Object.hasOwn(requested.data,field))continue;
    if(field==='composition'?(entry.before.composition||current.composition):
      (entry.before.templateOverrides.length||current.templateOverrides.length))
      throw oauthError('Refresh design history and include the exact composition and overrides.',409);
  }
  const next=project(requested.data);
  if(!next||!isDeepStrictEqual(next,entry.before))
    throw oauthError('Design history unavailable or changed.',409);
  return entry;
}

export function restorePatch(site,input) {
  if (site.revision!==input.revision) throw oauthError('Refresh design history.',409);
  const parsed=theme.safeParse(input.design),snapshot=parsed.success&&project(parsed.data);
  if(!snapshot)throw oauthError('Invalid historical design.');
  const {templateSlug,composition,...appearance}=snapshot;
  const design={...site.design,templateSlug,...appearance};
  if (templateSlug!==site.design?.templateSlug) {
    const base=getNativeTemplate(templateSlug);
    Object.assign(design,{mode:base?'template_base':'custom',templateRoute:base?'/templates/'+templateSlug:'',
      preserveTemplateStructure:!!base,templateName:base?.name||'',templateCategory:base?.category||''});
  }
  // Restore the exact native snapshot, including explicit absence of any
  // variants. Never consult or execute the original quarantined files.
  return {design:writeSiteComposition(design,composition)};
}

export function restoreDesignChanges(before,after) {
  const previous=project(before),next=project(after);
  if(!previous||!next)return [];
  return Object.keys(next).flatMap(field=>isDeepStrictEqual(previous[field],next[field])?[]:[
    {section:'design',field,before:previous[field],after:next[field]}
  ]);
}

export function registerDesignHistory({tool,siteId,access,user,grant,preview,fields}) {
  tool('wf_design_history','Previous verified template, style, colors, templateOverrides and native section composition changes from this business connection. For restoration use the complete before object including null composition and empty overrides, actionId and current revision. Follow nextOffset even if the page is empty. No imported source code.',
    z.object({siteId,offset:z.number().int().min(0).default(0)}).strict(),async args=>{
      const {site,membership}=await access(args,'website');
      if(grant.platform||membership.role!=='owner')throw oauthError('Business owner connection required.',403);
      const db=clientOAuthStore(),prefix='chatgpt/proposal-users/'+hash(user.id)+'/';
      const rows=[];
      let scanned=0;
      for await (const page of db.list({prefix,paginate:true})) for (const blob of page.blobs||[]) {
        if (scanned<args.offset) {scanned++;continue;}
        if (scanned>=args.offset+30) return {revision:site.revision,rows,nextOffset:scanned};
        scanned++;
        if (!blob.key.startsWith(prefix) || !blob.key.endsWith('.json')) continue;
        const item=await historyItem(db,grant,user,site,blob.key.slice(prefix.length,-5));
        if (item) rows.push(item);
      }
      return {revision:site.revision,rows,nextOffset:null};
    });
  tool('wf_preview_redesign','Preview Factory AI configuration changes without writing. Pass input for native edits OR recipeRef from wf_template_resources for a currently active approved native recipe. The recipe preview is design-only; for application use wf_redesign with input {revision,recipeRef,design:{}} and the exact confirmation phrase. Do not claim publication before a verified receipt. Returns configuration, not a rendered page.', 
    z.object({siteId,input:fields.optional(),recipeRef:z.string().max(140).optional()}).strict(),async args=>{
      const {site}=await access(args,'website');
      if(Boolean(args.input)===Boolean(args.recipeRef))throw oauthError('Provide either redesign input or one approved recipe reference.');
      if(args.recipeRef)return previewApprovedTemplateRecipe(site,args.recipeRef);
      if(args.input?.recipeRef!==undefined)throw oauthError('Pass recipeRef directly for a recipe preview.');
      const next=preview(site,args.input);
      const changes=[];
      for (const [section,keys] of Object.entries({
        business:['nameEn','nameEs','descriptionEn','descriptionEs','category'],
        design:['templateSlug','primary','secondary','style'],features:factoryDesignOptions.features
      })) for (const field of keys) {
        const before=site[section]?.[field]??null,after=next[section]?.[field]??null;
        if (!isDeepStrictEqual(before,after)) changes.push({section,field,before,after});
      }
      return {revision:site.revision,design:project(next.design),changes,templates:factoryDesignOptions.templates};
    });
}

