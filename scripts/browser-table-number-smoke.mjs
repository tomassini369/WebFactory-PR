import {kioskStep,selectPortalSection} from './qa-workspace-navigation.mjs'
import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium,webkit} from 'playwright'
import {kioskFixture} from './fixtures/kiosk-fixture.mjs'
import {normalizeClientSection} from '../netlify/functions/client-admin.mjs'
import {publicClientSite} from '../netlify/lib/client-store.mjs'

// One table number, from the settings to the kitchen: the page opened by its QR, the counter, the kiosk and the order tracking.
// The rules that save and publish are the real ones. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5271),shots=process.env.QA_SHOTS,origin=`http://127.0.0.1:${port}`,engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const widths=process.env.QA_WIDTHS?.split(',').map(Number)
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const product=(id,nameEs,nameEn,price)=>({id,type:'product',name:nameEn,nameEn,nameEs,description:'QA',descriptionEn:'QA',descriptionEs:'QA',price,active:true,taxable:true,taxRateOverride:null,inventory:null,trackInventory:false,lowStockThreshold:0,allowBackorder:false,requiresAppointment:false,duration:0,bufferMinutes:0})
let browser
try {
 browser=await engine.launch(engine===chromium&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme] of [[320,'en','light'],[390,'es','dark'],[1440,'es','light']].filter(([width])=>!widths||widths.includes(width))) {
  const t=(sp,en)=>lang==='es'?sp:en,shot=async(page,name)=>shots&&page.screenshot({path:`${shots}/mesa-${name}-${width}-${theme}.png`}),table=n=>t('Mesa ','Table ')+n
  const fits=async(page,where,scope)=>{assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),where+': no sideways scroll');if(width<1000)for(const target of await scope.locator('select:visible,button:visible').all()){const {height}=await target.boundingBox();assert(height>=43.9,`${where}: ${await target.evaluate(node=>node.name||node.innerText)} is ${height}px`)}}
  const until=async(page,done)=>{for(const start=Date.now();!done()&&Date.now()-start<10000;)await page.waitForTimeout(50);assert(done())}
  const now=new Date().toISOString(),paid={siteId:'tables-fixture',transactionId:'order-5',kind:'order',customer:{name:'QA',email:'qa@example.invalid'},items:[{id:'soda',name:t('Refresco','Soda'),quantity:2,unitAmount:200}],amountTotal:400,paymentStatus:'paid',status:'confirmed',kitchenStatus:'received',queueNumber:'Q1',tableNumber:5,createdAt:now,paidAt:now}
  const site={siteId:'tables-fixture',slug:'tables-fixture',status:'published',revision:1,business:{name:'Fonda QA',nameEn:'QA Diner',nameEs:'Fonda QA',category:'Retail',locations:[{id:'north',name:'Norte',active:true},{id:'south',name:'Sur',active:true}]},design:{templateSlug:'brisa-cocina',primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},
   catalog:[product('soda','Refresco','Soda',2)],employees:[],hours:{},members:[],settings:{locale:lang,timezone:'America/Puerto_Rico',currency:'USD',fulfillment:{pickup:true}},paymentRules:{productPayment:'in_person',methods:{inPerson:true}},features:{commerce:true,products:true,services:true,cart:true},bookingRules:{},servicePlan:{tier:'premium',billingModel:'complimentary'}}
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:theme,acceptDownloads:true}),errors=[],orders=[],sales=[],sheets=[],kiosk=kioskFixture(origin);let cookie='',saves=0
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);localStorage.setItem('wf-kiosk-language',value);for(const key of ['platform','client','admin','site','kiosk','business'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  await context.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   if(name==='client-asset')return route.fulfill({contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><path fill="#89a" d="M0 0h4v3H0z"/></svg>'})
   if(name==='client-table-codes'){sheets.push([query.get('siteId'),query.get('locationId'),query.get('lang')]);return route.fulfill({contentType:'application/pdf',body:'%PDF-1.4'})}
   if(name==='client-kiosk'){const response=await kiosk.handler(new Request(request.url(),{method:request.method(),headers:{...await request.allHeaders(),origin,cookie},body:body?request.postData():undefined}));if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];return route.fulfill({status:response.status,json:await response.json()})}
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[],coupons:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'tables-user',email:'tables@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin'&&body){try{if(body.section==='settings'){site.settings=normalizeClientSection(site,'settings',body.value,{id:'u'},{role:'owner'});saves++}site.revision++;json={ok:true,site}}catch(error){status=error.status||500;json={ok:false,message:error.message}}}
   else if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:{role:'owner'}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-commerce-admin')json={...json,records:[paid],transactions:[paid],orders:[paid]}
   if(name==='client-inventory-health')json={ok:true,checkedAt:now,heldCount:0,reviewCount:0,hiddenReviewCount:0,reservations:[],journal:{operationCount:0,reservationCount:0,bytes:0,nearCapacity:false,atCapacity:false,archivedOperations:0,archivedReservations:0},pos:{pointerCount:0,cleanupEligibleCount:0,reviewCount:0,hiddenCount:0,rows:[]}}
   if(name==='public-client-site')json={ok:true,site:publicClientSite(site)}
   if(name==='create-client-checkout'){orders.push(body);json={ok:true,transactionId:'txn-1',status:'confirmed'}}
   if(name==='public-order-tracking')json={ok:true,business:{name:'Fonda QA',logo:''},order:{kind:'order',items:paid.items,status:'confirmed',paymentStatus:'paid',kitchenStatus:'ready',queueNumber:'Q1',turnNumber:3,locationName:'Norte',tableNumber:5,updatedAt:now,paidAt:now}}
   if(name.startsWith('client-pos-sale')){sales.push(body);json={ok:true,receipt:{receiptId:'r-1'},transaction:{transactionId:'pos-1'}}}
   await route.fulfill({status,json})
  })
  const open=async url=>{const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>void dialog.accept());await page.goto(url);return page}

  // Settings: off until the business turns it on; the codes come once it is saved.
  const portal=await open(`${origin}/client-admin`);await portal.locator('.gd-client-dashboard').waitFor();await selectPortalSection(portal,t('Ajustes del negocio','Business settings'))
  const box=portal.locator('[data-table-settings]'),save=box.getByRole('button',{name:t('Guardar mesas','Save tables')});await box.waitFor();assert(await save.isDisabled());assert.equal(await box.locator('input[type=number]').count(),0)
  await box.getByLabel(t('Servicio en mesas','Table service')).check();const count=box.locator('input[type=number]');await count.fill('');assert(await save.isDisabled(),'An empty count is not saved');await count.fill('6');await save.click();await until(portal,()=>saves===1);assert.deepEqual(site.settings.tables,{enabled:true,count:6});assert.deepEqual(site.settings.fulfillment.pickup,true)
  await box.getByLabel(t('Sucursal de los códigos','Location for the codes')).selectOption('south');await box.evaluate(node=>node.scrollIntoView({block:'start'}));await fits(portal,'Settings',box);await shot(portal,'configuracion')
  // Buttons rise 1px under the pointer: resting on an edge, it would shake the button and never click.
  await portal.mouse.move(0,0)
  const file=portal.waitForEvent('download');await box.getByRole('button',{name:t('Descargar códigos QR','Download QR codes')}).click();assert.equal((await file).suggestedFilename(),`tables-fixture-${t('mesas','tables')}.pdf`);assert.deepEqual(sheets,[['tables-fixture','south',lang]])

  // Without the QR the page is the same as always.
  const plain=await open(`${origin}/sites/tables-fixture`);await plain.locator('.template-hero').waitFor();assert.equal(await plain.locator('.cs-table-banner').count(),0)
  const buy=async page=>{const catalog=page.locator('.template-catalog-modal');await page.locator('.template-hero-actions .template-glass').click();await catalog.locator('.template-catalog-card').locator('.template-solid').first().click();const add=page.locator('.template-detail-modal .template-detail-actions .template-solid');if(await add.isVisible().catch(()=>false))await add.click();await page.locator('.wf-universal-checkout').waitFor()}
  await buy(plain);assert.equal(await plain.locator('select[name=table]').count(),0);await plain.locator('select[name=fulfillmentMethod]').waitFor();await plain.close()

  // The QR of table 5 in the south branch: both are already chosen and no pickup is asked.
  const store=await open(`${origin}/sites/tables-fixture?mesa=5&sucursal=south`),banner=store.locator('.cs-table-banner');await banner.getByText(table(5)).waitFor();await shot(store,'pagina');await buy(store)
  const checkout=store.locator('.wf-universal-checkout'),choice=checkout.locator('select[name=table]');assert.equal(await choice.inputValue(),'5');assert.equal(await checkout.locator('select[name=location]').inputValue(),'south');assert.equal(await checkout.locator('select[name=fulfillmentMethod]').count(),0)
  await choice.evaluate(node=>node.scrollIntoView({block:'center'}));await fits(store,'Checkout',checkout.locator('.cs-location-select'));await shot(store,'carrito')
  await choice.selectOption('0');await checkout.locator('select[name=fulfillmentMethod]').waitFor();await choice.selectOption('6')
  await checkout.getByLabel(t('Nombre','Name')).first().fill('Fixture');await checkout.locator('input[type=email]').first().fill('fixture@example.invalid');await checkout.locator('button[type=submit]').click();await until(store,()=>orders.length===1)
  assert.deepEqual([orders[0].tableNumber,orders[0].locationId,orders[0].fulfillment],[6,'south',undefined])
  await store.goto(`${origin}/sites/tables-fixture`);await banner.getByText(table(6)).waitFor()
  await store.goto(`${origin}/sites/tables-fixture?mesa=99`);await store.locator('.template-hero').waitFor();assert.equal(await banner.count(),0,'A table that does not exist is not shown')

  // Counter: the table goes with this sale only.
  await portal.bringToFront();await selectPortalSection(portal,'POS');await portal.locator('#pos-screen .pos-product').first().click()
  const sale=portal.locator('.pos-order-heading'),pick=sale.locator('select[name=table]');if(width<1000)await portal.locator('.pos-views [data-view=sale]').click()
  assert.equal(await pick.inputValue(),'0');await pick.selectOption('3');await fits(portal,'POS',sale);await shot(portal,'pos')
  await portal.locator('[data-training=pos-pay]').click();await until(portal,()=>sales.length===1);assert.equal(sales[0].tableNumber,3)
  await portal.waitForFunction(()=>document.querySelector('.pos-order-heading select')?.value==='0')

  // Kitchen: open to any business with tables, and the table is the first thing on the ticket.
  await selectPortalSection(portal,t('Preparar órdenes','Prepare orders'));const ticket=portal.locator('.kds-grid article');await ticket.locator('.kds-table').getByText(table(5),{exact:true}).waitFor();await ticket.scrollIntoViewIfNeeded();await shot(portal,'cocina')

  // Kiosk, with its real handler.
  kiosk.setMode('in_person');kiosk.site.settings={...kiosk.site.settings,tables:{enabled:true,count:6}};await kiosk.admin('configure',{enabled:true})
  const {pairUrl}=await (await kiosk.admin('create',{locationId:'branch'})).json(),screen=await open(pairUrl);await screen.getByRole('button',{name:t('Vincular este kiosco','Pair this kiosk')}).click()
  await screen.locator('.kiosk-product .kiosk-add').first().click();await kioskStep(screen,'pay');const seat=screen.locator('select[name=table]');await seat.selectOption('2');await fits(screen,'Kiosk',screen.locator('.kiosk-table'));await shot(screen,'kiosco')
  await screen.getByLabel(t('Nombre','Name'),{exact:true}).fill('Fixture');await screen.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');await screen.getByRole('button',{name:t('Enviar orden · pagar presencialmente','Place order · pay in person')}).click()
  await screen.locator('.kiosk-result').getByText(table(2),{exact:true}).waitFor();await shot(screen,'kiosco-listo')

  // Tracking: nobody is told to pick up what comes to the table.
  const track=await open(`${origin}/track/${'a'.repeat(43)}`);await track.getByText(t('Te lo llevamos a tu mesa.','We are bringing it to your table.'),{exact:false}).waitFor();await track.getByText(table(5),{exact:true}).waitFor();assert.equal(await track.getByText(t('Recoger en','Pick up at'),{exact:true}).count(),0);await shot(track,'seguimiento')
  assert.deepEqual(errors,[]);await context.close();console.log(`PASS table numbers: ${width} ${lang} ${theme}`)
 }
} finally {await browser?.close();await server.close()}
