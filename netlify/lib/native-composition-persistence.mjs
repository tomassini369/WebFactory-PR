import {isDeepStrictEqual} from 'node:util';
import {validateTemplateComposition} from '../../shared/template-composition.mjs';

// One canonical private manifest. The public field is derived from it by
// the server, never accepted as an alternate input or stored authority.
function withoutComposition(design) {
  const result={...design};
  delete result.composition;
  delete result.publishedComposition;
  return result;
}

export function writeSiteComposition(design,value) {
  const result=withoutComposition(design);
  try {
    const manifest=validateTemplateComposition(value,result.templateSlug||'');
    if(manifest?.selections.length)result.composition=manifest;
  } catch(error) {
    throw Object.assign(error,{status:400});
  }
  return result;
}

// Historical corruption or a removed/incompatible resource must not break
// storefronts or prevent other existing site operations.
export function readSiteComposition(design) {
  try{return writeSiteComposition(design,design?.composition)}
  catch{return withoutComposition(design)}
}

export function publicSiteComposition(design) {
  const {composition,...result}=readSiteComposition(design);
  return composition?{...result,publishedComposition:composition}:result;
}

// Omitted means preserve on the same base, null or empty means explicitly
// reset, and changing bases without a replacement drops the old manifest.
export function updateSiteComposition(design,incoming,previousDesign) {
  if(Object.hasOwn(incoming||{},'composition'))return writeSiteComposition(design,incoming.composition);
  return design.templateSlug===previousDesign?.templateSlug
    ? writeSiteComposition(design,readSiteComposition(previousDesign).composition)
    : writeSiteComposition(design,null);
}

// Last-line integrity check for other canonical site writers that spread a
// prior design. Only an unchanged prior selection may be dropped implicitly
// on a base change; a different invalid replacement is rejected.
export function prepareCompositionForSave(design,previousDesign) {
  if(!design)return design;
  if(previousDesign && isDeepStrictEqual(design.composition,previousDesign.composition)){
    if(design.templateSlug!==previousDesign.templateSlug)return writeSiteComposition(design,null);
    return readSiteComposition(design);
  }
  return writeSiteComposition(design,design.composition);
}
