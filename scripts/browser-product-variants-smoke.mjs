import {kioskStep,selectPortalSection} from './qa-workspace-navigation.mjs'
import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium,webkit} from 'playwright'
import {kioskFixture} from './fixtures/kiosk-fixture.mjs'
import {normalizeClientSection} from '../netlify/functions/client-admin.mjs'
import {restockPlan} from '../shared/restock-plan.mjs'
import {publicClientSite} from '../netlify/lib/client-store.mjs'

// One shirt in sizes and colors: created in the portal, bought online, sold at the counter and ordered at the kiosk.
// The rules that save and publish are the real ones. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5268),shots=process.env.QA_SHOTS,origin=`http://127.0.0.1:${port}`,engine=process.env.QA_ENGINE==='webkit'?webkit:chromium
const widths=process.env.QA_WIDTHS?.split(',').map(Number)
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
const image={contentType:'image/svg+xml',body:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 4 3"><path fill="#89a" d="M0 0h4v3H0z"/></svg>'}
const product=(id,nameEs,nameEn,price,extra={})=>({id,type:'product',name:nameEn,nameEn,nameEs,description:'QA',descriptionEn:'QA',descriptionEs:'QA',price,active:true,taxable:true,taxRateOverride:null,inventory:null,trackInventory:false,lowStockThreshold:0,allowBackorder:false,requiresAppointment:false,duration:0,bufferMinutes:0,...extra})
let browser
try {
 browser=await engine.launch(engine===chromium&&process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme] of [[320,'en','light'],[390,'es','dark'],[1440,'es','light']].filter(([width])=>!widths||widths.includes(width))) {
  const t=(sp,en)=>lang==='es'?sp:en,shot=async(page,name)=>shots&&page.screenshot({path:`${shots}/variantes-${name}-${width}-${theme}.png`})
  const fits=async(page,where)=>{assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),where+': no sideways scroll');if(width<1000)for(const target of await page.locator('.wf-variants button:visible,.wf-variant-sheet button:visible,.wf-variant-editor button:visible').all()){const {height}=await target.boundingBox();assert(height>=43.9,`${where}: ${(await target.innerText())||await target.getAttribute('aria-label')} is ${height}px`)}}
  const site={siteId:'variants-fixture',slug:'variants-fixture',status:'published',revision:1,business:{name:'Tienda QA',nameEn:'QA Shop',nameEs:'Tienda QA',category:'Retail',locations:[]},design:{templateSlug:'brisa-cocina',primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},
   catalog:[product('mug','Taza','Mug',9),product('shirt','Camiseta','T-shirt',20,{inventory:3,trackInventory:true})],employees:[],hours:{},members:[],settings:{locale:lang,timezone:'America/Puerto_Rico',currency:'USD'},paymentRules:{productPayment:'in_person',methods:{inPerson:true}},features:{commerce:true,products:true,services:true,cart:true},bookingRules:{},servicePlan:{tier:'premium',billingModel:'complimentary'}}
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
   if(name==='public-client-site'){const shown=publicClientSite(site);json={ok:true,site:{...shown,settings:{...shown.settings,locale:lang}}}}
   if(name==='create-client-checkout'){orders.push(body.items);json={ok:true,transactionId:'txn-1',status:'confirmed'}}
   if(name.startsWith('client-pos-sale')){sales.push(body.items);json={ok:true,receipt:{receiptId:'r-1'},transaction:{transactionId:'pos-1'}}}
   await route.fulfill({status,json})
  })
  const open=async url=>{const page=await context.newPage();page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>void dialog.accept());await page.goto(url);return page}

  // Portal: two sizes, then two colors. The product keeps its stock; the rest start at zero.
  const portal=await open(`${origin}/client-admin`);await portal.locator('.gd-client-dashboard').waitFor();await selectPortalSection(portal,t('Productos y servicios','Products and services'))
  const card=portal.locator('[data-page-item=shirt]'),editor=card.locator('.wf-variant-editor'),rows=editor.locator('.wf-variant-rows>li')
  const option=async(name,values)=>{await editor.locator('[data-variants-add]').click();const form=editor.locator('fieldset').last();await form.locator('input').nth(0).fill(name);await form.locator('input').nth(1).fill(values);await form.getByRole('button',{name:t('Crear variantes','Create variants')}).click()}
  await option(t('Talla','Size'),'S, M, s');await rows.nth(1).waitFor();assert.equal(await rows.count(),2,'A repeated value is ignored')
  await option('Color',t('Negro, Rojo','Black, Red'));await rows.nth(3).waitFor()
  assert.equal(await card.locator('[data-training=item-price]').count(),0,'Each variant has its own price')
  const row=name=>rows.filter({has:portal.locator('strong',{hasText:name})}),black=t('Negro','Black'),red=t('Rojo','Red')
  assert.equal(await row('S / '+black).getByLabel(t('Inventario','Inventory')).inputValue(),'3');assert.equal(await row('M / '+red).getByLabel(t('Inventario','Inventory')).inputValue(),'0')
  await row('M / '+black).getByLabel(t('Precio','Price')).fill('25.50');await row('M / '+black).getByLabel(t('Inventario','Inventory')).fill('4')
  await card.getByLabel(t('Nombre · Español','Name · English')).fill(t('Camisa QA','QA shirt'))
  // Half a word never merges two variants: the change is taken when leaving the field.
  const size=editor.getByLabel(new RegExp(`(Talla|Size) · S$`));await size.fill('M');await size.blur();assert.equal(await size.inputValue(),'S');assert.equal(await rows.count(),4)
  await fits(portal,'Portal');await editor.evaluate(node=>node.scrollIntoView({block:'start'}));await shot(portal,'portal')
  await portal.locator('[data-training=catalog-save] button').click();for(const start=Date.now();!saves&&Date.now()-start<10000;)await portal.waitForTimeout(50)
  assert.equal(saves,1);assert.equal(site.catalog.length,5);assert.equal(site.catalog[1].id,'shirt')
  const id=(sizeName,color)=>site.catalog.find(item=>item.variant?.options[0].value===sizeName&&item.variant.options[1].value===color).id
  assert.equal(site.catalog.find(item=>item.id===id('M',black))[lang==='es'?'nameEs':'nameEn'],t('Camisa QA · M / Negro','QA shirt · M / Black'))

  // Online store: one card, nothing is added until size and color are chosen, sold out stays visible.
  const store=await open(`${origin}/sites/variants-fixture`);await store.locator('.template-hero').waitFor();await store.locator('.template-hero-actions .template-glass').click()
  const cards=store.locator('.template-catalog-modal .template-catalog-card');await cards.first().waitFor();assert.equal(await cards.count(),2)
  const shirt=cards.filter({hasText:t('Camisa QA','QA shirt')});assert.match(await shirt.innerText(),new RegExp(t('Desde','From')+' \\$20\\.00'));await shirt.locator('.template-solid').click()
  const detail=store.locator('.template-detail-modal'),pick=name=>detail.locator('.wf-variants').getByRole('button',{name,exact:true}),buy=detail.locator('.template-detail-actions .template-solid');await detail.waitFor()
  assert(await buy.isDisabled());assert(await detail.getByRole('button',{name:new RegExp(red)}).isDisabled(),'Sold out in every size')
  await pick('M').click();assert(await buy.isDisabled());await pick(black).click();await detail.getByText('$25.50',{exact:true}).waitFor();await fits(store,'Store');await shot(store,'pagina')
  await buy.click();const checkout=store.locator('.wf-universal-checkout');await checkout.getByText(t('Camisa QA · M / Negro','QA shirt · M / Black')).first().waitFor();await shot(store,'carrito')
  // A shared link still opens the product when its size was removed.
  const link=await open(`${origin}/sites/variants-fixture?item=${id('M',black)}`);await link.locator('.template-detail-modal').getByText('$25.50',{exact:true}).waitFor();await link.close()

  // Counter: the card opens the choice and the sale keeps the exact variant.
  await portal.bringToFront();await selectPortalSection(portal,'POS');await portal.locator('#pos-screen .pos-product').first().waitFor()
  const tile=portal.locator('.pos-product').filter({hasText:t('Camisa QA','QA shirt')});assert.equal(await portal.locator('.pos-product').count(),2);await tile.click()
  const sheet=portal.locator('.wf-variant-sheet');await sheet.waitFor();assert(await sheet.locator('.wf-variant-add').isDisabled());await sheet.getByRole('button',{name:'S',exact:true}).click();await sheet.getByRole('button',{name:black,exact:true}).click();await sheet.getByText(t('3 en stock','3 in stock')).waitFor()
  await fits(portal,'POS');await shot(portal,'pos');await sheet.locator('.wf-variant-add').click();await sheet.waitFor({state:'detached'})
  await portal.locator('.pos-order-lines').getByText(t('Camisa QA · S / Negro','QA shirt · S / Black')).first().waitFor({state:'attached'})
  await tile.click();await portal.keyboard.press('Escape');await sheet.waitFor({state:'detached'})

  // Kiosk, with its real handler.
  kiosk.setMode('in_person');kiosk.site.catalog=[...kiosk.site.catalog,...site.catalog.slice(1)];await kiosk.admin('configure',{enabled:true})
  const {pairUrl}=await (await kiosk.admin('create',{locationId:'branch'})).json(),screen=await open(pairUrl);await screen.getByRole('button',{name:t('Vincular este kiosco','Pair this kiosk')}).click()
  const item=screen.locator('.kiosk-product').filter({hasText:t('Camisa QA','QA shirt')});await item.first().waitFor({state:'attached'});assert.equal(await item.count(),1)
  await screen.getByRole('searchbox').fill(t('Camisa','shirt'));await item.locator('.kiosk-add').click()
  const choice=screen.locator('.wf-variant-sheet');await choice.waitFor();await choice.getByRole('button',{name:black,exact:true}).click();await choice.getByRole('button',{name:'M',exact:true}).click();await fits(screen,'Kiosk');await shot(screen,'kiosco');await choice.locator('.wf-variant-add').click()
  await kioskStep(screen,'order');const line=screen.locator('.kiosk-cart li').filter({hasText:t('Camisa QA · M / Negro','QA shirt · M / Black')});await line.filter({hasText:'$25.50'}).waitFor()
  assert.deepEqual(errors,[]);await context.close();console.log(`PASS product variants: ${width} ${lang} ${theme}`)
 }
} finally {await browser?.close();await server.close()}
