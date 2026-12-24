import {getNativeTemplate} from "./template-library.mjs";

// Internal candidate contract, NOT an enabled Factory AI or Builder feature.
// Keep these IDs and their meanings immutable. A changed resource requires a
// new ID/revision; existing tenant manifests must not be silently remapped.
// The corresponding sections already exist in TemplateLayout and the native
// visual CSS. Section-scoped rendering and validated storage are wired to
// the existing publication workflow; AI selection remains disabled until QA.
export const TEMPLATE_COMPOSITION_SCHEMA_VERSION = 1;
export const TEMPLATE_COMPOSITION_REVISION = "native-sections-v1";
const slots = Object.freeze(["about","gallery"]);
const candidates = Object.freeze([
  Object.freeze({
    id:"about-luxury-v1",slot:"about",renderer:"template-story",visualStyle:"luxury",
    sourceTemplates:Object.freeze(["aura-beauty","isla-living"]),
  }),
  Object.freeze({
    id:"about-minimal-v1",slot:"about",renderer:"template-story",visualStyle:"minimal",
    sourceTemplates:Object.freeze(["balance-wellness","summit-advisory"]),
  }),
  Object.freeze({
    id:"gallery-luxury-v1",slot:"gallery",renderer:"template-gallery",visualStyle:"luxury",
    sourceTemplates:Object.freeze(["aura-beauty","isla-living"]),
  }),
  // New resource identities; existing v1 IDs retain their exact behavior.
  // Motion is a code-owned, optional progressive enhancement, not a caller
  // parameter, imported animation, stylesheet, or executable script.
  Object.freeze({
    id:"about-luxury-editorial-motion-v1",slot:"about",renderer:"template-story",visualStyle:"luxury",
    motionPreset:"editorial-image-reveal-v1",
    sourceTemplates:Object.freeze(["aura-beauty","isla-living"]),
  }),
  Object.freeze({
    id:"gallery-luxury-image-motion-v1",slot:"gallery",renderer:"template-gallery",visualStyle:"luxury",
    motionPreset:"gallery-image-reveal-v1",
    sourceTemplates:Object.freeze(["aura-beauty","isla-living"]),
  }),
]);
const byId = Object.freeze(Object.fromEntries(candidates.map(resource=>[resource.id,resource])));

export function getNativeCompositionCandidates() {
  return Object.freeze({
    schemaVersion:TEMPLATE_COMPOSITION_SCHEMA_VERSION,
    revision:TEMPLATE_COMPOSITION_REVISION,
    enabled:false,
    slots,
    resources:candidates,
  });
}

function exactRecord(value,fields) {
  if(!value||typeof value!=="object"||Array.isArray(value))return false;
  const proto=Object.getPrototypeOf(value);
  if(proto!==Object.prototype&&proto!==null)return false;
  const keys=Reflect.ownKeys(value);
  return keys.length===fields.length&&fields.every(key=>
    Object.hasOwn(value,key)&&Object.hasOwn(Object.getOwnPropertyDescriptor(value,key),"value")
  );
}

function invalid(reason) {
  // The error is deliberately bounded and never returns untrusted strings.
  throw new Error("Invalid template composition: "+reason+".");
}

/**
 * Canonicalize an exact, data-only manifest against a trusted selected base.
 * Null/omitted preserves legacy pages. A manifest with no selections means use
 * the base as-is. This function never chooses a base, enables commerce, copies
 * samples or accepts HTML, CSS, media, executable code, URLs or arbitrary IDs.
 * It validates CANDIDATE selections; this does not constitute runtime approval.
 */
export function validateTemplateComposition(value,expectedBase) {
  if(value===null||value===undefined)return null;
  if(!getNativeTemplate(expectedBase))invalid("base is not a native template");
  if(!exactRecord(value,["schemaVersion","revision","baseTemplateSlug","selections"]))invalid("manifest fields");
  if(value.schemaVersion!==TEMPLATE_COMPOSITION_SCHEMA_VERSION||value.revision!==TEMPLATE_COMPOSITION_REVISION)invalid("unsupported revision");
  if(value.baseTemplateSlug!==expectedBase)invalid("base mismatch");
  if(!Array.isArray(value.selections)||value.selections.length>slots.length)invalid("selection limit");
  const seen=new Set(),selections=[];
  for(const row of value.selections){
    if(!exactRecord(row,["slot","resourceId","sourceTemplateSlug"]))invalid("selection fields");
    if(!slots.includes(row.slot)||seen.has(row.slot))invalid("unknown or duplicate slot");
    if(typeof row.resourceId!=="string"||!Object.hasOwn(byId,row.resourceId))invalid("unknown resource");
    const resource=byId[row.resourceId];
    if(resource.slot!==row.slot)invalid("incompatible slot");
    if(typeof row.sourceTemplateSlug!=="string"||!resource.sourceTemplates.includes(row.sourceTemplateSlug))invalid("incompatible source template");
    const source=getNativeTemplate(row.sourceTemplateSlug);
    if(!source||source.defaultStyle.toLowerCase()!==resource.visualStyle)invalid("source registry mismatch");
    seen.add(row.slot);
    selections.push(Object.freeze({slot:row.slot,resourceId:resource.id,sourceTemplateSlug:source.slug}));
  }
  selections.sort((left,right)=>slots.indexOf(left.slot)-slots.indexOf(right.slot));
  return Object.freeze({
    schemaVersion:TEMPLATE_COMPOSITION_SCHEMA_VERSION,
    revision:TEMPLATE_COMPOSITION_REVISION,
    baseTemplateSlug:expectedBase,
    selections:Object.freeze(selections),
  });
}

/** Resolve IDs to trusted renderer descriptors, not to caller-supplied code. */
export function resolveTemplateComposition(value,expectedBase) {
  const manifest=validateTemplateComposition(value,expectedBase);
  if(!manifest)return null;
  return Object.freeze({
    manifest,
    sections:Object.freeze(Object.fromEntries(manifest.selections.map(row=>[
      row.slot,byId[row.resourceId],
    ]))),
  });
}
