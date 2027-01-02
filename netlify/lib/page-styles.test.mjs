import assert from 'node:assert/strict'
import test from 'node:test'
import {existsSync} from 'node:fs'
import {defaultPageStyle,isMusicStyle,normalizePageStyle,pageStyles,pageStylesFor,proposedPageStyle,withPageStyle} from '../../shared/page-styles.mjs'
import {businessScreenColors,contrast} from '../../shared/business-screen-colors.mjs'
import {TEMPLATE_CATALOG} from '../../shared/template-library.mjs'
import {normalizeClientSection} from '../functions/client-admin.mjs'
import {keepChosenDesign,sanitizeFactoryProposal} from '../functions/builder-ai.mjs'
import {sanitizeBuilderRequest} from './builder-request.mjs'
import {normalizeSiteDesign} from './client-store.mjs'
import {publicBusinessDesign} from './public-business-design.mjs'
import {care} from '../../src/trade-styles/care.ts'
import {build} from '../../src/trade-styles/build.ts'
import {shine} from '../../src/trade-styles/shine.ts'
import {hands} from '../../src/trade-styles/hands.ts'
import {front} from '../../src/trade-styles/front.ts'
import {feast} from '../../src/trade-styles/feast.ts'
import {truck} from '../../src/trade-styles/truck.ts'
import {city} from '../../src/trade-styles/city.ts'
import {moments} from '../../src/trade-styles/moments.ts'
import {lessons} from '../../src/trade-styles/lessons.ts'
import {nameLines} from '../../src/artist-genres/name-lines.ts'

