import test from 'node:test';
import assert from 'node:assert/strict';
import {templateConfigs,templateVisualStyle} from '../../src/templateData.ts';
import {TEMPLATE_CATALOG,FACTORY_FEATURES,FACTORY_SECTIONS,FACTORY_LAYOUTS,FACTORY_STYLES} from '../../shared/builder-capabilities.mjs';
import {getNativeTemplate,getFactoryTemplateResources,describeFactoryTemplateResources,TEMPLATE_LIBRARY_REVISION} from '../../shared/template-library.mjs';

test('resource registry preserves all storefront template identities and exact default capabilities',()=>{
 const resources=getFactoryTemplateResources();
 assert.equal(resources.revision,TEMPLATE_LIBRARY_REVISION);
 assert.deepEqual(Object.keys(TEMPLATE_CATALOG),templateConfigs.map(t=>t.slug));
 assert.equal(new Set(resources.templates.map(t=>t.slug)).size,templateConfigs.length);
 for(const t of templateConfigs){
  const profile=getNativeTemplate(t.slug);
  const defaultStyle=templateVisualStyle(t.category);
  assert.deepEqual(TEMPLATE_CATALOG[t.slug],{category:t.category,name:t.name});
  assert.deepEqual(profile,{slug:t.slug,category:t.category,name:t.name,
   defaultStyle:defaultStyle[0].toUpperCase()+defaultStyle.slice(1),
   defaults:{products:t.items.some(i=>i.type==='product'),services:t.items.some(i=>i.type!=='product'),
   cart:t.cartEnabled,bookings:t.bookingEnabled,calendar:t.bookingEnabled}});
 }
});

test('registry exposes only existing configuration controls, no uploaded or mixed executable resources',()=>{
 const resources=getFactoryTemplateResources();
 assert.deepEqual(resources.nativeControls,{styles:FACTORY_STYLES,customLayouts:FACTORY_LAYOUTS,sections:FACTORY_SECTIONS,features:FACTORY_FEATURES});
 assert.equal(resources.crossTemplateComponents,false);
 assert.equal(resources.crossTemplateAnimations,false);
 assert.equal(resources.importedTemplates,false);
 assert.equal(resources.templates.every(t=>Object.keys(t).sort().join(',')==='category,defaultStyle,defaults,name,slug'),true);
 assert.throws(()=>{resources.templates[0].defaults.cart=false},TypeError);
 assert.throws(()=>{TEMPLATE_CATALOG['brisa-cocina'].name='changed'},TypeError);
});

test('unknown, inherited and malformed template IDs do not resolve to a resource',()=>{
 for(const value of ['','unknown-template','constructor','toString','__proto__','/templates/brisa-cocina',null,{},['brisa-cocina']])
  assert.equal(getNativeTemplate(value),null);
 assert.equal(getNativeTemplate('brisa-cocina').slug,'brisa-cocina');
});

test('Factory guidance separates default commercial capabilities from authorization and acknowledges present limits',()=>{
 const guidance=describeFactoryTemplateResources();
 for(const t of templateConfigs) assert.ok(guidance.includes(t.slug));
 for(const style of FACTORY_STYLES) assert.ok(guidance.includes(style));
 assert.match(guidance,/not business facts or permission/);
 assert.match(guidance,/composition are not available/);
 assert.doesNotMatch(guidance,/555-01|employee:|https?:/);
});
