import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {createCouponsHandler} from '../netlify/functions/client-coupons.mjs'
import {employeeSiteView} from '../netlify/lib/commercial-access.mjs'
import {holdCoupon,quoteCoupon,saveCoupon} from '../netlify/lib/coupons.mjs'
import {selectPortalSection,posPart} from './qa-workspace-navigation.mjs'

// Coupons with the real rules and handler over an in-memory store. Fixtures only; never contacts live endpoints.
const port=Number(process.env.QA_PORT||5255),shots=process.env.QA_SHOTS,zone='America/Puerto_Rico',now=Date.parse('2026-12-30T18:20:00Z')
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
function memory() {
 const data=new Map()
 return {async get(key){return structuredClone(data.get(key)?.value??null)},async getWithMetadata(key){const row=data.get(key);return row?{data:structuredClone(row.value),etag:String(row.etag)}:null},
  async setJSON(key,value,{onlyIfMatch,onlyIfNew}={}){const row=data.get(key);if(onlyIfNew&&row||onlyIfMatch&&String(row?.etag)!==onlyIfMatch)return {modified:false};data.set(key,{value:structuredClone(value),etag:(row?.etag||0)+1});return {modified:true}},
  async *list({prefix}){yield {blobs:[...data.keys()].filter(key=>key.startsWith(prefix)).map(key=>({key}))}}}
}
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme,role] of [[320,'en','light','owner'],[390,'es','dark','owner'],[1440,'es','light','owner'],[390,'es','light','employee']]) {
  const es=lang==='es',t=(sp,en)=>es?sp:en,owner=role==='owner',membership=owner?{role}:{role,locationIds:[],capabilities:['overview','pos','collect'],permissions:{pos:true,collect:true}}
  const site={siteId:'coupon-fixture',slug:'coupon-fixture',status:'published',revision:1,business:{name:'Barbería QA',category:'Barbershop',phone:'787-555-0100',locations:[]},design:{primary:'#0B1529',secondary:'#3C86F6',style:'Modern'},catalog:[{id:'gel',type:'product',name:'Gel',nameEn:'Gel',nameEs:'Gel',price:12,active:true}],employees:[],hours:{},members:[],settings:{locale:'es',timezone:zone,currency:'USD'},taxConfig:{enabled:false},paymentRules:{methods:{}},features:{commerce:true,bookings:true},bookingRules:{},servicePlan:{tier:'standard'}}
  const store=memory(),handler=createCouponsHandler({getStore:()=>store,clock:()=>now,authorize:async()=>({site,membership})}),sold=[]
  if(!owner)await saveCoupon(store,site,{code:'VERANO10',kind:'percent',value:10,minimumCents:2000,maxUses:1,oncePerCustomer:true},{create:true,now})
  const context=await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',timezoneId:zone})
  await context.clock.setFixedTime(new Date(now))
  await context.addInitScript(([value,mode])=>{localStorage.setItem('webfactory-language',value);for(const key of ['platform','client','admin'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme])
  const page=await context.newPage(),errors=[];page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>dialog.accept())
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1),query=url.searchParams,body=request.method()==='GET'?null:request.postDataJSON()
   let json={ok:true,orders:[],bookings:[],configuration:[],policies:{},entries:[],records:[],customers:[],receipts:[],movements:[],adjustments:[],rows:[],threads:[],calendars:[],requests:[],jobs:[]},status=200
   if(name==='portal-session')json={ok:true,user:{id:'coupon-user',email:'coupon@example.invalid',mfa:{required:false,enrolled:true}}}
   if(name==='portal-profile')json={ok:true,profile:{name:'Fixture',phone:'',language:lang,theme},hasPhoto:false,revision:1,version:'x'}
   if(name==='client-admin')json=query.has('siteId')?{ok:true,site:owner?site:employeeSiteView(site,membership),membership}:{ok:true,sites:[{siteId:site.siteId,slug:site.slug,businessName:site.business.name,status:'published'}]}
   if(name==='client-cash-register')json={ok:true,register:{manager:owner,open:null,last:null,totals:null,outside:null}}
   if(name==='client-coupons') {
    const response=await handler(new Request(url,{method:request.method(),headers:{Origin:url.origin},...(body?{body:JSON.stringify(body)}:{})}));status=response.status;json=await response.json()
   }
   if(name==='client-pos-sale-idempotent')try {
    const subtotal=body.items.reduce((sum,item)=>sum+item.quantity*1200,0),transactionId='txn-'+sold.length,sale={subtotal,customer:body.customer,transactionId,now},quote=await quoteCoupon(store,site,body,sale)
    await holdCoupon(store,site,quote,sale);await store.setJSON(`${site.siteId}/transactions/${transactionId}.json`,{paymentStatus:'paid_in_person'});sold.push(quote?.cents||0);json={ok:true,receiptId:'r-1'}
   }catch(error){status=error.status||500;json={ok:false,message:error.message}}
   await route.fulfill({status,json})
  })
  await page.goto(`http://127.0.0.1:${port}/client-admin`);await page.locator('.gd-client-dashboard').waitFor()
  const panel=page.locator('.wf-coupons:not(.wf-points)'),coupon=panel.locator('li').filter({hasText:'VERANO10'}),marketing=t('Promoción','Marketing')
  if(owner) {
   await selectPortalSection(page,marketing)
   await panel.getByText(t('Todavía no tienes cupones.','You have no coupons yet.')).waitFor()
   await panel.getByRole('button',{name:t('Crear cupón','Create coupon')}).click()
   await panel.getByLabel(t('Código','Code')).fill('verano 10');await panel.getByLabel(t('Descuento %','Discount %')).fill('10')
   await panel.getByLabel(t('Compra mínima $','Minimum purchase $')).fill('20');await panel.getByLabel(t('Último día (opcional)','Last day (optional)')).fill('2026-12-31')
   await panel.getByLabel(t('Usos en total','Total uses')).fill('1');await panel.getByLabel(t('Una vez por cliente','Once per customer')).check()
   for(const place of ['POS',t('Tienda en línea','Online store'),t('Kiosco','Kiosk')])assert(await panel.getByLabel(place,{exact:true}).isChecked(),'New coupons start everywhere')
   await panel.getByLabel(t('Kiosco','Kiosk'),{exact:true}).uncheck()
   if(shots)await panel.screenshot({path:`${shots}/crear-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
   for(const target of await panel.locator('button:visible,select:visible').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
   assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
   await panel.getByRole('button',{name:t('Crear cupón','Create coupon')}).click();await coupon.filter({hasText:t('Activo · 0 de 1 usos','Active · 0 of 1 uses')}).waitFor()
   // Paused by the Owner: the register refuses it until it is turned on again.
   await coupon.getByRole('button',{name:t(/^Pausar/,/^Pause/)}).click();await coupon.filter({hasText:t('En pausa','Paused')}).waitFor()
  }
  await selectPortalSection(page,'POS')
  const pos=page.locator('.pos-workspace'),code=pos.getByLabel(t('Cupón','Coupon'),{exact:true}),apply=pos.getByRole('button',{name:t('Aplicar','Apply'),exact:true}),totals=pos.locator('.pos-totals')
  const charge=async()=>{await posPart(page,'sale');await pos.locator('.pos-order').getByRole('button',{name:es?/^(Cobrar|Registrar|Completar|Confirmar)/:/^(Charge|Record|Complete|Confirm)/}).click()}
  const add=async()=>{await posPart(page,'catalog');await pos.locator('.pos-product').first().click();await posPart(page,'details')}
  await add()
  if(owner) {
   await code.fill('verano10');await apply.click();await pos.getByRole('alert').filter({hasText:/no está disponible/}).waitFor()
   await selectPortalSection(page,marketing);await coupon.getByRole('button',{name:t(/^Activar/,/^Turn on/)}).click();await coupon.filter({hasText:t('Activo','Active')}).waitFor()
   await selectPortalSection(page,'POS');if(!await pos.locator('.pos-order-lines').count())await add();else await posPart(page,'details')
  }
  assert(owner||await pos.getByLabel('Descuento $').count()===0,'Employees still cannot write a manual discount')
  await code.fill('verano10');await code.press('Enter');await pos.locator('.pos-coupon').filter({hasText:t('Faltan $8.00','$8.00 more')}).waitFor()
  await add();await posPart(page,'sale');await totals.filter({hasText:'−$2.40'}).filter({hasText:'$21.60'}).waitFor();await posPart(page,'details')
  if(shots)await pos.locator('.pos-details').screenshot({path:`${shots}/caja-${width}-${theme}-${role}.png`,style:'.gd-navigation{visibility:hidden}'})
  for(const target of await pos.locator('.pos-coupon button').all())assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
  // Once per customer: without a contact nothing is charged, and the sale can go on.
  await charge();await pos.getByRole('alert').filter({hasText:/email o el teléfono/}).waitFor();assert.deepEqual(sold,[]);await posPart(page,'details')
  await pos.getByLabel('Email').fill('ana@example.invalid');await charge();await page.waitForFunction(()=>!document.querySelector('.pos-order-lines'));assert.deepEqual(sold,[240])
  assert.equal(await code.inputValue(),'','The next sale starts without the coupon')
  await add();await code.fill('VERANO10');await apply.click();await pos.getByRole('alert').filter({hasText:/no tiene usos/}).waitFor()
  if(owner) {
   await selectPortalSection(page,marketing);await coupon.filter({hasText:t('Usos agotados · 1 de 1 usos','No uses left · 1 of 1 uses')}).filter({hasText:'$2.40'}).waitFor()
   await coupon.getByRole('button',{name:t(/^Editar/,/^Edit/)}).click();await coupon.getByLabel(t('Usos en total','Total uses')).fill('50');await coupon.getByRole('button',{name:t('Guardar cambios','Save changes')}).click()
   await coupon.filter({hasText:t('Activo · 1 de 50 usos','Active · 1 of 50 uses')}).waitFor()
   if(shots)await panel.screenshot({path:`${shots}/cupones-${width}-${theme}.png`,style:'.gd-navigation{visibility:hidden}'})
  }
  assert.equal(await panel.count(),owner?1:0);assert.deepEqual(errors,[]);console.log(`PASS coupons: ${width} ${lang} ${theme} ${role}`)
  await context.close()
 }
} finally {await browser?.close();await server.close()}