const artist='sonido-vivo-artist'
test('each style belongs to real templates and keeps its colours readable',()=>{
 assert.equal(new Set(pageStyles.map(style=>style.id)).size,pageStyles.length)
 for(const style of pageStyles){
  for(const slug of style.templates)assert.ok(TEMPLATE_CATALOG[slug],slug)
  assert.ok(existsSync('public'+style.cover)||/^\/template-images\/\d+\.jpg$/.test(style.cover))
  for(const colors of Object.values(businessScreenColors(style.colors)))assert.ok(contrast(colors['--biz-main-ink'],colors['--biz-main'])>=4.5)
 }
 for(const slug of new Set(pageStyles.flatMap(style=>style.templates)))assert.ok(normalizePageStyle(defaultPageStyle(slug),slug))
})
test('the samples of each group name every service of their template in both languages',()=>{
 const services={'aura-beauty':4,'bella-vita-salon':6,'balance-wellness':4,'solid-build-construction':4,'sealpro-roofing':4,'volt-pro-electric':4,'fresh-home-cleaning':4,'verde-vivo-landscaping':4,'aqua-shine-carwash':4,'motorlab-garage':4,'precision-auto-body':4,'manos-de-confianza-care':4,'luna-market':4,'summit-advisory':4,'isla-living':4,'atelier-nueve':4,'pour-house-bartending':4,'mesa-boricua-catering':4,'sazon-en-ruedas':6,'tinta-norte':4,'fuerza-local':5,'patitas-club':4,'luz-propia':4,'dia-grande':4,'masa-y-miga':6,'aula-clara':4},samples={...care,...build,...shine,...hands,...front,...feast,...truck,...city,...moments,...lessons}
 for(const [slug,count] of Object.entries(services)){
  const styles=pageStylesFor(slug);assert.equal(styles.length,5)
  for(const {id} of styles)for(const list of [samples[id].items,samples[id].es.names,samples[id].es.texts,samples[id].en.names,samples[id].en.texts])assert.equal(list.filter(Boolean).length,count,id)
 }
})
test('a style never reaches a template it was not made for',()=>{
 assert.equal(normalizePageStyle('rock','northline-barber'),'');assert.equal(normalizePageStyle('rock',''),'');assert.equal(normalizePageStyle({},artist),'')
 assert.deepEqual(withPageStyle({templateSlug:'northline-barber',pageStyle:'rock'}),{templateSlug:'northline-barber'})
 assert.deepEqual(pageStylesFor('plantilla-nueva'),[]);assert.deepEqual(pageStylesFor('northline-barber').map(style=>style.id),['poste','maquina','navaja','platino','linea'])
 assert.equal(isMusicStyle('rock'),true);assert.equal(isMusicStyle('fonda'),false);assert.equal(isMusicStyle(''),false)
})
test('saved pages keep their look; only the owner changes it',()=>{
 const site={siteId:'s',design:{templateSlug:artist,style:'Modern',primary:'#112233',secondary:'#445566',pageStyle:'rock'},servicePlan:{subscriptionStatus:'active'}}
 const save=(value,from=site)=>normalizeClientSection(from,'design',value,{id:'owner'},{role:'owner'})
 assert.equal(save({primary:'#000000'}).pageStyle,'rock','another change keeps it')
 assert.equal(save({pageStyle:'pop'}).pageStyle,'pop')
 assert.equal('pageStyle' in save({pageStyle:''}),false)
 assert.equal(save({pageStyle:'<script>'}).pageStyle,undefined)
 assert.equal('pageStyle' in save({templateSlug:'northline-barber'}),false,'another template drops it')
 assert.equal('pageStyle' in save({},{...site,design:{templateSlug:artist}}),false,'an older page stays classic')
 assert.equal(normalizeSiteDesign(site.design).pageStyle,'rock');assert.equal(publicBusinessDesign(site).pageStyle,'rock')
 assert.equal('pageStyle' in publicBusinessDesign({design:{templateSlug:artist,pageStyle:'x'}}),false)
})
test('a new site keeps the style chosen in the gallery',()=>{
 const order=design=>sanitizeBuilderRequest({draftId:'a'.repeat(22),orderData:{business:{name:'QA',contactName:'QA',email:'qa@example.invalid'},design,payments:{methods:{inPerson:true}}}}).design
 assert.equal(order({templateSlug:artist,pageStyle:'trap'}).pageStyle,'trap');assert.equal('pageStyle' in order({templateSlug:artist,pageStyle:'nope'}),false)
})
test('Factory AI can only pick a style of the template in use',()=>{
 const pick=(design,currentTemplate='')=>sanitizeFactoryProposal({design},{partial:true,currentTemplate}).design
 assert.deepEqual(pick({templateSlug:artist,pageStyle:'tropical'}),{templateSlug:artist,pageStyle:'tropical'})
 assert.deepEqual(pick({pageStyle:'pop'},artist),{pageStyle:'pop'});assert.deepEqual(pick({pageStyle:'classic'},artist),{pageStyle:''})
 assert.deepEqual(pick({pageStyle:'pop'},'northline-barber'),{});assert.deepEqual(pick({pageStyle:'heavy'},artist),{});assert.deepEqual(pick({}),{})
 assert.equal('design' in keepChosenDesign({design:{pageStyle:'pop'}}),false,'the style the owner chose is not replaced')
})
test('a draft takes the style from the conversation and loses it with another template',()=>{
 const empty={templateSlug:''},rock=proposedPageStyle(empty,{templateSlug:artist,pageStyle:'rock'})
 assert.equal(rock,'rock');const draft={templateSlug:artist,pageStyle:rock}
 assert.equal(proposedPageStyle(draft,{secondary:'#00ff00'}),'rock');assert.equal(proposedPageStyle(draft,{pageStyle:''}),'')
 assert.equal(proposedPageStyle(draft,{templateSlug:'plantilla-nueva'}),'');assert.equal(proposedPageStyle(draft,{templateSlug:'mesa-viva'}),'fonda');assert.equal(proposedPageStyle(empty,{templateSlug:artist}),defaultPageStyle(artist))
 assert.equal(proposedPageStyle({templateSlug:artist},{templateSlug:artist}),'','a classic draft stays classic')
})
test('any business name splits into lines that fit the cover',()=>{
 assert.deepEqual(nameLines('Niebla'),['Niebla']);assert.deepEqual(nameLines('Marea 909'),['Marea','909'])
 assert.deepEqual(nameLines('Los Hermanos de la Costa'),['Los Hermanos','de la Costa'])
 assert.equal(nameLines('Orquesta Juvenil de Jazz de Ponce').length,3);assert.equal(nameLines('Orquesta Juvenil de Jazz de Ponce',2).length,2)
 assert.equal(nameLines('Orquesta Juvenil de Jazz de Ponce').join(' '),'Orquesta Juvenil de Jazz de Ponce')
})
