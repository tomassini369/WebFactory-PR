import './qa-report-error.mjs'
import assert from 'node:assert/strict'
import {createServer} from 'vite'
import {chromium} from 'playwright'
import {kioskFixture} from './fixtures/kiosk-fixture.mjs'
import {createStorefrontCouponHandler} from '../netlify/functions/storefront-coupon.mjs'
import {listCoupons,saveCoupon} from '../netlify/lib/coupons.mjs'
import {quoteSaleDiscount} from '../netlify/lib/sale-discount.mjs'

// Coupons for appointments, online and at the kiosk, with the real rules over in-memory stores. Never contacts live endpoints.
const port=Number(process.env.QA_PORT||5261),shots=process.env.QA_SHOTS,origin=`http://127.0.0.1:${port}`,start=new Date(Date.now()+26*3600000).toISOString(),end=new Date(Date.now()+26.5*3600000).toISOString(),date=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Puerto_Rico'}).format(new Date(start))
const server=await createServer({server:{host:'127.0.0.1',port,strictPort:true}})
await server.listen()
let browser
try {
 browser=await chromium.launch(process.env.QA_CHROMIUM_PATH?{executablePath:process.env.QA_CHROMIUM_PATH,args:['--no-sandbox']}:undefined)
 for(const [width,lang,theme] of [[320,'en','light'],[390,'es','dark'],[1440,'es','light']]) {
  const t=(sp,en)=>lang==='es'?sp:en,coupon={code:'CITA10',kind:'percent',value:10,maxUses:5,oncePerCustomer:true,places:['booking']}
  const open=async()=>{const page=await (await browser.newContext({viewport:{width,height:900},serviceWorkers:'block',reducedMotion:'reduce',colorScheme:theme})).newPage(),errors=[];page.setDefaultTimeout(15000);page.on('pageerror',error=>errors.push(error.message));page.on('dialog',dialog=>void dialog.accept())
   await page.addInitScript(([value,mode])=>{localStorage.setItem('wf-kiosk-language',value);for(const key of ['site','platform','client','kiosk'])localStorage.setItem('webfactory-theme-v3-'+key,mode)},[lang,theme]);return {page,errors}}
  const apply=async(page,scope,panel,shot)=>{
   const code=scope.getByLabel(t('¿Tienes un cupón?','Have a coupon?')),button=scope.getByRole('button',{name:t('Aplicar','Apply'),exact:true})
   await code.fill('NOPE');await button.click();await panel.getByRole('alert').filter({hasText:t('No encontramos ese cupón.','We could not find that coupon.')}).waitFor();for(const target of [code,button])assert((await target.boundingBox()).height>=43.9,'Touch targets stay at 44px')
   await code.fill('cita 10');await code.press('Enter');await panel.getByText('−$4.00').waitFor();assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth-innerWidth),0)
   if(shots){await panel.evaluate(element=>element.scrollIntoView({block:'center'}));await page.screenshot({path:`${shots}/${shot}-${width}-${theme}.png`})}
  }
  {
   const store=kioskFixture(origin).store,orders=[],site={siteId:'store-booking',slug:'store-booking',servicePlan:{billingModel:'complimentary'},business:{name:'Barbería QA',category:'Barber'},design:{templateSlug:'brisa-cocina',primary:'#5a194d',secondary:'#e8aa35'},features:{products:true,cart:true,bookings:true},catalog:[{id:'cut',type:'service',requiresAppointment:true,duration:30,active:true,name:'Corte',nameEn:'Haircut',nameEs:'Corte',price:40,description:'QA'}],employees:[{id:'alex',name:'Alex QA',role:'Barber',serviceIds:['cut'],locationIds:[]}],settings:{locale:lang,timezone:'America/Puerto_Rico'},hours:{},paymentRules:{bookingPayment:'deposit',bookingDepositPercent:25,methods:{stripe:true},stripeAvailable:true}}
   await saveCoupon(store,site,coupon,{create:true})
   const handler=createStorefrontCouponHandler({getStore:()=>store,getSite:async()=>site}),{page,errors}=await open()
   await page.route('**/.netlify/functions/**',async route=>{
    const request=route.request(),url=new URL(request.url()),name=url.pathname.split('/').at(-1);let status=200,json={ok:true}
    if(name==='public-client-site')json={ok:true,site}
    if(name==='booking-availability')json={ok:true,slots:[{start,end}]}
    if(name==='booking-month-availability')json={ok:true,available:{[date]:1}}
    if(name==='storefront-coupon'){const response=await handler(new Request(url,{method:request.method(),headers:{Origin:url.origin},...(request.method()==='POST'?{body:request.postData()}:{})}));status=response.status;json=await response.json()}
    if(name==='create-client-checkout'){const body=request.postDataJSON();orders.push(body);const sale={subtotal:4000,customer:body.customer,transactionId:'txn-1',channel:'booking'};await (await quoteSaleDiscount(store,site,body,sale)).hold(sale);json={ok:true,transactionId:'txn-1',status:'confirmed'}}
    await route.fulfill({status,json})
   })
   await page.goto(`${origin}/sites/store-booking`);await page.locator('.template-hero').waitFor();await page.locator('.template-hero-actions .template-solid:visible').click()
   const modal=page.locator('.cs-booking');await modal.getByRole('button',{name:t('Fecha rápida','Quick date')}).click();await modal.locator('input[type=date]').fill(date);await modal.locator('fieldset button').first().click();await modal.locator('.cs-primary').last().click()
   const checkout=page.locator('.wf-universal-checkout');await checkout.waitFor();await apply(page,checkout,checkout.locator('.wf-store-coupon'),'cita-tienda')
   await checkout.getByText('$36.00').waitFor();await checkout.locator('.wf-checkout-summary').filter({hasText:t('Depósito ahora','Deposit now')}).filter({hasText:'$9.00'}).waitFor();assert(await checkout.evaluate(element=>element.scrollWidth<=element.clientWidth+1),'The checkout does not overflow')
   await checkout.locator('input[name=customerName]').fill('Fixture');await checkout.locator('input[name=customerEmail]').fill('fixture@example.invalid');await checkout.locator('form>button[type=submit]').click();await checkout.waitFor({state:'detached'})
   assert.deepEqual([orders.length,orders[0].couponCode,orders[0].couponCents,orders[0].booking.start],[1,'CITA10',400,start]);assert.equal((await listCoupons(store,site))[0].pending,1);assert.deepEqual(errors,[]);await page.context().close();console.log('PASS',width,lang,theme,'online booking coupon')
  }
  const f=kioskFixture(origin,{availability:async()=>[{start,end}]});f.setNow(Date.now());f.site.paymentRules.bookingPayment='in_person';f.site.employees=[{id:'barber',name:'QA Barber',active:true,serviceIds:['appointment'],locationIds:['branch']}];f.site.catalog.find(item=>item.id==='appointment').price=40
  await saveCoupon(f.store,f.site,coupon,{create:true,now:f.now()});await f.admin('configure',{enabled:true,bookingModes:{newBookings:true,existingBookings:true}})
  const {pairUrl}=await (await f.admin('create',{locationId:'branch'})).json(),{page,errors}=await open();let cookie=''
  await page.route('**/.netlify/functions/**',async route=>{
   const request=route.request(),name=new URL(request.url()).pathname.split('/').at(-1)
   if(name!=='client-kiosk')return route.fulfill({status:name==='client-asset'?404:200,json:{ok:true}})
   const response=await f.handler(new Request(request.url(),{method:request.method(),headers:{...await request.allHeaders(),origin,cookie},body:request.method()==='POST'?request.postData():undefined}));if(response.headers.get('set-cookie'))cookie=response.headers.get('set-cookie').split(';')[0]
   await route.fulfill({status:response.status,json:await response.json()})
  })
  await page.goto(pairUrl);await page.getByRole('button',{name:t('Vincular este kiosco','Pair this kiosk')}).click();await page.getByRole('button',{name:t('Agendar una cita','Book an appointment'),exact:true}).click()
  const panel=page.locator('.kiosk-booking');assert.equal(await panel.locator('.kiosk-coupon').count(),0,'No coupon before a service')
  await panel.getByLabel(t('Servicio','Service'),{exact:true}).selectOption('appointment');await panel.getByLabel(t('Profesional','Professional'),{exact:true}).selectOption('any');await panel.getByLabel(t('Fecha','Date'),{exact:true}).fill(date);await panel.getByLabel(t('Horario disponible','Available time'),{exact:true}).selectOption(start)
  await panel.getByLabel(t('Nombre','Name'),{exact:true}).fill('Fixture');await panel.getByLabel('Email').fill('fixture@example.invalid');await apply(page,panel,panel.locator('.kiosk-coupon'),'cita-kiosco');await panel.getByText('$36.00').waitFor()
  await panel.getByRole('button',{name:t('Confirmar reservación','Confirm booking'),exact:true}).click();await page.locator('.kiosk-result').waitFor();assert.equal((await listCoupons(f.store,f.site,f.now()))[0].pending,1)
  assert.deepEqual(errors,[]);await page.context().close();console.log('PASS',width,lang,theme,'kiosk booking coupon')
 }
} finally {await browser?.close();await server.close()}
