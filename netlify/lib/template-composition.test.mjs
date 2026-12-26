import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {getNativeTemplate,getFactoryTemplateResources,describeFactoryTemplateResources} from "../../shared/template-library.mjs";
import {getNativeCompositionCandidates,validateTemplateComposition,resolveTemplateComposition,TEMPLATE_COMPOSITION_SCHEMA_VERSION,TEMPLATE_COMPOSITION_REVISION} from "../../shared/template-composition.mjs";

const base="northline-barber";
const about={slot:"about",resourceId:"about-minimal-v1",sourceTemplateSlug:"balance-wellness"};
const gallery={slot:"gallery",resourceId:"gallery-luxury-v1",sourceTemplateSlug:"isla-living"};
const manifest=(selections=[about,gallery],overrides={})=>({
  schemaVersion:TEMPLATE_COMPOSITION_SCHEMA_VERSION,
  revision:TEMPLATE_COMPOSITION_REVISION,
  baseTemplateSlug:base,
  selections:structuredClone(selections),
  ...overrides,
});

test("legacy pages do not acquire a composition or change their default resource",()=>{
  for(const input of [undefined,null]){
    assert.equal(validateTemplateComposition(input,base),null);
    assert.equal(resolveTemplateComposition(input,base),null);
  }
  assert.deepEqual(resolveTemplateComposition(manifest([]),base).sections,{});
  assert.equal(getNativeTemplate(base).defaultStyle,"Modern");
});

test("two distinct source templates resolve deterministically to fixed renderer resources",()=>{
  const input=manifest([gallery,about]),original=structuredClone(input);
  const resolved=resolveTemplateComposition(input,base);
  assert.deepEqual(input,original);
  assert.deepEqual(resolved.manifest,manifest());
  assert.equal(resolved.sections.about.renderer,"template-story");
  assert.equal(resolved.sections.about.visualStyle,"minimal");
  assert.equal(resolved.sections.gallery.renderer,"template-gallery");
  assert.equal(resolved.sections.gallery.visualStyle,"luxury");
  assert.deepEqual(validateTemplateComposition(JSON.parse(JSON.stringify(resolved.manifest)),base),resolved.manifest);
  assert.deepEqual(Object.keys(resolved.manifest),["schemaVersion","revision","baseTemplateSlug","selections"]);
  assert.deepEqual(Object.keys(resolved.manifest.selections[0]),["slot","resourceId","sourceTemplateSlug"]);
});

test("candidate IDs, source profiles and renderer anchors match existing native sources",()=>{
  const catalog=getNativeCompositionCandidates();
  const layout=readFileSync(new URL("../../src/TemplateLayout.tsx",import.meta.url),"utf8");
  const css=readFileSync(new URL("../../src/template-preview.css",import.meta.url),"utf8");
  assert.equal(catalog.enabled,false);
  assert.equal(new Set(catalog.resources.map(resource=>resource.id)).size,catalog.resources.length);
  for(const resource of catalog.resources){
    assert.ok(catalog.slots.includes(resource.slot));
    assert.ok(layout.includes('className="'+resource.renderer+'"'));
    assert.ok(css.includes(".template-site.visual-"+resource.visualStyle+" ."+resource.renderer));
    for(const slug of resource.sourceTemplates){
      assert.equal(getNativeTemplate(slug).defaultStyle.toLowerCase(),resource.visualStyle);
      const row={slot:resource.slot,resourceId:resource.id,sourceTemplateSlug:slug};
      assert.equal(resolveTemplateComposition(manifest([row]),base).sections[resource.slot],resource);
    }
  }
});

test("revisions, exact base identity and custom/unknown templates fail closed",()=>{
  for(const input of [
    manifest(undefined,{schemaVersion:"1"}),
    manifest(undefined,{schemaVersion:2}),
    manifest(undefined,{revision:"native-sections-v2"}),
    manifest(undefined,{baseTemplateSlug:"aura-beauty"}),
    manifest(undefined,{baseTemplateSlug:""}),
    manifest(undefined,{baseTemplateSlug:"constructor"}),
  ])assert.throws(()=>validateTemplateComposition(input,base),/Invalid template composition/);
  for(const wrong of ["","custom","constructor","__proto__",null,undefined,["northline-barber"],"aura-beauty"]){
    assert.throws(()=>validateTemplateComposition(manifest(),wrong),/Invalid template composition/);
  }
});

