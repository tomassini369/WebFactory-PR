import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {mkdir} from 'node:fs/promises'
import {chromium,webkit} from 'playwright'
import {preview} from 'vite'
import {commercialCapabilities} from '../netlify/lib/commercial-access.mjs'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// A business and an advertiser may place themselves with a link, a pin or both.
const port=Number(process.env.QA_PORT||5391),engine=process.env.QA_ENGINE||'chromium'
const server=await preview({preview:{host:'127.0.0.1',port,strictPort:true}}),origin='http://127.0.0.1:'+port
const browser=await(engine==='webkit'?webkit:chromium).launch(engine==='chromium'&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:{})
const widths=(process.env.QA_WIDTHS||'320,390,768,1440').split(',').map(Number),shots='/tmp/webfactory-location-pin-qa'
await mkdir(shots,{recursive:true})
const link='https://maps.app.goo.gl/qa-short'
const site=()=>({siteId:'pin-qa',slug:'pin-qa',status:'published',revision:1,business:{name:'Pin QA',nameEn:'Pin QA',nameEs:'Pin QA',category:'Retail',address:'',mapsUrl:'',locations:[{id:'main',name:'Main',address:'Arecibo, PR',phone:'',mapsUrl:link,hours:{},active:true}]},design:{primary:'#153324',secondary:'#146b45',style:'Modern'},catalog:[],employees:[],hours:{},paymentRules:{methods:{inPerson:true}},googleCalendar:{},settings:{locale:'en',timezone:'America/Puerto_Rico',currency:'USD'},servicePlan:{code:'complimentary',billingModel:'complimentary',subscriptionStatus:'complimentary'}})
try{
 for(const [index,width] of widths.entries()){
  const lang=(process.env.QA_LANGS||'').split(',')[0]||(index%2?'es':'en'),es=lang==='es',L=(a,b)=>es?a:b
  const height=width===320?568:width<700?844:900,theme=index%2?'light':'dark'
  const context=await browser.newContext({viewport:{width,height},reducedMotion:'reduce',serviceWorkers:'block'}),page=await context.newPage(),errors=[],saved=[],ads=[],tiles=[]
  let live=site()
  page.setDefaultTimeout(15000);page.on('pageerror',e=>errors.push(e.message));page.on('dialog',d=>d.accept())
  await page.addInitScript(({lang,theme})=>{localStorage.setItem('webfactory-language',lang);localStorage.setItem('webfactory-theme-v2',theme)},{lang,theme})
  // An empty style keeps the real map and its clicks without depending on the tile service.
  if(!process.env.QA_TILES)await page.route('https://tiles.openfreemap.org/**',r=>{tiles.push(1);return r.fulfill({json:{version:8,sources:{},layers:[{id:'land',type:'background',paint:{'background-color':'#b9cfe4'}}]}})})
  await page.route('**/.netlify/**',r=>{
   const request=r.request(),url=new URL(request.url()),name=url.pathname.split('/').pop(),json=data=>r.fulfill({json:{ok:true,...data}}),body=request.method()==='GET'?null:request.postDataJSON()
   if(name==='portal-session')return json({user:{id:'pin-qa',email:'qa@example.invalid',roles:[],user_metadata:{},app_metadata:{},mfa:{required:false}}})
   if(name==='client-admin'){
    if(body){saved.push(body);if(body.section==='business')live={...live,revision:live.revision+1,business:{...live.business,...body.value}}}
    return json(url.searchParams.has('siteId')||body?{site:live,membership:{role:'owner',permissions:{},capabilities:commercialCapabilities({role:'owner',permissions:{}})},posOperations:{revision:1,profile:'retail',cashierEnabled:true,displayEnabled:true}}:{sites:[{siteId:live.siteId,slug:live.slug,businessName:'Pin QA',status:'published'}]})
   }
   if(name==='client-commerce-admin')return json({orders:[],bookings:[]})
   if(name==='marketplace-profile')return json({profile:{name:'QA',municipality:'',favorites:[],following:[],needsAcceptance:false,restricted:false,revision:1}})
   if(name==='marketplace-ads'){if(body){ads.push(body);return json({campaign:{id:'new'}})}return json({campaigns:[],offer:{version:'v1',amount:500,days:7,terms:'Isolated terms for this browser check only.'}})}
   if(name==='client-workforce')return json({enabled:false,admin:true,employees:[],locations:[],bindings:[],shifts:[],requests:[],events:[],serverNow:new Date().toISOString(),totals:{todayMinutes:0,weekMinutes:0}})
   return json({entries:[],truncated:false,offers:[],conversations:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],analytics:{}})
  })
  const shot=async name=>{if(process.env.QA_SHOTS)await page.screenshot({path:`${shots}/${name}-${width}-${lang}.png`})}
  const sheet=page.locator('.wf-location-full[open]')
  // Opens the map full screen, taps a spot and returns once the pin is chosen.
  const place=async(scope,name)=>{
   const button=scope.getByRole('button',{name:L('Marcar en el mapa','Mark on the map'),exact:true})
   await button.scrollIntoViewIfNeeded();if(width<900)assert((await button.boundingBox()).height>=40,'The map button is easy to tap');await shot(name+'-form');await button.click()
   await sheet.locator('.wf-location-map[data-status=ready]').waitFor()
   const box=await sheet.boundingBox();assert.deepEqual([box.x,box.y,box.width,box.height].map(Math.round),[0,0,width,height],'The map opens full screen')
   assert(await sheet.evaluate(el=>el.scrollWidth<=el.clientWidth+1),'The map never scrolls sideways')
   const use=sheet.getByRole('button',{name:L('Usar este punto','Use this point'),exact:true});assert(await use.isDisabled(),'There is no point until one is chosen')
   const map=await sheet.locator('.wf-location-map').boundingBox();assert(map.height>=(height<600?200:height*.45),'The map takes most of the screen: '+map.height)
   await page.mouse.click(map.x+map.width/2,map.y+map.height/2);await sheet.locator('.maplibregl-marker').waitFor()
   // Drag the pin to adjust it.
   const first=await sheet.locator('.wf-location-coordinates input').first().inputValue(),pin=await sheet.locator('.maplibregl-marker').boundingBox(),x=pin.x+pin.width/2,y=pin.y+pin.height/2
   await page.mouse.move(x,y);await page.mouse.down();await page.mouse.move(x+20,y+15,{steps:5});await page.mouse.up()
   await page.waitForFunction(before=>document.querySelector('.wf-location-full[open] .wf-location-coordinates input').value!==before,first)
   await shot(name+'-map')
   await sheet.locator('.wf-location-coordinates summary').click();const [lat,lng]=[sheet.getByLabel(L('Latitud','Latitude')),sheet.getByLabel(L('Longitud','Longitude'))]
   await lat.fill('18.470001');await lng.fill('-66.720002');await lng.press('Enter');assert(await sheet.isVisible(),'Enter does not send the form behind')
   await use.click();await sheet.waitFor({state:'detached'}).catch(()=>sheet.waitFor({state:'hidden'}))
   await scope.locator('.wf-place-pin small').filter({hasText:'18.470001, -66.720002'}).waitFor()
  }
  const pin={lat:18.470001,lng:-66.720002}
  const fit=async()=>assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),'No sideways scroll')

  await page.goto(origin+'/client-admin?siteId=pin-qa',{waitUntil:'domcontentloaded'})
  await selectPortalSection(page,L('Sucursales','Locations'))
  const row=page.locator('[data-training="location-item"]').last();await row.waitFor();await place(row,'branch');await fit()
  await page.locator('[data-training="location-save"] button').click();await page.waitForFunction(()=>!document.querySelector('[data-training="location-save"] button[aria-busy=true]'))
  const branch=saved.at(-1);assert.equal(branch.section,'business');assert.deepEqual(branch.value.locations[0].point,pin);assert.equal(branch.value.locations[0].mapsUrl,link,'Link and pin are both kept')
  await row.getByRole('button',{name:L('Quitar pin','Remove pin'),exact:true}).click();await row.getByRole('button',{name:L('Marcar en el mapa','Mark on the map'),exact:true}).waitFor()

  await page.goto(origin+'/builder?edit=pin-qa',{waitUntil:'domcontentloaded'})
  const optional=page.locator('.wf-builder-disclosure').filter({has:page.locator('.wf-maps-field')});await optional.waitFor()
  if(!await optional.evaluate(el=>el.open))await optional.locator(':scope>summary').click()
  await place(optional,'builder');await fit()

  await page.goto(origin+'/cuenta#publicidad',{waitUntil:'domcontentloaded'})
  await page.locator('.mc-campaign-create').click();const form=page.locator('.mc-campaign-center dialog[open]:not(.mc-full)');await form.locator('.wf-place-pin').waitFor()
  await place(form,'ad');assert(await form.isVisible(),'Closing the map keeps the ad being written')
  await form.locator('.wf-place-pin .wf-directions-trigger').click();await sheet.waitFor();const [sheetColor,pageColor]=await page.evaluate(selector=>{const sheet=document.querySelector(selector),probe=document.createElement('i');probe.style.backgroundColor='var(--mk-surface)';sheet.closest('.mk-root').append(probe);const expected=getComputedStyle(probe).backgroundColor;probe.remove();return [getComputedStyle(sheet).backgroundColor,expected]},'.wf-location-full[open]');assert.equal(sheetColor,pageColor,'The map follows the colors of the page');await page.keyboard.press('Escape');await sheet.waitFor({state:'hidden'});assert(await form.isVisible(),'Escape closes only the map')
  await form.locator('input:not([type])').first().fill('Pin QA ad')
  await form.getByRole('button',{name:L('Guardar borrador','Save draft')}).click();await page.locator('.mc-campaign-row').filter({hasText:'Pin QA ad'}).getByRole('button',{name:/^Edit(ar)?$/}).click()
  await form.locator('.wf-place-pin small').filter({hasText:'18.470001, -66.720002'}).waitFor()
  assert.deepEqual(errors,[]);await context.close();console.log('PASS location link and pin '+width+' '+lang)
 }
}finally{await browser.close();await server.close()}
