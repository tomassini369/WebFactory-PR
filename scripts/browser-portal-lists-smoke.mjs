import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {selectPortalSection} from './qa-workspace-navigation.mjs'

// Record lists of the business portal: orders, bookings, customers and stock. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5263),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico',now=Date.parse('2026-12-30T18:20:00Z'),hour=36e5
const at=hours=>new Date(now+hours*hour).toISOString()
const record=(kind,transactionId,name,hours,extra)=>({siteId:'lists-fixture',transactionId,kind,customer:{name,email:name.split(' ')[0].toLowerCase()+'@example.invalid',phone:'787-555-0100'},items:[{name:'Gel',quantity:2,unitAmount:1000}],amountTotal:2000,currency:'usd',paymentStatus:'paid',status:'confirmed',createdAt:at(hours),...extra})
const orders=[
 record('order','o-paid','Ana Fixture',-1,{stripePaymentIntentId:'pi_fixture'}),
 record('order','o-due','Beto Fixture',-2,{paymentStatus:'due',status:'pending',source:'in_person_order',amountTotal:4500}),
 record('order','o-stock','Carla Fixture',-3,{inventoryNeedsReview:true}),
 record('order','o-ship','Dora Fixture',-4,{fulfillment:{method:'shipping',status:'preparing',destination:{street:'Calle Ficticia 1',municipality:'San Juan',postalCode:'00901'}},items:[{name:'Camisa con un nombre de producto bastante largo',quantity:1,unitAmount:2000}]}),
 record('order','o-old','Emilio Fixture',-5,{status:'completed',paymentStatus:'paid_in_person',paymentMethod:'cash'}),
 record('order','o-far','Zoraida Fixture',-900,{status:'refunded',refundedAmount:2000}),
 ...Array.from({length:50},(_,i)=>record('order','o-extra-'+i,'Extra '+String(i).padStart(2,'0'),-10-i,{status:'completed'}))
]
const bookings=[
 record('booking','b-next','Félix Fixture',-30,{start:at(5),bookingCode:'WF-100',employeeId:'e1',paymentStatus:'due',items:[{name:'Recorte',quantity:1,unitAmount:2500}],amountTotal:2500,bookingBalance:{known:true,due:2500}}),
 record('booking','b-mail','Gina Fixture',-20,{start:at(48),bookingCode:'WF-200',employeeId:'e1',paymentStatus:'paid_in_person',couponCode:'QA10',bookingDiscountCents:500,confirmationEmailRequested:true,customerEmailDeliveryStatus:'action_required'}),
 record('booking','b-off','Hugo Fixture',-10,{start:at(24),bookingCode:'WF-300',status:'cancelled'})
]
const customer=(customerId,name,totalSpent,orderCount,bookingCount,hours)=>({customerId,name,email:customerId+'@example.invalid',phone:'787-555-0100',tags:[],notes:'',totalSpent,orderCount,bookingCount,lastActivityAt:at(hours)})
const customers=[customer('ana','Ana Fixture',2000,1,0,-1),customer('beto','Beto Fixture',98000,2,1,-200),customer('carla','Carla Fixture',5000,9,3,-90)]
const site={siteId:'lists-fixture',slug:'lists-fixture',status:'published',revision:1,business:{name:'Barbería QA',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},
 catalog:[{id:'gel',type:'product',name:'Hair gel',nameEn:'Hair gel',nameEs:'Gel para el cabello',sku:'GEL-1',price:10,active:true,trackInventory:true,inventory:2,lowStockThreshold:5},{id:'cera',type:'product',name:'Wax',nameEn:'Wax',nameEs:'Cera',price:10,active:true,trackInventory:true,inventory:0,lowStockThreshold:3},{id:'peine',type:'product',name:'Comb',nameEn:'Comb',nameEs:'Peine',price:3,active:true,trackInventory:true,inventory:40,lowStockThreshold:3}],
 stockReservations:{held:{referenceId:'checkout-fixture',state:'held',createdAt:at(-1),provider:'stripe',lines:[{id:'gel',quantity:2}]},door:{referenceId:'door-fixture',state:'held',createdAt:at(-2),provider:'in_person',lines:[{id:'peine',quantity:1}]}},
 employees:[{id:'e1',name:'Iris QA',active:true}],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},taxConfig:{enabled:false},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{},servicePlan:{tier:'standard'}}
