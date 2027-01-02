// An owner changes colours, letters, corners and cover by hand in the redesign screen, and the server keeps exactly that.
import './qa-report-error.mjs'
import {chromium,webkit} from 'playwright'
import assert from 'node:assert/strict'
import {normalizeBuilderUpdate} from '../netlify/functions/client-admin.mjs'
const base=process.env.QA_BASE||'http://127.0.0.1:5444',widths=(process.env.QA_WIDTHS||'320,390,1440').split(',').map(Number)
const browser=await(process.env.QA_ENGINE==='webkit'?webkit:chromium).launch()
const fixture={siteId:'fixture-custom',slug:'fixture-custom',revision:4,status:'published',servicePlan:{subscriptionStatus:'active'},members:[{email:'owner@example.invalid',role:'owner'}],
 business:{name:'Casa Coral',nameEn:'Casa Coral',nameEs:'Casa Coral',category:'Barber',email:'fixture@example.invalid',contactName:'Fixture',description:'Fixture',galleryAssetKeys:[],hiddenSections:['music']},
 design:{templateSlug:'northline-barber',pageStyle:'navaja',style:'Modern',primary:'#123456',secondary:'#285FA6',customLayout:'split',sectionOrder:['catalog','team','about','gallery','contact']},
 features:{products:true,services:true,cart:true,bookings:true},catalog:[{id:'one',type:'service',name:'Corte',nameEn:'Cut',nameEs:'Corte',price:25,duration:30,requiresAppointment:true,imageAssetKey:'',active:true}],employees:[],
 hours:{Lunes:{enabled:true,open:'09:00',close:'17:00',breaks:[]}},settings:{timezone:'America/Puerto_Rico'},paymentRules:{methods:{inPerson:true},bookingPayment:'in_person',productPayment:'in_person'}}
async function check(width){
 const page=await browser.newPage({viewport:{width,height:900},serviceWorkers:'block'}),errors=[];let site=structuredClone(fixture);page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message))
 await page.addInitScript(()=>{localStorage.setItem('webfactory-language','es')})
 await page.route(/\/(\.netlify\/functions|api)\//,async route=>{
  const request=route.request(),url=request.url()
  if(url.includes('client-admin')&&request.method()==='GET')return route.fulfill({json:{ok:true,membership:{role:'owner'},site}})
  if(url.includes('client-admin')&&request.method()==='PATCH'){const patch=await normalizeBuilderUpdate(site,request.postDataJSON().value,{email:'owner@example.invalid'},{role:'owner'});site={...site,...patch,revision:site.revision+1};return route.fulfill({json:{ok:true,site}})}
  return route.fulfill({json:{ok:true,user:null}})
 })
 await page.goto(base+'/builder?edit=fixture-custom');const steps=page.locator('.wf-builder-nav button');await steps.nth(1).click()
 const colors=page.locator('.page-colors input[type=color]'),codes=page.locator('.page-colors input[type=text]');await colors.first().waitFor();assert.equal(await colors.count(),3,'main, second and accent')
 await colors.nth(0).fill('#fff0f5');await codes.nth(1).fill('7A1F4B');await codes.nth(1).blur();await colors.nth(2).fill('#b0124f')
 assert.equal(await codes.nth(1).inputValue(),'#7a1f4b','the code is normalized')
 await codes.nth(2).fill('naranja');await codes.nth(2).blur();await page.locator('.page-color [role=alert]').waitFor();assert.equal(await colors.nth(2).inputValue(),'#b0124f','a colour that does not exist changes nothing')
 await codes.nth(2).fill('#B0124F');await codes.nth(2).blur();assert.equal(await page.locator('.page-color [role=alert]').count(),0)
 assert.ok((await page.locator('.wf-template-grid article').evaluateAll(nodes=>nodes.map(node=>node.getBoundingClientRect().height))).every(height=>height>100),'template cards are not flattened')
 const box=page.locator('.wf-page-custom');assert.equal(await box.evaluate(node=>node.open),false,'closed until it is needed');await box.locator('summary').click()
 for(const [label,value] of [['Letra de los títulos','script'],['Esquinas','round'],['Tamaño del nombre','small'],['Portada','photo'],['Lados de la portada','swap'],['Animaciones','off']])await box.getByLabel(label,{exact:true}).selectOption(value)
 const sizes=await box.locator('summary,select,button,input').evaluateAll(nodes=>nodes.map(node=>[node.tagName,node.getBoundingClientRect().height,parseFloat(getComputedStyle(node).fontSize)]))
 for(const [tag,height,font] of sizes){assert.ok(height>=43.5,tag+' '+height);if(tag==='SELECT')assert.ok(font>=16)}
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth)<=1,'no sideways scroll')
 if(process.env.QA_SHOTS)await page.locator('.wf-builder-panel').first().screenshot({path:`${process.env.QA_SHOTS}/pc-${width}.png`})
 const publish=page.locator('.wf-builder-publish');const save=async()=>{const before=site.revision;await steps.last().click();await publish.click();for(let i=0;i<60&&site.revision===before;i++)await page.waitForTimeout(100);assert.equal(site.revision,before+1)}
 await save()
 assert.deepEqual(site.design.custom,{second:'#7a1f4b',font:'script',corners:'round',title:'small',cover:'photo',side:'swap',motion:'off'})
 assert.deepEqual([site.design.primary,site.design.secondary,site.design.pageStyle],['#fff0f5','#b0124f','navaja']);assert.deepEqual(site.business.hiddenSections,['music'],'what was hidden stays hidden')
 // Taking a choice back really removes it, also after it was published.
 await steps.nth(1).click();if(!await box.evaluate(node=>node.open))await box.locator('summary').click()
 for(const label of ['Letra de los títulos','Esquinas','Tamaño del nombre','Portada','Lados de la portada','Animaciones'])await box.getByLabel(label,{exact:true}).selectOption('')
 await page.getByRole('button',{name:'Restaurar colores'}).click();await save()
 assert.equal(site.design.custom,undefined);assert.deepEqual(site.design.templateOverrides,[])
 assert.deepEqual(errors,[]);await page.close()
}
try{await Promise.all(widths.map(width=>check(width).catch(error=>{error.stack=width+': '+error.stack;throw error})));console.log('PASS design by hand',widths.join())}finally{await browser.close()}
