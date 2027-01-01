import test from 'node:test'
import assert from 'node:assert/strict'
import handler,{sanitizeFactoryProposal} from '../functions/builder-ai.mjs'
import {cleanupExpiredBuilderAssets} from './builder-draft-expiry.mjs'
test('conversational patch preserves unspecified design and rejects arbitrary fields',()=>{
 const result=sanitizeFactoryProposal({language:'es',reply:'¿Nombre?',design:{primary:'#112233',templateSlug:'made-up',style:'unknown'},business:{slug:'mi-negocio',password:'secret'},features:{calendar:true,admin:true},payments:{stripe:{connected:true},methods:{stripe:true}},removeCatalog:['known',null]}, {partial:true})
 assert.deepEqual(result.design,{primary:'#112233'})
 assert.equal(result.language,'es')
 assert.equal(result.business.slug,'mi-negocio')
 assert.equal(result.business.password,undefined)
 assert.deepEqual(result.features,{calendar:true})
 assert.deepEqual(result.payments,{methods:{stripe:true}})
 assert.deepEqual(result.removeCatalog,['known'])
})
test('an empty conversation patch does not reset existing template or colors',()=>assert.deepEqual(sanitizeFactoryProposal({reply:'Okay'},{partial:true}).design,{}))
test('cross origin request is denied before contacting the provider',async()=>{
 const res=await handler(new Request('https://example.invalid/api/builder-ai',{method:'POST',headers:{origin:'https://other.invalid'},body:'{}'}))
 assert.equal(res.status,403)
})
test('one word responses are accepted for conversation but not legacy prompt',async()=>{
 const old=await handler(new Request('https://example.invalid/api/builder-ai',{method:'POST',body:JSON.stringify({prompt:'Sí'})}))
 assert.equal(old.status,400)
 // Avoid invoking provider in the test: unset both provider env variables only for this invocation.
 const before=process.env.ANTHROPIC_API_KEY;delete process.env.ANTHROPIC_API_KEY
 try{const res=await handler(new Request('https://example.invalid/api/builder-ai',{method:'POST',body:JSON.stringify({mode:'conversation',prompt:'Sí'})}));assert.equal(res.status,503)}
 finally{if(before!==undefined)process.env.ANTHROPIC_API_KEY=before}
})
test('only expired staging keys are deleted; unknown or recent metadata survives',async()=>{
 const keys=['drafts/12345678901234567890/old','drafts/12345678901234567890/new','drafts/12345678901234567890/unknown','sites/123/file']
 const deleted=[];const now=Date.parse('2026-12-21T12:00:00Z')
 const store={async *list(){yield {blobs:keys.map(key=>({key}))}},async getMetadata(key){return {metadata:{uploadedAt:key.endsWith('/old')?'2026-12-19T12:00:00Z':key.endsWith('/new')?'2026-12-21T11:00:00Z':''}}},async delete(key){deleted.push(key)}}
 assert.equal(await cleanupExpiredBuilderAssets(store,now),1);assert.deepEqual(deleted,[keys[0]])
})

import {TEMPLATE_CATALOG,sanitizeDraftMusic} from '../../shared/builder-capabilities.mjs'
import {factoryDesignOptions} from '../functions/builder-ai.mjs'
test('AI and Builder use exactly the same registered template identities',()=>assert.deepEqual(factoryDesignOptions.templates,Object.keys(TEMPLATE_CATALOG)))
test('music staging enforces compatible template, scoped keys, and unique track IDs',()=>{
 const id='12345678901234567890',track={id:'track-1',title:'Fixture track',audioAssetKey:'drafts/'+id+'/song.mp3'},artist={design:{templateSlug:'sonido-vivo-artist'}}
 assert.deepEqual(sanitizeDraftMusic({tracks:[track]},id,artist),{tracks:[{...track,coverAssetKey:''}],autoplay:false,welcomeId:'track-1'})
 assert.throws(()=>sanitizeDraftMusic({tracks:[track]},id,{design:{templateSlug:'brisa-cocina'}}),/compatible/)
 assert.throws(()=>sanitizeDraftMusic({tracks:[{...track,audioAssetKey:'drafts/another-id/song.mp3'}]},id,artist),/Invalid/)
 assert.throws(()=>sanitizeDraftMusic({tracks:[track,track]},id,artist),/Duplicate/)
})

