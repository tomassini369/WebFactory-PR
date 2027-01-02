import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {restockPlan} from '../shared/restock-plan.mjs'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// Turning on stock, the order list and receiving goods, with the real rules. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5252),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico'
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const now=Date.parse('2026-12-30T14:20:00Z')
const product=(id,nameEs,nameEn,inventory,extra={})=>({id,type:'product',name:nameEn,nameEn,nameEs,description:'',descriptionEn:'',descriptionEs:'',price:12,active:true,taxable:true,taxRateOverride:null,inventory,trackInventory:true,lowStockThreshold:2,allowBackorder:false,requiresAppointment:false,duration:0,bufferMinutes:0,...extra})
const sale=(id,quantity)=>({transactionId:'t-'+id,kind:'order',status:'completed',paymentStatus:'paid',amountTotal:1200,paidAt:new Date(now-27.5*864e5).toISOString(),items:[{id,quantity,unitAmount:1200}]})
const records=[sale('gel',28),sale('wax',14),sale('comb',7),sale('oil',28)]
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,role] of [[320,'en','light','owner'],[390,'es','dark','owner'],[1440,'es','light','owner'],[390,'es','dark','employee']]) {
  const es=lang==='es',site={siteId:'restock-fixture',slug:'restock-fixture',status:'published',revision:1,business:{name:'Barbería QA',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},
   catalog:[product('gel','Gel fijador','Styling gel',0),product('wax','Cera mate','Matte wax',5),product('comb','Peinilla','Comb',400),product('oil','Aceite para barba','Beard oil',9,{trackInventory:false,lowStockThreshold:0})],employees:[],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{},servicePlan:{tier:'standard'}}
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now));await context.grantPermissions(['clipboard-read','clipboard-write'])
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[],receipts=[],saves=[];let asked=0,failOnce=true
  page.on('pageerror',error=>errors.push(error.message))
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'restock-user',email:'restock@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin'&&body){saves.push(body);if(body.section==='catalog')site.catalog=body.value;site.revision++;json={ok:true,site}}
   else if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:role==='owner'?{role}:{role,capabilities:['overview','catalog'],permissions:{}}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-inventory-health')json={ok:true,checkedAt:new Date(now).toISOString(),heldCount:0,reviewCount:0,hiddenReviewCount:0,reservations:[],journal:{operationCount:0,reservationCount:0,bytes:0,nearCapacity:false,atCapacity:false,archivedOperations:0,archivedReservations:0},pos:{pointerCount:0,cleanupEligibleCount:0,reviewCount:0,hiddenCount:0,rows:[]}}
   if(name==='client-restock'){asked++;json={ok:true,plan:restockPlan(site,records,{cover:Number(query.get('cover')),now,costs:{gel:250}})}}
   if(name==='client-v3-admin'&&body?.action==='adjust_inventory') {
    receipts.push(body)
    if(failOnce){failOnce=false;status=503;json={ok:false,message:'Isolated disconnect'}}
    else {site.catalog=site.catalog.map(item=>item.id===body.itemId?{...item,inventory:item.inventory+body.quantityDelta}:item);site.revision++;json={ok:true,site}}
   }
   await route.fulfill({status,json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor()
  await selectPortalSection(page,es?'Productos y servicios':'Products and services')
  const panel=page.locator('.wf-restock'),row=name=>panel.locator('li').filter({hasText:name}),gel=es?'Gel fijador':'Styling gel',oil=es?'Aceite para barba':'Beard oil'
  if(role==='employee') {
   await page.locator('[data-page-item]').first().waitFor();await page.waitForTimeout(500);assert.equal(asked,0);assert.equal(await panel.count(),0)
   assert.deepEqual(errors,[]);console.log(`PASS restock list and receiving goods: ${width} ${lang} ${theme} ${role}`);await context.close();continue
  }
  await row(gel).waitFor();assert.equal(await panel.locator('li').count(),2,'Well stocked and untracked products stay out')
  assert.match(await row(gel).innerText(),es?/Agotado[\s\S]*Vendiste 28 en 28 días[\s\S]*Pide 32[\s\S]*\$80\.00/:/Sold out[\s\S]*Sold 28 in 28 days[\s\S]*Order 32[\s\S]*\$80\.00/)
  assert.match(await row(es?'Cera mate':'Matte wax').innerText(),es?/Quedan 5 · alcanza para unos 10 días[\s\S]*Pide 12/:/5 left · about 10 days of stock[\s\S]*Order 12/)
  assert.match(await panel.innerText(),es?/1 producto no lleva inventario/:/1 product does not track stock/)
  const list=new URL(await panel.getByRole('link',{name:'WhatsApp'}).getAttribute('href')).searchParams.get('text')
  assert.equal(list,es?'Pedido de Barbería QA:\n- 32 × Gel fijador\n- 12 × Cera mate':'Order for Barbería QA:\n- 32 × Styling gel\n- 12 × Matte wax')
  await panel.getByRole('button',{name:es?'Copiar lista':'Copy list'}).click();await panel.getByText(es?'Lista copiada.':'List copied.').waitFor();assert.equal((await page.evaluate(()=>navigator.clipboard.readText())).replace(/\r/g,''),list)
  if(shots)await panel.screenshot({path:`${shots}/reponer-${width}-${theme}.png`})
  // A failed save keeps its identifier, so trying again never adds the goods twice.
  await row(gel).getByRole('button').click();const units=row(gel).getByRole('spinbutton');assert.equal(await units.inputValue(),'32');await units.fill('60')
  for(const target of await panel.locator('button:visible,a:visible').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  const add=row(gel).getByRole('button',{name:es?'Sumar al inventario':'Add to stock'});await add.click();await panel.getByRole('alert').filter({hasText:'Isolated disconnect'}).waitFor();await add.click()
  await panel.getByRole('status').filter({hasText:es?'Se sumaron 60 a Gel fijador':'Added 60 to Styling gel'}).waitFor();await row(gel).waitFor({state:'detached'})
  assert.equal(receipts.length,2);assert.equal(receipts[0].adjustmentId,receipts[1].adjustmentId);assert.deepEqual([receipts[1].itemId,receipts[1].quantityDelta,receipts[1].reason],['gel',60,'restock']);assert.equal(site.catalog[0].inventory,60)
  await panel.getByRole('button',{name:es?'Para 60 días':'For 60 days'}).click();await row(gel).waitFor()
  // Tracking is turned on from the product itself, and the product joins the list once saved.
  const card=page.locator('[data-page-item="oil"]'),track=card.getByRole('checkbox',{name:es?/Llevar inventario/:/Track stock/});assert.equal(await track.isChecked(),false);await track.check()
  await card.getByLabel(es?'Avisarme cuando queden':'Alert me when this many are left').fill('4');if(shots)await card.screenshot({path:`${shots}/producto-${width}-${theme}.png`})
  await page.locator('[data-training="catalog-save"] button').click();await row(oil).waitFor()
  assert.deepEqual([saves.at(-1).section,site.catalog[3].trackInventory,site.catalog[3].lowStockThreshold],['catalog',true,4])
  assert.deepEqual(errors,[]);console.log(`PASS restock list and receiving goods: ${width} ${lang} ${theme} ${role}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
