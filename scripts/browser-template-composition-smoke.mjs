import './qa-report-error.mjs'
import {pageStylesFor} from '../shared/page-styles.mjs'
import assert from 'node:assert/strict'
import {preview} from 'vite'
import {chromium,webkit} from 'playwright'
import {installFactoryFixture,factoryTurn,factoryView,factoryLanguage,fixtureBusiness} from './qa-factory-conversation.mjs'
import {publicSiteComposition} from '../netlify/lib/native-composition-persistence.mjs'
import {TEMPLATE_COMPOSITION_SCHEMA_VERSION as schemaVersion,TEMPLATE_COMPOSITION_REVISION as revision} from '../shared/template-composition.mjs'

const port=Number(process.env.QA_PORT||5197)
const origin='http://127.0.0.1:'+port
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}})
const engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const manifest=(baseTemplateSlug,style)=>({schemaVersion,revision,baseTemplateSlug,selections:[
 {slot:'about',resourceId:'about-'+style+'-v1',sourceTemplateSlug:style==='minimal'?'balance-wellness':'aura-beauty'},
 {slot:'gallery',resourceId:'gallery-luxury-v1',sourceTemplateSlug:'isla-living'},
]})
const motionManifest=baseTemplateSlug=>({schemaVersion,revision,baseTemplateSlug,selections:[
 {slot:'about',resourceId:'about-luxury-editorial-motion-v1',sourceTemplateSlug:'aura-beauty'},
 {slot:'gallery',resourceId:'gallery-luxury-image-motion-v1',sourceTemplateSlug:'isla-living'},
]})
async function checkMotion(frame,{reduced}){
 const story=frame.locator('[data-template-composition-motion="editorial-image-reveal-v1"] .template-story-images')
 const gallery=frame.locator('[data-template-composition-motion="gallery-image-reveal-v1"] figure').first()
 await story.waitFor();await gallery.waitFor()
 const supported=await frame.evaluate(()=>CSS.supports('(animation-timeline: view()) and (animation-range: entry)'))
 const expected=reduced||!supported?['none','none']:['wfNativeEditorialImageReveal','wfNativeGalleryImageReveal']
 assert.deepEqual(await Promise.all([story,gallery].map(locator=>locator.evaluate(el=>getComputedStyle(el).animationName))),expected)
 if(reduced||!supported)for(const locator of [story,gallery])assert.equal(await locator.evaluate(el=>getComputedStyle(el).opacity),'1')
}
const product={type:'product',nameEn:'Fixture retail product',nameEs:'Fixture retail product',descriptionEn:'Fixture description',descriptionEs:'Fixture description',price:12,requiresAppointment:false,duration:0}
const service={type:'service',nameEn:'Fixture appointment',nameEs:'Fixture appointment',descriptionEn:'Fixture service',descriptionEs:'Fixture service',price:35,requiresAppointment:true,duration:30}
const employee={name:'Fixture professional',roleEn:'Professional',roleEs:'Profesional',serviceIndexes:[1]}