import {factoryDraftReadiness} from '../../shared/builder-capabilities.mjs'
test('readiness follows platform policy conditions and separates optional booking setup',()=>{
 const current={business:{name:'Fixture',contactName:'Owner',slug:'fixture',email:'owner@example.invalid'},features:{cart:false,form:true,bookings:false},payments:{methods:{inPerson:true}},policies:{}}
 assert.deepEqual(factoryDraftReadiness(current),{required:['privacy_notice'],recommendations:[]})
 const booking={...current,features:{cart:true,bookings:true},catalog:[{id:'s1',requiresAppointment:true}],team:[],hours:{}}
 assert.deepEqual(factoryDraftReadiness(booking),{required:['privacy_notice','purchase_service_terms','return_cancellation_deposit_policy','assign_bookable_services'],recommendations:['confirm_business_hours']})
 assert.deepEqual(factoryDraftReadiness({...booking,policies:{privacy:'Owner confirmed notice',terms:'Owner confirmed terms',refund:'Owner confirmed rules'},team:[{serviceIds:['s1']}],hours:{Lunes:{enabled:true}}}),{required:[],recommendations:[]})
})

import {reconcileFactoryProposal} from '../functions/builder-ai.mjs'
test('partial edits hydrate only existing draft IDs, never fabricate prices or duplicate employee IDs',()=>{
 const current={catalog:[{id:'s1',type:'service',nameEn:'Old name',nameEs:'Anterior',price:25,duration:30,requiresAppointment:true,descriptionEn:'Existing text'}],team:[{id:'e1',name:'Same name',roleEn:'Owner',serviceIds:['s1']},{id:'e2',name:'Same name',roleEn:'Artist',serviceIds:['s1']}]}
 const patch={catalog:[{id:'s1',nameEn:'New name'},{id:'fake',nameEn:'Hallucinated',price:0}],team:[{id:'e2',replaceServiceAssignments:true,serviceIds:['s1','fake']}],removeCatalog:['fake'],removeTeam:['fake'],clearBusinessFields:['phone','email','password']}
 const result=sanitizeFactoryProposal(reconcileFactoryProposal(patch,current),{partial:true})
 assert.equal(result.catalog.length,1);assert.equal(result.catalog[0].nameEn,'New name');assert.equal(result.catalog[0].price,25);assert.equal(result.catalog[0].descriptionEn,'Existing text')
 assert.equal(result.team[0].id,'e2');assert.deepEqual(result.team[0].serviceIds,['s1']);assert.equal(result.team[0].replaceServiceAssignments,true)
 assert.deepEqual(result.removeCatalog,[]);assert.deepEqual(result.removeTeam,[]);assert.deepEqual(result.clearBusinessFields,['phone'])
})


test('in-person proposal enables its existing platform payment method without enabling initial defaults',()=>{
 const current={payments:{productPayment:'in_person',bookingPayment:'in_person',methods:{inPerson:false,stripe:false,ath:false}}}
 assert.deepEqual(sanitizeFactoryProposal({payments:current.payments}).payments.methods,{stripe:false,ath:false,inPerson:false})
 assert.deepEqual(sanitizeFactoryProposal(reconcileFactoryProposal({payments:{productPayment:'in_person'}},current),{partial:true}).payments,{productPayment:'in_person',methods:{inPerson:true}})
 const rejected=sanitizeFactoryProposal(reconcileFactoryProposal({payments:{bookingPayment:'in_person',methods:{inPerson:false}}},current),{partial:true}).payments
 assert.deepEqual(rejected,{methods:{inPerson:false}})
 assert.deepEqual(sanitizeFactoryProposal(reconcileFactoryProposal({payments:{methods:{ath:true}}},current),{partial:true}).payments,{methods:{ath:true}})
})