const movements=[{movementId:'m1',itemId:'gel',quantityDelta:-2,before:4,after:2,reason:'pos_sale',referenceId:'sale-fixture',createdAt:at(-1)},{movementId:'m2',itemId:'gone',quantityDelta:12,reason:'restock',createdAt:at(-3)}]
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme] of [[320,'en','light'],[390,'es','dark'],[1440,'es','light'],[1440,'en','dark']]) {
  const es=lang==='es',t=(sp,en)=>es?sp:en,sent=[],asked=[]
  let movementsFail=true
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>{asked.push(dialog.message());void dialog.accept()})
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[],jobs:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'lists-user',email:'lists@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site,membership:{role:'owner'}}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-cash-register')json={ok:true,register:{manager:true,open:null,last:null,totals:null,outside:null}}
   if(name==='client-commerce-admin'){if(body)sent.push(body);else json={ok:true,orders,bookings}}
   if(name==='client-inventory-health')json={ok:true,checkedAt:at(0),heldCount:0,reviewCount:0,hiddenReviewCount:0,reservations:[],journal:{operationCount:0,reservationCount:0,bytes:0,nearCapacity:false,atCapacity:false},pos:{pointerCount:0,cleanupEligibleCount:0,reviewCount:0,hiddenCount:0,rows:[]}}
   if(name==='client-points')json={ok:true,enabled:true,balances:{ana:70}}
   if(name==='client-v3-admin'&&query.get('collection')==='customers')json={ok:true,records:customers}
   if(name==='client-v3-admin'&&query.get('collection')==='inventory-movements'){if(movementsFail){status=500;json={ok:false,message:'Isolated failure'}}else json={ok:true,records:movements}}
   if(name==='client-stock-reservations'){sent.push(body);json={ok:true,released:false}}
   await route.fulfill({status,json})
  })
  const list=page.locator('.ca-panel:has(.wf-record-filters) .ca-transactions'),rows=list.locator('article'),row=text=>page.locator('.wf-rows article').filter({hasText:text}),sheet=page.locator('dialog.wf-rs')
  const manage=name=>page.getByRole('button',{name:t('Gestionar ','Manage ')+name,exact:true}),names=()=>rows.locator('[data-area=name] strong').allTextContents()
  const closed=()=>sheet.waitFor({state:'detached'}),shot=async(target,name)=>{if(shots)await target.screenshot({path:`${shots}/${name}-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})}
  const fits=async()=>{
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth>1),false,'No sideways scroll')
   for(const cell of (await page.locator('.wf-rows article .wf-cell').all()).slice(0,40))assert(await cell.evaluate(node=>node.scrollWidth-node.clientWidth<=1),'Text fits: '+await cell.innerText())
   for(const target of (await page.locator('.wf-rows button').all()).slice(0,20))assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px: '+await target.innerText())
  }
  const panelFits=async()=>{
   assert.equal(await sheet.evaluate(node=>node.scrollWidth-node.clientWidth),0,'The panel does not scroll sideways')
   for(const target of await sheet.locator('button,a,input').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px: '+await target.innerText())
  }
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor()

  await selectPortalSection(page,t('Ver órdenes','View orders'));await row('Ana Fixture').waitFor()
  assert.equal(await rows.count(),50);await fits();await shot(list,'ordenes')
  assert.equal(await row('Zoraida').count(),0);await list.getByRole('button',{name:t('Mostrar más (6)','Show more (6)')}).click();await row('Zoraida').waitFor();assert.equal(await rows.count(),56)
  // The row offers one next step; the rest is one press away.
  assert.equal(await row('Ana Fixture').getByRole('button').count(),2);assert.equal(await row('Emilio').getByRole('button').count(),1)
  await row('Carla').getByText(t('Revisar inventario antes','Review inventory before'),{exact:false}).waitFor();assert.equal(await row('Carla').getByRole('button',{name:t('Completar','Complete'),exact:true}).count(),0)
  await row('Beto').getByRole('button',{name:t('Marcar pagado','Mark paid'),exact:true}).click();await page.waitForFunction(()=>true);assert.equal(sent.at(-1).action,'mark_paid');assert.equal(sent.at(-1).transactionId,'o-due')
  await row('Ana Fixture').getByRole('button',{name:t('Completar','Complete'),exact:true}).click();assert.equal(asked.at(-1),t('¿Marcar como completada la orden de Ana Fixture?','Mark the order for Ana Fixture as completed?'))
  await page.waitForFunction(()=>!document.querySelector('.ca-transactions .wf-row-main:disabled'));assert.equal(sent.at(-1).action,'complete')
  await manage('Ana Fixture').click();await sheet.waitFor();await panelFits();if(shots)await page.screenshot({path:`${shots}/orden-${width}-${theme}.png`})
  await sheet.getByText('2 × Gel').waitFor();await sheet.getByText('o-paid',{exact:true}).waitFor();assert.equal(await sheet.locator('.wf-rs-danger').getByRole('button',{name:t('Reembolsar','Refund'),exact:true}).count(),1)
  await page.keyboard.press('Escape');await closed();assert(await manage('Ana Fixture').evaluate(node=>node===document.activeElement),'Focus returns to the row')
  await row('Dora').getByRole('button',{name:t('Registrar envío','Record shipment'),exact:true}).click();await sheet.getByText('Calle Ficticia 1',{exact:false}).waitFor();await panelFits();if(shots)await page.screenshot({path:`${shots}/envio-${width}-${theme}.png`});
  const ship=sheet.getByRole('button',{name:t('Registrar envío','Record shipment'),exact:true});assert(await ship.isDisabled());await sheet.getByLabel(t('Enlace de rastreo HTTPS','HTTPS tracking link')).fill('https://example.invalid/track');await ship.click();await closed();await page.waitForFunction(()=>!document.querySelector('.ca-transactions .wf-row-main:disabled'))
  assert.deepEqual([sent.at(-1).action,sent.at(-1).kitchenStatus,sent.at(-1).trackingUrl],['fulfillment_status','shipped','https://example.invalid/track'])
  await manage('Beto Fixture').click();await sheet.getByRole('button',{name:t('Cancelar orden sin cobrar','Cancel unpaid order')}).click();await closed();await page.waitForFunction(()=>!document.querySelector('.ca-transactions .wf-row-main:disabled'));assert.equal(sent.at(-1).action,'cancel_in_person')
  await page.getByRole('combobox',{name:t('Ordenar por','Sort by'),exact:true}).selectOption('amount');assert.equal((await names())[0],'Beto Fixture')

  await selectPortalSection(page,t('Ver citas','View appointments'));await row('Gina Fixture').waitFor();assert.equal(await rows.count(),3);await fits();await shot(list,'citas')
  await row('Gina').getByRole('alert').filter({hasText:t('Confirmación del cliente NO enviada','Customer confirmation NOT sent')}).waitFor()
  await row('Félix').getByText(t('Saldo pendiente: $25.00','Balance due: $25.00')).waitFor()
  await page.locator('.ca-panel:has(.ca-transactions)').getByRole('combobox',{name:t('Ordenar por','Sort by'),exact:true}).selectOption('date');assert.deepEqual(await names(),['Gina Fixture','Hugo Fixture','Félix Fixture'])
  await manage('Gina Fixture').click();await sheet.getByText('−$5.00').waitFor();await sheet.getByText('Iris QA').waitFor();await panelFits();if(shots)await page.screenshot({path:`${shots}/cita-${width}-${theme}.png`})
  await sheet.locator('.wf-rs-danger').getByRole('button',{name:t('Cancelar','Cancel'),exact:true}).click();await closed();assert.equal(asked.at(-1),t('¿Cancelar la cita de Gina Fixture?','Cancel the booking for Gina Fixture?'));await page.waitForFunction(()=>!document.querySelector('.ca-transactions .wf-row-main:disabled'));assert.equal(sent.at(-1).action,'cancel')
  assert.equal(await row('Hugo').getByRole('button',{name:t('Completar','Complete'),exact:true}).count(),0,'A cancelled booking cannot be completed')
  await manage('Hugo Fixture').click();await sheet.waitFor();assert.equal(await sheet.getByRole('button',{name:t('Cancelar','Cancel'),exact:true}).count(),0,'A cancelled booking has nothing left to cancel');await page.keyboard.press('Escape');await closed()

  await selectPortalSection(page,t('Ver clientes','View customers'));const people=page.locator('[data-training="customers"]'),people3=()=>people.locator('article [data-area=name] strong').allTextContents(),sort=people.getByRole('combobox',{name:t('Ordenar por','Sort by'),exact:true})
  await people.locator('article [data-area=points]').filter({hasText:'70'}).waitFor();await fits();await shot(people,'clientes')
  assert.deepEqual(await people3(),['Ana Fixture','Carla Fixture','Beto Fixture']);await sort.selectOption('spent');assert.equal((await people3())[0],'Beto Fixture');await sort.selectOption('visits');assert.equal((await people3())[0],'Carla Fixture')
  await people.getByRole('button',{name:t('Detalles de Beto Fixture','Details for Beto Fixture')}).click();await sheet.getByText('$980.00').waitFor();assert.equal(await sheet.getByRole('link',{name:t('Llamar','Call')}).getAttribute('href'),'tel:7875550100');await panelFits();if(shots)await page.screenshot({path:`${shots}/cliente-${width}-${theme}.png`});await page.keyboard.press('Escape');await closed()

  await selectPortalSection(page,t('Productos y servicios','Products and services'));const stock=page.locator('.ca-panel:has([data-notice-id="low-stock"])')
  const low=stock.locator('[data-layout=stock] article');await low.first().waitFor();assert.equal(await low.count(),2);assert.match(await low.first().innerText(),es?/Cera[\s\S]*Agotado/:/Wax[\s\S]*Sold out/);await low.filter({hasText:t('Gel para el cabello','Hair gel')}).filter({hasText:t('Queda poco','Running low')}).waitFor()
  await stock.locator('[data-layout=held] article').filter({hasText:'checkout-fixture'}).getByRole('button',{name:t('Verificar estado del pago','Check payment status')}).click();await stock.getByText(t('se conserva la reserva','stays reserved'),{exact:false}).waitFor();assert.equal(sent.at(-1).transactionId,'checkout-fixture');await shot(stock,'inventario')
  const history=page.locator('.ca-panel').filter({has:page.getByRole('heading',{name:t('Movimientos de inventario','Inventory movements')})});await history.getByRole('alert').waitFor();movementsFail=false;await history.getByRole('button',{name:t('Reintentar','Try again')}).click()
  await history.locator('article').filter({hasText:t('Venta en el POS','POS sale')}).filter({hasText:t('De 4 a 2','4 to 2')}).waitFor();await history.locator('article').filter({hasText:'gone'}).filter({hasText:'+12'}).waitFor();await fits();await shot(history,'movimientos')
  assert.deepEqual(errors,[]);await context.close();console.log('PASS portal lists',width,lang,theme)
 }
} finally {await browser?.close();await server.close()}