async function read(frame){
 return frame.locator('.template-site').evaluate(root=>{
  const q=selector=>root.querySelector(selector),all=selector=>Array.from(root.querySelectorAll(selector))
  const style=selector=>getComputedStyle(q(selector))
  return {
   appearance:{
    aboutBackground:style('.template-story').backgroundColor,
    aboutInk:style('.template-story').color,
    aboutFont:style('.template-story-copy h2').fontFamily,
    aboutWeight:style('.template-story-copy h2').fontWeight,
    aboutGrid:style('.template-story').gridTemplateColumns,
    galleryGap:style('.template-gallery').gap,
    galleryRadius:style('.template-gallery figure').borderTopLeftRadius,
   },
   unchanged:{
    root:root.className,
    accent:root.style.getPropertyValue('--template-accent'),
    heroHeading:q('.template-hero h1').textContent,
    heroFont:style('.template-hero h1').fontFamily,
    heroImage:q('.template-hero img')?.getAttribute('src'),
    aboutText:q('.template-story-copy p').textContent,
    aboutImages:all('.template-story-images img').map(img=>img.getAttribute('src')),
    galleryImages:all('.template-gallery img').map(img=>img.getAttribute('src')),
    team:all('.team-card h3').map(el=>el.textContent),
    catalog:all('.template-highlights article').map(el=>el.textContent),
    cart:all('.template-cart-button').length,
    booking:all('.template-hero-actions .template-solid').length,
   },
  }
 })
}
const noOverflow=async frame=>assert.ok(await frame.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'composition horizontal overflow')
let browser
try{
 browser=await engine.launch(engine===chromium&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox','--single-process']}:undefined)
 for(const [base,width,lang,category] of [['northline-barber',390,'en','Barber'],['aura-beauty',1440,'es','Beauty']]){
  const context=await browser.newContext({viewport:{width,height:900},reducedMotion:'reduce',serviceWorkers:'block',...(engine===webkit&&width<768?{isMobile:true,hasTouch:true}:{})})
  try{
   const page=await context.newPage(),errors=[]
   page.on('pageerror',error=>errors.push(error.message))
   const business={...fixtureBusiness('Composition fixture',category),descriptionEn:'Original business description',descriptionEs:'Original business description'}
   await installFactoryFixture(page,(body,turn)=>{
    assert.equal(body.current.design.templateSlug,base)
    if(turn===1)return {language:lang,reply:'Composition baseline ready',business,features:{products:true,services:true,cart:true,bookings:true,maps:false},catalog:[product,service],team:[employee]}
    assert.deepEqual(body.current.catalog.map(row=>row.nameEn),[product.nameEn,service.nameEn])
    assert.equal(body.current.team[0].name,employee.name)
    const composition=turn===2?manifest(base,'minimal'):turn===3?manifest(base,'luxury'):{...manifest(base,'minimal'),baseTemplateSlug:'brisa-cocina'}
    if(turn===6)return {language:lang,reply:'Approved native motion recipe ready',approvedTemplateRecipe:'native:'+'c'.repeat(64)+':'+'d'.repeat(64),design:{templateSlug:base,style:'Minimal',templateOverrides:['style'],composition:motionManifest(base)}}
    if(turn===5)return {language:lang,reply:'Approved recipe fixture ready',approvedTemplateRecipe:'native:'+'a'.repeat(64)+':'+'b'.repeat(64),design:{templateSlug:base,style:'Minimal',templateOverrides:['style'],composition:manifest(base,'luxury')},features:{cart:false,bookings:false},business:{nameEn:'Must not replace fixture'}}
    return {language:lang,reply:turn===2?'Minimal composition ready':turn===3?'Luxury composition ready':'Invalid composition fixture',design:{composition}}
   })
   await page.goto(origin+'/builder?template='+base+(pageStylesFor(base).length?'&estilo=clasico':''))
   await page.locator('.factory-workspace').waitFor()
   await factoryLanguage(page,lang)
   await factoryTurn(page,'Prepare original fixture content','Composition baseline ready')
   await factoryView(page,'preview')
   const iframe=page.frameLocator('iframe.wf-template-preview-frame')
   await iframe.locator('.template-story').waitFor()
   await iframe.locator('.template-gallery figure').first().waitFor()
   const frame=page.frames().find(f=>f.parentFrame())
   const original=await read(frame)
   assert.equal(await frame.locator('[data-template-composition-resource]').count(),0)
   assert.equal(original.unchanged.aboutText,business.descriptionEn)
   assert.ok(original.unchanged.team.includes(employee.name))
   assert.equal(original.unchanged.cart,1)
   assert.equal(original.unchanged.booking,1)
   await noOverflow(frame)

   await factoryView(page,'chat')
   await factoryTurn(page,'Apply validated minimal story and luxury gallery','Minimal composition ready')
   await factoryView(page,'preview')
   await frame.locator('.template-story[data-template-composition-resource="about-minimal-v1"]').waitFor()
   await frame.locator('.template-gallery[data-template-composition-resource="gallery-luxury-v1"]').waitFor()
   const minimal=await read(frame)
   assert.deepEqual(minimal.unchanged,original.unchanged,'Composition may change only the selected styles')
   assert.equal(minimal.appearance.aboutBackground,'rgb(255, 255, 255)')
   assert.equal(minimal.appearance.aboutInk,'rgb(18, 32, 43)')
   assert.doesNotMatch(minimal.appearance.aboutFont,/Georgia/i,'Minimal section must not inherit luxury base typography')
   assert.equal(minimal.appearance.galleryGap,'6px')
   assert.equal(minimal.appearance.galleryRadius,'4px')
   assert.equal(await frame.locator('[data-template-composition-resource]').count(),2)
   await noOverflow(frame)

   // Verify retained business behavior without submitting transactions.
   await frame.locator('.template-hero-actions .template-glass').click()
   await frame.locator('.template-catalog-modal').waitFor()
   for(const name of [product.nameEn,service.nameEn])await frame.locator('.template-catalog-modal').getByRole('heading',{name,exact:true}).waitFor()
   await frame.locator('.catalog-close').click()
   await frame.locator('.template-catalog-modal').waitFor({state:'hidden'})
   await frame.locator('.template-hero-actions .template-solid').click()
   const booking=frame.locator('.cs-modal:has(.cs-booking)')
   await booking.waitFor()
   assert.equal(await booking.locator('header h2').textContent(),service.nameEn)
   await booking.locator('header > button').click()
   await booking.waitFor({state:'hidden'})

   await factoryView(page,'chat')
   await factoryTurn(page,'Apply validated luxury story and gallery','Luxury composition ready')
   await factoryView(page,'preview')
   await frame.locator('.template-story[data-template-composition-resource="about-luxury-v1"]').waitFor()
   const luxury=await read(frame)
   assert.deepEqual(luxury.unchanged,original.unchanged)
   assert.match(luxury.appearance.aboutFont,/Georgia/i)
   assert.equal(luxury.appearance.aboutWeight,'500')
   assert.equal(luxury.appearance.galleryRadius,'4px')
   assert.equal(luxury.appearance.aboutBackground,original.appearance.aboutBackground)
   await noOverflow(frame)

   await factoryView(page,'chat')
   await factoryTurn(page,'Test unsupported composition from another base','Invalid composition fixture')
   await factoryView(page,'preview')
   await frame.locator('.template-story:not([data-template-composition-resource])').waitFor()
   assert.equal(await frame.locator('[data-template-composition-resource]').count(),0)
   assert.deepEqual(await read(frame),original,'Invalid composition must safely fall back to native styles and content')
   await noOverflow(frame)
   await factoryView(page,'chat')
   await factoryTurn(page,'Apply the approved native recipe only','Approved recipe fixture ready')
   await factoryView(page,'preview')
   await frame.locator('.template-story[data-template-composition-resource="about-luxury-v1"]').waitFor()
   const approved=await read(frame)
   assert.ok(approved.unchanged.team.includes(employee.name))
   assert.equal(approved.unchanged.heroHeading,original.unchanged.heroHeading)
   assert.equal(approved.unchanged.cart,1);assert.equal(approved.unchanged.booking,1)
   await noOverflow(frame)
   await factoryView(page,'chat')
   await factoryTurn(page,'Apply approved native motion recipe','Approved native motion recipe ready')
   await factoryView(page,'preview')
   await checkMotion(frame,{reduced:true})
   assert.deepEqual((await read(frame)).unchanged,approved.unchanged)
   await noOverflow(frame)
   await page.emulateMedia({reducedMotion:'no-preference'})
   await checkMotion(frame,{reduced:false})
   await noOverflow(frame)
   assert.deepEqual(errors,[])
   console.log('PASS composition preview, native fallback and retained business functions',process.env.QA_ENGINE||'chromium',base,width,lang)
  }finally{await context.close()}
 }
 // An unprojected draft is never a publication. Exercise the exact server
 // projection on the same live route, with a fixture rather than a tenant.
 const publicPage=await browser.newPage({viewport:{width:390,height:900},serviceWorkers:'block',reducedMotion:'reduce'})
 const publicErrors=[];publicPage.on('pageerror',error=>publicErrors.push(error.message))
 let publicReads=0
 const slug='composition-public-fixture',base='northline-barber'
 let published=false;
 const design={templateSlug:base,composition:manifest(base,'minimal')};
 await publicPage.route('**/.netlify/functions/**',async route=>{
  if(new URL(route.request().url()).pathname==='/.netlify/functions/public-client-site'){
   assert.equal(route.request().method(),'GET');assert.equal(new URL(route.request().url()).searchParams.get('slug'),slug);publicReads++
   return route.fulfill({headers:{'cache-control':'no-store'},json:{ok:true,site:{siteId:'composition-public-fixture',slug,business:{name:'Public fixture',nameEn:'Public fixture',nameEs:'Public fixture',category:'Barber',description:'Public fixture description',galleryUrls:[]},design:published?publicSiteComposition(design):design,features:{products:true,services:true,cart:false,bookings:false,maps:false},catalog:[],employees:[],hours:{},paymentRules:{methods:{}},settings:{locale:'en',timezone:'America/Puerto_Rico'}}}})
  }
  return route.fulfill({json:{ok:true,user:null}})
 })
 async function waitForPublicStory(selector){
  try{await publicPage.locator(selector).waitFor()}catch(error){console.error('Public composition fixture diagnostic',JSON.stringify({url:publicPage.url(),publicReads,publicErrors,body:(await publicPage.locator('body').innerText()).slice(0,1000)}));throw error}
 }
 await publicPage.goto(origin+'/sites/'+slug)
 await waitForPublicStory('.template-story')
 assert.ok(publicReads>=1,'The public fixture must be fetched');assert.deepEqual(publicErrors,[])
 assert.equal(await publicPage.locator('[data-template-composition-resource]').count(),0)
 assert.equal(await publicPage.locator('.template-story-copy h2').textContent(),'Public fixture')
 console.log('PASS unprojected public draft ignored')
 published=true;
 await publicPage.reload();
 await waitForPublicStory('.template-story[data-template-composition-resource="about-minimal-v1"]');
 assert.ok(publicReads>=2,'Published fixture must be fetched after reload');assert.deepEqual(publicErrors,[]);
 assert.equal(await publicPage.locator('[data-template-composition-resource]').count(),2);
 assert.equal(await publicPage.locator('.template-story-copy h2').textContent(),'Public fixture');
 design.composition=motionManifest(base);
 await publicPage.reload();
 await checkMotion(publicPage,{reduced:true})
 await noOverflow(publicPage)
 await publicPage.emulateMedia({reducedMotion:'no-preference'})
 await checkMotion(publicPage,{reduced:false})
 assert.equal(await publicPage.locator('.template-story-copy h2').textContent(),'Public fixture')
 assert.deepEqual(publicErrors,[])
 await publicPage.close();
 console.log('PASS server-projected public composition rendered with tenant content')
}finally{await browser?.close();await server.close()}