test('Factory AI reads the approved native resource catalog and rejects speculative composition keys',()=>{
 const resources=factoryDesignOptions.resources
 assert.deepEqual(resources.templates.map(t=>t.slug),factoryDesignOptions.templates)
 assert.equal(resources.crossTemplateComponents,false)
 assert.equal(resources.crossTemplateAnimations,false)
 assert.equal(resources.importedTemplates,false)
 const result=sanitizeFactoryProposal({design:{templateSlug:'northline-barber',style:'Luxury',sectionOrder:['catalog','team','about'],components:['unregistered'],animation:'unregistered'}},{partial:true})
 assert.deepEqual(result.design,{templateSlug:'northline-barber',style:'Luxury',sectionOrder:['catalog','team','about']})
})


import {finishFactoryProposal} from '../functions/builder-ai.mjs';
test('approved recipe turns use only the exact resolved design and never model-supplied content or commerce',async()=>{
 const reference='native:'+'a'.repeat(64)+':'+'b'.repeat(64),design={templateSlug:'northline-barber',style:'Minimal',templateOverrides:['style'],composition:{schemaVersion:1,revision:'native-sections-v1',baseTemplateSlug:'northline-barber',selections:[{slot:'gallery',resourceId:'gallery-luxury-v1',sourceTemplateSlug:'isla-living'}]}};
 let resolves=0;
 const selected=await finishFactoryProposal({language:'es',recipeRef:reference,design:{templateSlug:'isla-living',style:'Bold',composition:{script:'x'}},business:{nameEn:'Unrequested'},features:{cart:true},catalog:[{nameEn:'Unexpected',price:10}],payments:{methods:{stripe:true}},clearBusinessFields:['email']},{},{conversation:true,offered:[{reference}],resolve:async ref=>{assert.equal(ref,reference);resolves++;return {reference,design}}});
 assert.equal(resolves,1);assert.deepEqual(selected.design,design);assert.equal(selected.approvedTemplateRecipe,reference);
 assert.equal(selected.business.nameEn,'');assert.deepEqual(selected.features,{});assert.deepEqual(selected.catalog,[]);assert.deepEqual(selected.payments,{methods:{}});assert.deepEqual(selected.clearBusinessFields,[]);
 assert.match(selected.reply,/vista previa/);
 assert.deepEqual((await finishFactoryProposal({design:{composition:design.composition},approvedTemplateRecipe:reference},{},{conversation:true})).design,{});
});
test('unknown and subsequently deactivated references fail the entire Factory AI proposal',async()=>{
 const reference='native:'+'a'.repeat(64)+':'+'b'.repeat(64);
 await assert.rejects(finishFactoryProposal({recipeRef:reference,design:{templateSlug:'northline-barber'}},{},{conversation:true,offered:[],resolve:()=>assert.fail('Must not resolve an unoffered recipe')}),{status:409});
 await assert.rejects(finishFactoryProposal({recipeRef:reference},{},{conversation:true,offered:[{reference}],resolve:async()=>{throw Object.assign(Error('Deactivated'),{status:409})}}),{status:409});
});

import {keepChosenDesign} from '../functions/builder-ai.mjs'
test('a template picked in the gallery only changes when the owner asks for it',()=>{
 const reply={language:'es',business:{nameEs:'Ejemplo'},design:{templateSlug:'isla-living',primary:'#112233'},recipeRef:'native:x'}
 assert.deepEqual(keepChosenDesign({...reply}),{language:'es',business:{nameEs:'Ejemplo'}})
 assert.deepEqual(keepChosenDesign({...reply,designRequested:'true'}).design,undefined,'Only an exact true counts')
 const {designRequested,...asked}=keepChosenDesign({...reply,designRequested:true})
 assert.equal(designRequested,undefined);assert.deepEqual(asked,reply)
})