test("duplicate, mismatched and unknown resources or slots cannot be composed",()=>{
  for(const selections of [
    [about,about],[about,gallery,gallery],[{...about,slot:"catalog"}],
    [{...about,resourceId:gallery.resourceId}],[{...about,resourceId:"constructor"}],
    [{...about,resourceId:"__proto__"}],[{...about,resourceId:"https://example.invalid/renderer.js"}],
    [{...about,sourceTemplateSlug:"aura-beauty"}],[{...about,sourceTemplateSlug:"unknown"}],
    [{...about,sourceTemplateSlug:"toString"}],[{...about,sourceTemplateSlug:["balance-wellness"]}],
    [{...about,resourceId:"motion-unknown"}],[null],new Array(1),
  ])assert.throws(()=>validateTemplateComposition(manifest(selections),base),/Invalid template composition/);
});

test("arbitrary content, executable payloads, permissions and inherited fields are rejected",()=>{
  for(const key of ["html","css","script","url","animation","features","business","payments","catalog","team","credentials"]){
    assert.throws(()=>validateTemplateComposition(manifest(undefined,{[key]:"untrusted"}),base),/manifest fields/);
    assert.throws(()=>validateTemplateComposition(manifest([{...about,[key]:"untrusted"}]),base),/selection fields/);
  }
  const input=manifest();
  for(const bad of [{},[],false,1,"{}",Object.create(input),JSON.parse(JSON.stringify(input).replace('"schemaVersion":1','"__proto__":{},"schemaVersion":1'))]){
    assert.throws(()=>validateTemplateComposition(bad,base),/manifest fields/);
  }
  const withAccessor=manifest();
  Object.defineProperty(withAccessor,"revision",{get(){throw Error("must not execute getter");}});
  assert.throws(()=>validateTemplateComposition(withAccessor,base),/manifest fields/);
  assert.throws(()=>validateTemplateComposition(manifest(undefined,{selections:{about}}),base),/selection limit/);
});

test("registry and validated resource identities are immutable and contain no source business data",()=>{
  const result=resolveTemplateComposition(manifest(),base),registry=getNativeCompositionCandidates();
  for(const value of [registry,registry.resources,registry.slots,registry.resources[0],registry.resources[0].sourceTemplates,result,result.manifest,result.manifest.selections,result.manifest.selections[0],result.sections]){
    assert.ok(Object.isFrozen(value));
  }
  assert.throws(()=>{result.sections.about.renderer="eval"},TypeError);
  assert.doesNotMatch(JSON.stringify(result),/https?:|555-01|employeeId|assetKey|price|bookings|payment/i);
});

test("planning contract cannot silently enable cross-template functionality",()=>{
  assert.equal(getNativeCompositionCandidates().enabled,false);
  const available=getFactoryTemplateResources();
  assert.equal(available.crossTemplateComponents,false);
  assert.equal(available.crossTemplateAnimations,false);
  assert.equal(available.importedTemplates,false);
  assert.equal(Object.hasOwn(available,"composition"),false);
  assert.match(describeFactoryTemplateResources(),/composition are not available/);
});


test('new motion resource IDs are immutable, composable and never accept motion code or parameters',()=>{
  const old=resolveTemplateComposition(manifest(),base);
  assert.equal(old.sections.about.motionPreset,undefined);assert.equal(old.sections.gallery.motionPreset,undefined);
  const selections=[
    {slot:'about',resourceId:'about-luxury-editorial-motion-v1',sourceTemplateSlug:'aura-beauty'},
    {slot:'gallery',resourceId:'gallery-luxury-image-motion-v1',sourceTemplateSlug:'isla-living'},
  ];
  const resolved=resolveTemplateComposition(manifest(selections),base);
  assert.equal(resolved.sections.about.motionPreset,'editorial-image-reveal-v1');
  assert.equal(resolved.sections.gallery.motionPreset,'gallery-image-reveal-v1');
  assert.deepEqual(resolved.manifest.selections,selections);
  for(const selection of selections)for(const field of ['motionPreset','animation','duration','url','css','script'])
    assert.throws(()=>validateTemplateComposition(manifest([{...selection,[field]:'arbitrary'}]),base),/selection fields/);
  const css=readFileSync(new URL('../../src/template-preview.css',import.meta.url),'utf8');
  const layout=readFileSync(new URL('../../src/TemplateLayout.tsx',import.meta.url),'utf8');
  assert.match(layout,/data-template-composition-motion':resource.motionPreset/);
  assert.match(css,/@media \(prefers-reduced-motion: no-preference\)\s*\{\s*@supports \(\(animation-timeline: view\(\)\) and \(animation-range: entry\)\)/);
  for(const resource of Object.values(resolved.sections)){
    assert.ok(css.includes('data-template-composition-motion="'+resource.motionPreset+'"'));
    assert.ok(Object.isFrozen(resource));
  }
});
