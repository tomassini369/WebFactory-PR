import { z } from 'zod';
import { isDeepStrictEqual } from 'node:util';
import { factoryDesignOptions } from '../functions/builder-ai.mjs';
import { clientOAuthStore } from './client-store.mjs';
import { previewApprovedTemplateRecipe } from './approved-template-resources.mjs';
import { hash, key, oauthError } from './chatgpt-oauth.mjs';

const color = z.string().regex(/^#[a-fA-F0-9]{6}$/);
const theme = z.object({
  templateSlug:z.enum(['',...factoryDesignOptions.templates]),
  style:z.enum(factoryDesignOptions.styles),
  primary:color, secondary:color,
}).strict();
const actionId=z.string().regex(/^[a-f0-9-]{36}$/);
export const restoreFields=z.object({revision:z.number().int().nonnegative(),actionId,design:theme}).strict();

function project(d) {
  if (!d) return null;
  const parsed=theme.safeParse({templateSlug:d.templateSlug ?? '',style:d.style ?? 'Modern',
    primary:d.primary ?? '#0B1529',secondary:d.secondary ?? '#3C86F6'});
  return parsed.success ? parsed.data : null;
}

async function historyItem(db,grant,user,site,id) {
  if (grant.platform || !actionId.safeParse(id).success) return null;
  const p=await db.get(key('proposals',id),{type:'json'});
  if (!p || p.id!==id || p.userId!==user.id || p.grantId!==grant.id || p.siteId!==site.siteId ||
      p.status!=='executed' || p.result?.verified!==true || p.result?.proposalId!==id ||
      !['update_design','redesign','restore_design'].includes(p.operation)) return null;
  const before=project(p.currentState?.design),after=project(p.proposedState?.design);
  if (!before || !after || isDeepStrictEqual(before,after)) return null;
  return {actionId:id,finishedAt:p.finishedAt,before,after};
}

export async function checkRestore(grant,user,site,input) {
  const entry=await historyItem(clientOAuthStore(),grant,user,site,input.actionId);
  if (!entry || !isDeepStrictEqual(entry.before,input.design) || site.revision!==input.revision)
    throw oauthError('Design history unavailable or changed.',409);
}

export function restorePatch(site,input) {
  if (site.revision!==input.revision) throw oauthError('Refresh design history.',409);
  const {templateSlug}=input.design;
  const design={...site.design,...input.design};
  if (templateSlug!==site.design.templateSlug) {
  // A manifest is pinned to its base; do not carry it into another design.
  delete design.composition;
  delete design.publishedComposition;
    Object.assign(design,{mode:templateSlug?'template_base':'custom',templateRoute:templateSlug?'/templates/'+templateSlug:'',
      preserveTemplateStructure:!!templateSlug,templateName:'',templateCategory:''});
  }
  return {design};
}

export function registerDesignHistory({tool,siteId,access,user,grant,preview,fields}) {
  tool('wf_design_history','Previous verified template, style and color changes from this business connection. For restoration use before, actionId and current revision. Follow nextOffset even if the page is empty.',
    z.object({siteId,offset:z.number().int().min(0).default(0)}).strict(),async args=>{
      const {site}=await access(args,'website');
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

