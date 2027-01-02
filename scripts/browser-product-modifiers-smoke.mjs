import {kioskStep,selectPortalSection} from './qa-workspace-navigation.mjs'
import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium,webkit} from 'playwright'
import {kioskFixture} from './fixtures/kiosk-fixture.mjs'
import {normalizeClientSection} from '../netlify/functions/client-admin.mjs'
import {restockPlan} from '../shared/restock-plan.mjs'
import {publicClientSite} from '../netlify/lib/client-store.mjs'

// A plate with a required side and paid extras: created in the portal, bought online, sold at the counter and ordered at the kiosk.
// The rules that save and publish are the real ones. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5269),shots=process.env.QA_SHOTS,origin=`http://127.0.0.1:${port}`,engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const widths=process.env.QA_WIDTHS?.split(',').map(Number)
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const image={contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><path fill="#89a" d="M0 0h4v3H0z"/></svg>'}
const product=(id,nameEs,nameEn,price,extra={})=>({id,type:'product',name:nameEn,nameEn,nameEs,description:'QA',descriptionEn:'QA',descriptionEs:'QA',price,active:true,taxable:true,taxRateOverride:null,inventory:null,trackInventory:false,lowStockThreshold:0,allowBackorder:false,requiresAppointment:false,duration:0,bufferMinutes:0,...extra})
let browser
try {
 browser=await engine.launch(engine===chromium&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme] of [[320,'en','light'],[390,'es','dark'],[1440,'es','light']].filter(([width])=>!widths||widths.includes(width))) {
  const t=(sp,en)=>lang==='es'?sp:en,shot=async(page,name)=>shots&&page.screenshot({path:`${shots}/extras-${name}-${width}-${theme}.png`})
  const fits=async(page,where)=>{assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),where+': no sideways scroll');if(width<1000)for(const target of await page.locator('.wf-modifiers button:visible,.wf-variant-sheet button:visible,.wf-variant-editor button:visible').all()){const {height}=await target.boundingBox();assert(height>=43.9,`${where}: ${(await target.innerText())||await target.getAttribute('aria-label')} is ${height}px`)}}
  const site={siteId:'variants-fixture',slug:'variants-fixture',status:'published',revision:1,business:{name:'Tienda QA',nameEn:'QA Shop',nameEs:'Tienda QA',category:'Retail',locations:[]},design:{templateSlug:'brisa-cocina',primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},
   catalog:[product('soda','Refresco','Soda',2),product('plate','Bistec','Steak',12,{inventory:4,trackInventory:true}),product('rice','Arroz con pollo','Chicken rice',9)],employees:[],hours:{},members:[],settings:{locale:lang,timezone:'America/Puerto_Rico',currency:'USD'},paymentRules:{productPayment:'in_person',methods:{inPerson:true}},features:{commerce:true,products:true,services:true,cart:true},bookingRules:{},servicePlan:{tier:'premium',billingModel:'complimentary'}}
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:theme}),errors=[],orders=[],sales=[],kiosk=kioskFixture(origin);let cookie='',saves=0
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);localStorage.setItem('wf-kiosk-language',value);for(const key of ['platform','client','admin','site','kiosk','business'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  await context.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   if(name==='client-asset')return route.fulfill(image)
   if(name==='client-kiosk'){const response=await kiosk.handler(new Request(request.url(),{method:request.method(),headers:{...await request.allHeaders(),origin,cookie},body:body?request.postData():undefined}));if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0];return route.fulfill({status:response.status,json:await response.json()})}
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[],coupons:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'variants-user',email:'variants@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin'&&body){try{if(body.section==='catalog'){site.catalog=normalizeClientSection(site,'catalog',body.value,{id:'u'},{role:'owner'});saves++}site.revision++;json={ok:true,site}}catch(error){status=error.status||500;json={ok:false,message:error.message}}}
   else if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:{role:'owner'}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-inventory-health')json={ok:true,checkedAt:new Date().toISOString(),heldCount:0,reviewCount:0,hiddenReviewCount:0,reservations:[],journal:{operationCount:0,reservationCount:0,bytes:0,nearCapacity:false,atCapacity:false,archivedOperations:0,archivedReservations:0},pos:{pointerCount:0,cleanupEligibleCount:0,reviewCount:0,hiddenCount:0,rows:[]}}
   if(name==='client-restock')json={ok:true,plan:restockPlan(site,[],{cover:Number(query.get('cover')),now:Date.now(),costs:{}})}
   if(name==='public-client-site')json={ok:true,site:publicClientSite(site)}
   if(name==='create-client-checkout'){orders.push(body.items);json={ok:true,transactionId:'txn-1',status:'confirmed'}}
   if(name.startsWith('client-pos-sale')){sales.push(body.items);json={ok:true,receipt:{receiptId:'r-1'},transaction:{transactionId:'pos-1'}}}
   await route.fulfill({status,json})
  })
  const open=async url=>{const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>void dialog.accept());await page.goto(url);return page}

  // Every mark looks the same: round and filled, whether one or several can be chosen.
  const marks=async box=>assert.deepEqual(await box.locator('.wf-modifiers button>i').evaluateAll(all=>all.filter(mark=>{const style=getComputedStyle(mark);return style.borderRadius!=='50%'||(mark.parentElement.ariaChecked==='true')===(style.backgroundColor==='rgba(0, 0, 0, 0)')}).length),0)

  // Every group is a closed drop-down. One choice closes it and stays in sight; several keep it open.
  const choose=async(box,title,names)=>{const group=box.locator('.wf-modifier-group').filter({has:page(box).locator('strong',{hasText:title})}),head=group.locator('[data-modifier-toggle]');if(await head.getAttribute('aria-expanded')==='false')await head.click();for(const name of names){await group.locator('div>button').filter({hasText:name}).click()}await group.getByText(names.join(', '),{exact:true}).first().waitFor();if(await head.getAttribute('aria-expanded')==='true')assert.equal(await head.locator('.lucide-chevron-up').count(),1,'The arrow shows the group is open');return head}
  const page=box=>box.page(),closed=async box=>assert.equal(await box.locator('.wf-modifiers [aria-expanded=true]').count(),0,'Groups start closed'),side=t('Acompañante','Side')

  // Portal: a required side, then paid extras, copied to another plate.
  const portal=await open(`${origin}/client-admin`);await portal.locator('.gd-client-dashboard').waitFor();await selectPortalSection(portal,t('Productos y servicios','Products and services'))
  const card=portal.locator('[data-page-item=plate]'),editor=card.locator('.wf-modifier-editor'),group=index=>editor.locator('[data-modifier-group]').nth(index)
  const fill=async(index,row,name,price)=>{const line=group(index).locator('.wf-modifier-rows>li').nth(row);await line.locator('input').nth(0).fill(name);if(price)await line.locator('input').nth(1).fill(price)}
  const more=index=>group(index).getByRole('button',{name:t('+ Otra opción','+ Another option')}).click()
  await editor.locator('[data-modifiers-add]').click();await group(0).locator('input').first().fill(t('Acompañante','Side'));await fill(0,0,t('Arroz','Rice'));await more(0);await fill(0,1,'Mofongo','3')
  await group(0).locator('select').selectOption('1');await group(0).getByLabel(t('Obligatorio','Required')).check()
  await editor.locator('[data-modifiers-add]').click();await group(1).locator('input').first().fill('Extras');await fill(1,0,t('Queso','Cheese'),'1.50');await more(1);await fill(1,1,t('Sin cebolla','No onion'));await more(1);await fill(1,2,t('Huevo','Egg'),'1')
  await group(1).getByLabel(t('Disponible · Huevo','Available · Egg')).uncheck()
  assert.equal(await editor.locator('.wf-modifier-head[aria-expanded=true]').count(),1,'Only one group is open');await fits(portal,'Portal');await editor.evaluate(node=>node.scrollIntoView({block:'start'}));await shot(portal,'portal')
  const second=portal.locator('[data-page-item=rice] .wf-modifier-editor');await second.locator('.wf-modifier-add select').selectOption({label:t('Bistec','Steak')});assert.equal(await second.locator('[data-modifier-group]').count(),2)
  assert.equal(await second.locator('.wf-modifier-head[aria-expanded=true]').count(),0);await second.locator('.wf-modifier-head').first().click();await second.getByRole('button',{name:t('Quitar grupo','Remove group')}).first().click();assert.equal(await second.locator('[data-modifier-group]').count(),1)
  await portal.locator('[data-training=catalog-save] button').click();for(const start=Date.now();!saves&&Date.now()-start<10000;)await portal.waitForTimeout(50)
  assert.equal(saves,1);const plate=site.catalog[1],id=(at,index)=>plate.modifiers[at].options[index].id
  assert.deepEqual(plate.modifiers.map(entry=>[entry.min,entry.max,entry.options.map(option=>option.price)]),[[1,1,[0,3]],[0,0,[1.5,0,1]]]);assert.equal(site.catalog[2].modifiers.length,1);assert.notEqual(site.catalog[2].modifiers[0].id,plate.modifiers[1].id)
  const both=[id(0,1),id(1,0)].sort(),chosen=items=>items.map(line=>[line.id,line.quantity,[...(line.modifiers||[])].sort()])

  // Online store: the price follows the choices, and two versions of one plate are two lines.
  const store=await open(`${origin}/sites/variants-fixture`);await store.locator('.template-hero').waitFor()
  const openPlate=async()=>{const catalog=store.locator('.template-catalog-modal');if(!await catalog.isVisible())await store.locator('.template-hero-actions .template-glass').click();await catalog.locator('.template-catalog-card').filter({hasText:t('Bistec','Steak')}).locator('.template-solid').click();await detail.waitFor()}
  const detail=store.locator('.template-detail-modal'),buy=detail.locator('.template-detail-actions .template-solid'),checkout=store.locator('.wf-universal-checkout')
  await openPlate();await closed(detail);await shot(store,'pagina-cerrada');assert(await buy.isDisabled());assert.match(await buy.innerText(),new RegExp(t('Acompañante','Side')));
  const head=await choose(detail,side,[t('Arroz','Rice')]);await closed(detail);assert(await head.evaluate(node=>node===document.activeElement),'The keyboard stays on the group');await head.click();assert.equal(await detail.locator('[role=radio][aria-checked=true]').count(),1);await choose(detail,side,['Mofongo'])
  await choose(detail,'Extras',[t('Queso','Cheese')]);assert.equal(await detail.getByRole('checkbox',{name:t('Huevo','Egg')}).count(),0,'An unavailable extra is not offered');await detail.getByText('$16.50',{exact:true}).waitFor();await marks(detail);await fits(store,'Store');await shot(store,'pagina');await buy.click()
  await checkout.getByText('$16.50').first().waitFor();await checkout.getByText(t('Mofongo, Queso','Mofongo, Cheese')).waitFor();await shot(store,'carrito')
  await store.locator('.wf-checkout-close,.wf-universal-checkout header button').first().click();await openPlate();await closed(detail);await choose(detail,side,[t('Arroz','Rice')]);await buy.click();await checkout.locator('.cs-cart-line').nth(1).waitFor()
  await checkout.getByText('$28.50').first().waitFor();await checkout.locator('.cs-cart-remove').nth(1).click();await checkout.getByRole('button',{name:t('Deshacer','Undo')}).click();assert.equal(await checkout.locator('.cs-cart-line').count(),2)

  // Counter: stock is shared by both versions and the sale sends the choices.
  await portal.bringToFront();await selectPortalSection(portal,'POS');const tile=portal.locator('#pos-screen .pos-product').filter({hasText:t('Bistec','Steak')});await tile.waitFor()
  const sheet=portal.locator('.wf-variant-sheet'),put=sheet.locator('.wf-variant-add');await tile.click();await sheet.waitFor();assert(await put.isDisabled());await closed(sheet);await choose(sheet,side,['Mofongo']);await choose(sheet,'Extras',[t('Queso','Cheese')]);await sheet.getByText('$16.50',{exact:true}).waitFor()
  await marks(sheet);await fits(portal,'POS');await shot(portal,'pos');await put.click();await sheet.waitFor({state:'detached'})
  for(let n=0;n<3;n++){await tile.click();await choose(sheet,side,[t('Arroz','Rice')]);await put.click();await sheet.waitFor({state:'detached'})}
  assert(await tile.isDisabled(),'Four in stock, four in the sale');if(width<1000)await portal.locator('.pos-views [data-view=sale]').click()
  const rows=portal.locator('.pos-order-lines article');assert.equal(await rows.count(),2);await rows.filter({hasText:t('Bistec (Mofongo, Queso)','Steak (Mofongo, Cheese)')}).getByText('$16.50').waitFor();const rice=rows.filter({hasText:t('(Arroz)','(Rice)')});assert(await rice.getByRole('button',{name:t('Sumar','Increase')}).isDisabled());await rice.getByRole('button',{name:t('Restar','Decrease')}).click();await shot(portal,'pos-venta')
  await portal.locator('[data-training=pos-pay]').click();for(const start=Date.now();!sales.length&&Date.now()-start<10000;)await portal.waitForTimeout(50)
  assert.deepEqual(chosen(sales[0]),[['plate',1,both],['plate',2,[id(0,0)]]])

  // Kiosk, with its real handler.
  kiosk.setMode('in_person');kiosk.site.catalog=[...kiosk.site.catalog,plate];await kiosk.admin('configure',{enabled:true})
  const {pairUrl}=await (await kiosk.admin('create',{locationId:'branch'})).json(),screen=await open(pairUrl);await screen.getByRole('button',{name:t('Vincular este kiosco','Pair this kiosk')}).click()
  const item=screen.locator('.kiosk-product').filter({hasText:t('Bistec','Steak')}),choice=screen.locator('.wf-variant-sheet');await item.first().waitFor({state:'attached'});await screen.getByRole('searchbox').fill(t('Bistec','Steak'))
  const order=async(names)=>{await item.locator('.kiosk-add').click();await choice.waitFor();await choose(choice,side,names.slice(0,1));if(names[1])await choose(choice,'Extras',names.slice(1));if(names.length>1){await marks(choice);await fits(screen,'Kiosk');await shot(screen,'kiosco')}await choice.locator('.wf-variant-add').click();await choice.waitFor({state:'detached'})}
  await order([t('Arroz','Rice')]);await order(['Mofongo',t('Queso','Cheese')]);await kioskStep(screen,'order');const lines=screen.locator('.kiosk-cart li');assert.equal(await lines.count(),2);await lines.filter({hasText:t('Bistec (Mofongo, Queso)','Steak (Mofongo, Cheese)')}).getByText('$16.50').waitFor();await shot(screen,'kiosco-orden')
  await kioskStep(screen,'pay');await screen.getByLabel(t('Nombre','Name'),{exact:true}).fill('Fixture');await screen.getByLabel('Email',{exact:true}).fill('fixture@example.invalid');await screen.getByRole('button',{name:t('Enviar orden · pagar presencialmente','Place order · pay in person')}).click()
  const result=screen.locator('.kiosk-result');await result.getByText(t('1× Bistec (Mofongo, Queso)','1× Steak (Mofongo, Cheese)')).waitFor();await result.getByText('$16.50').first().waitFor()
  assert.deepEqual(errors,[]);await context.close();console.log(`PASS product extras: ${width} ${lang} ${theme}`)
 }
} finally {await browser?.close();await server.close()}
